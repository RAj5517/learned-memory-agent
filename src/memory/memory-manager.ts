/**
 * Memory Manager - Core logic for Recall, Apply, Decide, Learn
 */

import { MemoryDatabase } from './database';
import {
  VendorMemory,
  CorrectionMemory,
  ResolutionMemory,
  ExtractedInvoice,
  MemoryMatch,
  AuditEntry,
} from '../types';
import { v4 as uuidv4 } from 'uuid';

export class MemoryManager {
  private db: MemoryDatabase;
  private readonly CONFIDENCE_THRESHOLD = 0.6; // Minimum confidence for auto-apply
  private readonly HIGH_CONFIDENCE_THRESHOLD = 0.8; // High confidence for auto-accept

  constructor(dbPath?: string) {
    this.db = new MemoryDatabase(dbPath);
  }

  /**
   * RECALL: Retrieve relevant memories for a given invoice
   */
  recallMemories(invoice: ExtractedInvoice): MemoryMatch[] {
    const matches: MemoryMatch[] = [];
    const vendorName = invoice.vendor;

    // Recall vendor memories
    if (vendorName) {
      const vendorMemories = this.db.findMemories({
        type: 'vendor',
        vendorName,
        minConfidence: 0.3,
      });

      for (const stored of vendorMemories) {
        const memory = JSON.parse(stored.data) as VendorMemory;
        const match = this.matchVendorMemory(memory, invoice);
        if (match) {
          matches.push({
            memoryId: memory.id,
            memoryType: 'vendor',
            confidence: match.confidence,
            context: match.context,
          });
        }
      }
    }

    // Recall correction memories (vendor-specific and general)
    const correctionMemories = this.db.findMemories({
      type: 'correction',
      vendorName: vendorName || undefined,
      minConfidence: 0.3,
    });

    for (const stored of correctionMemories) {
      const memory = JSON.parse(stored.data) as CorrectionMemory;
      const match = this.matchCorrectionMemory(memory, invoice);
      if (match) {
        matches.push({
          memoryId: memory.id,
          memoryType: 'correction',
          confidence: match.confidence,
          context: match.context,
        });
      }
    }

    // Recall resolution memories
    if (vendorName) {
      const resolutionMemories = this.db.findMemories({
        type: 'resolution',
        vendorName,
        minConfidence: 0.3,
      });

      for (const stored of resolutionMemories) {
        const memory = JSON.parse(stored.data) as ResolutionMemory;
        const match = this.matchResolutionMemory(memory, invoice);
        if (match) {
          matches.push({
            memoryId: memory.id,
            memoryType: 'resolution',
            confidence: match.confidence,
            context: match.context,
          });
        }
      }
    }

    return matches.sort((a, b) => b.confidence - a.confidence);
  }

  private matchVendorMemory(
    memory: VendorMemory,
    invoice: ExtractedInvoice
  ): { confidence: number; context: Record<string, any> } | null {
    // Check if invoice has the pattern that matches this memory
    const rawText = invoice.rawText?.toLowerCase() || '';
    const pattern = memory.pattern.toLowerCase();

    // Extract key terms from the pattern for more flexible matching
    const keyTerms = this.extractKeyTerms(pattern);
    const patternInText = keyTerms.some(term => rawText.includes(term)) || rawText.includes(pattern);

    if (patternInText) {
      // Calculate confidence based on usage and success rate
      const usageConfidence = Math.min(memory.usageCount / 10, 1.0) * 0.3;
      const baseConfidence = memory.confidence * 0.7;
      const confidence = Math.min(baseConfidence + usageConfidence, 1.0);

      return {
        confidence,
        context: {
          field: memory.field,
          pattern: memory.pattern,
          mappedValue: memory.mappedValue,
        },
      };
    }

    return null;
  }

  private extractKeyTerms(pattern: string): string[] {
    // Extract meaningful keywords from pattern (remove common words, dates, numbers)
    const words = pattern.split(/\s+/).filter(w => {
      const word = w.toLowerCase();
      // Skip common words and punctuation-only words
      const skipWords = ['the', 'is', 'at', 'which', 'on', 'a', 'an', 'as', 'are', 'was', 'were', 'been', 'be', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'should', 'could', 'may', 'might', 'must', 'can'];
      if (skipWords.includes(word)) return false;
      // Skip if it's just punctuation or numbers
      if (/^[^\w]+$/.test(word) || /^\d+$/.test(word)) return false;
      return word.length > 2; // Only keep words longer than 2 characters
    });
    return words;
  }

  private matchCorrectionMemory(
    memory: CorrectionMemory,
    invoice: ExtractedInvoice
  ): { confidence: number; context: Record<string, any> } | null {
    const rawText = invoice.rawText?.toLowerCase() || '';
    const errorPattern = memory.errorPattern.toLowerCase();

    // Check if invoice matches the error pattern
    if (rawText.includes(errorPattern)) {
      const successRate = memory.successCount / Math.max(memory.usageCount, 1);
      const confidence = memory.confidence * successRate;

      return {
        confidence,
        context: {
          errorPattern: memory.errorPattern,
          correction: memory.correction,
        },
      };
    }

    return null;
  }

  private matchResolutionMemory(
    memory: ResolutionMemory,
    invoice: ExtractedInvoice
  ): { confidence: number; context: Record<string, any> } | null {
    // Simple matching based on discrepancy type in metadata or invoice fields
    const rawText = invoice.rawText?.toLowerCase() || '';
    const discrepancyType = memory.discrepancyType.toLowerCase();

    if (rawText.includes(discrepancyType)) {
      const confidence = memory.confidence * (memory.usageCount / (memory.usageCount + 5));

      return {
        confidence,
        context: {
          discrepancyType: memory.discrepancyType,
          resolution: memory.resolution,
          humanDecision: memory.humanDecision,
        },
      };
    }

    return null;
  }

  /**
   * APPLY: Apply memories to normalize and suggest corrections
   */
  applyMemories(
    invoice: ExtractedInvoice,
    matches: MemoryMatch[]
  ): { normalizedInvoice: ExtractedInvoice; corrections: string[]; reasoning: string[] } {
    const normalized = { ...invoice };
    const corrections: string[] = [];
    const reasoning: string[] = [];

    for (const match of matches) {
      const stored = this.db.findMemoryById(match.memoryId);
      if (!stored) continue;

      if (match.memoryType === 'vendor') {
        const memory = JSON.parse(stored.data) as VendorMemory;
        const context = match.context;

        // Apply vendor-specific field mapping
        if (context.field && !normalized[context.field]) {
          // Try to extract value from invoice based on pattern
          const extractedValue = this.extractValueFromPattern(invoice, context.field, context.pattern);
          if (extractedValue !== null) {
            normalized[context.field] = extractedValue;
            corrections.push(`Applied vendor memory: ${context.field} = ${extractedValue}`);
            reasoning.push(
              `Vendor pattern "${context.pattern}" mapped to ${context.field} = ${extractedValue} (confidence: ${match.confidence.toFixed(2)})`
            );
          } else {
            corrections.push(`Apply vendor memory pattern: ${context.field} from "${context.pattern}"`);
            reasoning.push(
              `Vendor pattern "${context.pattern}" detected for ${context.field} (confidence: ${match.confidence.toFixed(2)})`
            );
          }
        }
      } else if (match.memoryType === 'correction') {
        const memory = JSON.parse(stored.data) as CorrectionMemory;
        const context = match.context;

        // Apply correction pattern
        corrections.push(`Suggested correction: ${context.correction}`);
        reasoning.push(
          `Error pattern "${context.errorPattern}" detected. Correction: ${context.correction} (confidence: ${match.confidence.toFixed(2)})`
        );
      }
    }

    return { normalizedInvoice: normalized, corrections, reasoning };
  }

  /**
   * DECIDE: Determine action (auto-accept, auto-correct, escalate)
   */
  decide(
    invoice: ExtractedInvoice,
    matches: MemoryMatch[],
    normalizedInvoice: ExtractedInvoice
  ): {
    requiresHumanReview: boolean;
    confidenceScore: number;
    reasoning: string;
  } {
    if (matches.length === 0) {
      return {
        requiresHumanReview: true,
        confidenceScore: 0.0,
        reasoning: 'No matching memories found. Requires human review.',
      };
    }

    // Calculate overall confidence score
    const avgConfidence =
      matches.reduce((sum, m) => sum + m.confidence, 0) / matches.length;
    const maxConfidence = Math.max(...matches.map((m) => m.confidence));

    // Weighted confidence (max confidence has more weight)
    const confidenceScore = avgConfidence * 0.6 + maxConfidence * 0.4;

    // Decision logic
    let requiresHumanReview = true;
    let reasoning = '';

    if (confidenceScore >= this.HIGH_CONFIDENCE_THRESHOLD && matches.length >= 1) {
      requiresHumanReview = false;
      reasoning = `High confidence (${confidenceScore.toFixed(2)}) based on ${matches.length} memory matches. Auto-approved.`;
    } else if (confidenceScore >= this.CONFIDENCE_THRESHOLD) {
      requiresHumanReview = false;
      reasoning = `Moderate confidence (${confidenceScore.toFixed(2)}) with corrections applied. Auto-corrected.`;
    } else {
      requiresHumanReview = true;
      reasoning = `Low confidence (${confidenceScore.toFixed(2)}). Requires human review.`;
    }

    return {
      requiresHumanReview,
      confidenceScore,
      reasoning,
    };
  }

  /**
   * LEARN: Store new memories and reinforce/weaken existing ones
   */
  learn(
    invoice: ExtractedInvoice,
    humanCorrection: {
      field: string;
      originalValue: any;
      correctedValue: any;
      reason?: string;
    }
  ): { memoryId: string; type: 'vendor' | 'correction' | 'resolution'; action: string } {
    const now = new Date().toISOString();
    const vendorName = invoice.vendor || 'UNKNOWN';
    const rawText = invoice.rawText?.toLowerCase() || '';
    const fieldName = humanCorrection.field;

    // Handle nested field paths (e.g., "lineItems[0].sku")
    const fieldPathParts = fieldName.split(/[.\[\]]/).filter(p => p);
    const actualFieldName = fieldPathParts[fieldPathParts.length - 1] || fieldName;

    // Extract pattern from rawText that might map to this field
    const patterns = this.extractPatterns(rawText, actualFieldName);

    for (const pattern of patterns) {
      // Check if similar memory exists
      const existing = this.db.findMemories({
        type: 'vendor',
        vendorName,
      });

      let found = false;
      for (const stored of existing) {
        const memory = JSON.parse(stored.data) as VendorMemory;
        if (
          memory.field === actualFieldName &&
          memory.pattern.toLowerCase() === pattern.toLowerCase()
        ) {
          // Reinforce existing memory
          const newConfidence = Math.min(memory.confidence + 0.1, 1.0);
          this.db.updateMemory(memory.id, {
            confidence: newConfidence,
            usage_count: memory.usageCount + 1,
            last_used: now,
            data: JSON.stringify({
              ...memory,
              confidence: newConfidence,
              usageCount: memory.usageCount + 1,
              lastUsed: now,
            }),
          });
          found = true;
          return {
            memoryId: memory.id,
            type: 'vendor',
            action: 'reinforced',
          };
        }
      }

      if (!found && pattern !== actualFieldName) { // Only create if pattern is meaningful
        // Create new vendor memory
        const newMemory: VendorMemory = {
          id: uuidv4(),
          vendorName,
          field: actualFieldName,
          pattern,
          mappedValue: humanCorrection.correctedValue,
          confidence: 0.7, // Initial confidence
          usageCount: 1,
          lastUsed: now,
          createdAt: now,
          metadata: { reason: humanCorrection.reason, fullFieldPath: fieldName },
        };

        this.db.insertMemory(newMemory, 'vendor');
        return {
          memoryId: newMemory.id,
          type: 'vendor',
          action: 'created',
        };
      }
    }

    // Create correction memory if it's an error correction (only if no vendor memory was created)
    const correctionMemory: CorrectionMemory = {
      id: uuidv4(),
      vendorName,
      errorPattern: `Field: ${actualFieldName}, Original: ${JSON.stringify(humanCorrection.originalValue)}`,
      correction: `${actualFieldName} should be ${JSON.stringify(humanCorrection.correctedValue)}`,
      confidence: 0.7,
      usageCount: 1,
      successCount: 1,
      lastUsed: now,
      createdAt: now,
      metadata: { reason: humanCorrection.reason, fullFieldPath: fieldName },
    };

    this.db.insertMemory(correctionMemory, 'correction');
    return {
      memoryId: correctionMemory.id,
      type: 'correction',
      action: 'created',
    };
  }

  /**
   * Create resolution memory from human decision
   */
  learnResolution(
    invoice: ExtractedInvoice,
    discrepancyType: string,
    resolution: 'accepted' | 'rejected' | 'modified',
    humanDecision: string
  ): string {
    const now = new Date().toISOString();
    const vendorName = invoice.vendor || 'UNKNOWN';

    const resolutionMemory: ResolutionMemory = {
      id: uuidv4(),
      vendorName,
      discrepancyType,
      resolution,
      humanDecision,
      confidence: 0.8,
      usageCount: 1,
      lastUsed: now,
      createdAt: now,
    };

    this.db.insertMemory(resolutionMemory, 'resolution');
    return resolutionMemory.id;
  }

  private extractPatterns(rawText: string, fieldName: string): string[] {
    // Extract potential patterns that map to the field
    const patterns: string[] = [];

    // Common field mappings - store the keyword itself, not full context
    const fieldMappings: Record<string, string[]> = {
      serviceDate: ['leistungsdatum', 'service date', 'delivery date', 'service datum'],
      currency: ['eur', 'usd', 'gbp', 'currency'],
      taxAmount: ['mwst. inkl', 'mwst inkl', 'prices incl. vat', 'vat included', 'tax included'],
      sku: ['seefracht', 'shipping', 'fracht'],
    };

    if (fieldMappings[fieldName]) {
      for (const keyword of fieldMappings[fieldName]) {
        if (rawText.includes(keyword.toLowerCase())) {
          // Store the keyword pattern itself for matching
          if (!patterns.includes(keyword)) {
            patterns.push(keyword);
          }
        }
      }
    }

    // If no specific patterns found, use field name itself
    if (patterns.length === 0) {
      patterns.push(fieldName);
    }

    return patterns;
  }

  /**
   * Extract value from invoice based on pattern and field type
   */
  private extractValueFromPattern(
    invoice: ExtractedInvoice,
    field: string,
    pattern: string
  ): any {
    const rawText = invoice.rawText || '';
    const patternLower = pattern.toLowerCase();

    // Service date extraction
    if (field === 'serviceDate' && patternLower.includes('leistungsdatum')) {
      const dateMatch = rawText.match(/leistungsdatum[:\s]+(\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2,4})/i);
      if (dateMatch) {
        return dateMatch[1];
      }
    }

    // Currency extraction
    if (field === 'currency') {
      const currencyMatch = rawText.match(/\b(eur|usd|gbp)\b/i);
      if (currencyMatch) {
        return currencyMatch[1].toUpperCase();
      }
    }

    // SKU mapping
    if (field === 'sku' || field.includes('sku')) {
      if (patternLower.includes('seefracht') || patternLower.includes('shipping')) {
        return 'FREIGHT';
      }
    }

    return null;
  }

  /**
   * Reinforce memory after successful application
   */
  reinforceMemory(memoryId: string, success: boolean): void {
    const stored = this.db.findMemoryById(memoryId);
    if (!stored) return;

    const memory = JSON.parse(stored.data) as VendorMemory | CorrectionMemory | ResolutionMemory;
    const newUsageCount = memory.usageCount + 1;
    const newSuccessCount = 'successCount' in memory ? memory.successCount + (success ? 1 : 0) : 0;

    // Update confidence based on success
    let newConfidence = memory.confidence;
    if (success) {
      newConfidence = Math.min(memory.confidence + 0.05, 1.0);
    } else {
      newConfidence = Math.max(memory.confidence - 0.1, 0.0);
    }

    const updatedMemory = {
      ...memory,
      confidence: newConfidence,
      usageCount: newUsageCount,
      lastUsed: new Date().toISOString(),
      ...('successCount' in memory ? { successCount: newSuccessCount } : {}),
    };

    this.db.updateMemory(memoryId, {
      confidence: newConfidence,
      usage_count: newUsageCount,
      success_count: newSuccessCount,
      last_used: new Date().toISOString(),
      data: JSON.stringify(updatedMemory),
    });
  }

  /**
   * Apply confidence decay to old memories
   */
  applyDecay(): void {
    const allMemories = this.db.getAllMemories();
    const now = Date.now();
    const decayDays = 90; // Decay after 90 days
    const decayRate = 0.01; // Decay rate per day

    for (const stored of allMemories) {
      const memory = JSON.parse(stored.data) as VendorMemory | CorrectionMemory | ResolutionMemory;
      const lastUsed = new Date(memory.lastUsed).getTime();
      const daysSinceLastUse = (now - lastUsed) / (1000 * 60 * 60 * 24);

      if (daysSinceLastUse > decayDays) {
        const decayAmount = (daysSinceLastUse - decayDays) * decayRate;
        const newConfidence = Math.max(memory.confidence - decayAmount, 0.1);
        this.db.updateMemory(stored.id, {
          confidence: newConfidence,
        });
      }
    }
  }

  close(): void {
    this.db.close();
  }
}

