/**
 * Invoice Processor - Main entry point for processing invoices with memory
 */

import { MemoryManager } from './memory/memory-manager';
import {
  ExtractedInvoice,
  ProcessedInvoice,
  AuditEntry,
  HumanCorrection,
} from './types';

export class InvoiceProcessor {
  private memoryManager: MemoryManager;

  constructor(dbPath?: string) {
    this.memoryManager = new MemoryManager(dbPath);
    // Apply confidence decay on initialization
    this.memoryManager.applyDecay();
  }

  /**
   * Process an invoice through the memory system
   */
  processInvoice(invoice: ExtractedInvoice): ProcessedInvoice {
    const auditTrail: AuditEntry[] = [];
    const memoryUpdates: string[] = [];

    // Step 1: RECALL
    const recallStart = new Date().toISOString();
    const matches = this.memoryManager.recallMemories(invoice);
    auditTrail.push({
      step: 'recall',
      timestamp: recallStart,
      details: `Retrieved ${matches.length} memory matches for vendor: ${invoice.vendor || 'UNKNOWN'}`,
    });

    // Step 2: APPLY
    const applyStart = new Date().toISOString();
    const { normalizedInvoice, corrections, reasoning: applyReasoning } =
      this.memoryManager.applyMemories(invoice, matches);
    auditTrail.push({
      step: 'apply',
      timestamp: applyStart,
      details: `Applied ${corrections.length} corrections based on memories`,
    });

    // Apply vendor-specific normalizations
    const enhancedNormalized = this.applyVendorNormalizations(normalizedInvoice, matches);

    // Step 3: DECIDE
    const decideStart = new Date().toISOString();
    const { requiresHumanReview, confidenceScore, reasoning: decideReasoning } =
      this.memoryManager.decide(invoice, matches, enhancedNormalized);
    auditTrail.push({
      step: 'decide',
      timestamp: decideStart,
      details: `Decision: ${requiresHumanReview ? 'REQUIRES_REVIEW' : 'AUTO_PROCESSED'} (confidence: ${confidenceScore.toFixed(2)})`,
    });

    // Combine reasoning
    const allReasoning = [...applyReasoning, decideReasoning].join('; ');

    return {
      normalizedInvoice: enhancedNormalized,
      proposedCorrections: corrections,
      requiresHumanReview,
      reasoning: allReasoning || 'No specific reasoning available',
      confidenceScore,
      memoryUpdates,
      auditTrail,
    };
  }

  /**
   * Apply human correction and learn from it
   */
  applyHumanCorrection(
    invoice: ExtractedInvoice,
    correction: HumanCorrection
  ): ProcessedInvoice {
    const auditTrail: AuditEntry[] = [];
    const memoryUpdates: string[] = [];

    // Step 4: LEARN
    const learnStart = new Date().toISOString();
    const learnResult = this.memoryManager.learn(invoice, {
      field: correction.field,
      originalValue: correction.originalValue,
      correctedValue: correction.correctedValue,
      reason: correction.reason,
    });

    memoryUpdates.push(
      `Memory ${learnResult.action}: ${learnResult.type} memory (ID: ${learnResult.memoryId})`
    );
    auditTrail.push({
      step: 'learn',
      timestamp: learnStart,
      details: `Learned from correction: ${correction.field} = ${correction.correctedValue}`,
    });

    // Process invoice again with new memory
    const processed = this.processInvoice(invoice);
    processed.memoryUpdates = memoryUpdates;
    processed.auditTrail = [...auditTrail, ...processed.auditTrail];

    return processed;
  }

  /**
   * Apply vendor-specific normalizations based on learned patterns
   */
  private applyVendorNormalizations(
    invoice: ExtractedInvoice,
    matches: any[]
  ): ExtractedInvoice {
    const normalized = { ...invoice };
    const rawText = invoice.rawText?.toLowerCase() || '';
    const vendorName = invoice.vendor?.toLowerCase() || '';
    const originalRawText = invoice.rawText || '';

    // Apply vendor memories from matches
    for (const match of matches) {
      if (match.memoryType === 'vendor') {
        const context = match.context;

        if (context.field === 'serviceDate' && !normalized.serviceDate) {
          // Extract date from pattern context
          const dateMatch = originalRawText.match(/leistungsdatum[:\s]+(\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2,4})/i);
          if (dateMatch) {
            normalized.serviceDate = dateMatch[1];
          }
        }

        // Apply other field mappings
        if (context.field && context.mappedValue && !normalized[context.field]) {
          normalized[context.field] = context.mappedValue;
        }
      }
    }

    // Supplier GmbH: "Leistungsdatum" = serviceDate (fallback if no memory)
    if (vendorName.includes('supplier')) {
      if (rawText.includes('leistungsdatum') && !normalized.serviceDate) {
        const serviceDateMatch = originalRawText.match(/leistungsdatum[:\s]+(\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2,4})/i);
        if (serviceDateMatch) {
          normalized.serviceDate = serviceDateMatch[1];
        }
      }
    }

    // Parts AG: "MwSt. inkl." / "Prices incl. VAT" - recompute tax
    if (vendorName.includes('parts')) {
      if (rawText.includes('mwst. inkl') || rawText.includes('prices incl. vat')) {
        // Mark for tax recalculation
        normalized._requiresTaxRecalculation = true;
      }
      // Missing currency recovery
      if (!normalized.currency) {
        const currencyMatch = rawText.match(/(eur|usd|gbp|€|\$|£)/i);
        if (currencyMatch) {
          normalized.currency = currencyMatch[1].toUpperCase().replace('€', 'EUR').replace('$', 'USD').replace('£', 'GBP');
        }
      }
    }

    // Freight & Co: Skonto terms detection
    if (vendorName.includes('freight')) {
      if (rawText.includes('skonto')) {
        const skontoMatch = rawText.match(/skonto[:\s]+(\d+%)/i);
        if (skontoMatch) {
          normalized.paymentTerms = `Skonto: ${skontoMatch[1]}`;
        }
      }
      // Shipping description to SKU mapping
      if (rawText.includes('seefracht') || rawText.includes('shipping')) {
        if (normalized.lineItems) {
          normalized.lineItems = normalized.lineItems.map(item => ({
            ...item,
            sku: item.sku || 'FREIGHT',
          }));
        }
      }
    }

    return normalized;
  }

  /**
   * Check for duplicate invoices
   */
  checkDuplicates(invoices: ExtractedInvoice[]): Map<string, string[]> {
    const duplicates = new Map<string, string[]>();
    const seen = new Map<string, string>();

    for (const invoice of invoices) {
      const key = this.getInvoiceKey(invoice);
      if (key && seen.has(key)) {
        const existingId = seen.get(key)!;
        if (!duplicates.has(existingId)) {
          duplicates.set(existingId, [existingId]);
        }
        duplicates.get(existingId)!.push(invoice.invoiceNumber || 'UNKNOWN');
      } else if (key) {
        seen.set(key, invoice.invoiceNumber || 'UNKNOWN');
      }
    }

    return duplicates;
  }

  private getInvoiceKey(invoice: ExtractedInvoice): string | null {
    const vendor = invoice.vendor?.toLowerCase() || '';
    const invoiceNumber = invoice.invoiceNumber?.toLowerCase() || '';
    const date = invoice.invoiceDate?.substring(0, 10) || ''; // Use only date part

    if (vendor && invoiceNumber && date) {
      return `${vendor}|${invoiceNumber}|${date}`;
    }
    return null;
  }

  close(): void {
    this.memoryManager.close();
  }
}

