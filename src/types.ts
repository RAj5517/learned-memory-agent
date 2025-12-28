/**
 * Core type definitions for the Learned Memory system
 */

export interface ExtractedInvoice {
  invoiceId?: string; // For assignment format compatibility
  vendor?: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  dueDate?: string;
  totalAmount?: number;
  netTotal?: number; // For assignment format
  taxRate?: number; // For assignment format
  taxAmount?: number;
  taxTotal?: number; // For assignment format
  grossTotal?: number; // For assignment format
  currency?: string;
  poNumber?: string; // Purchase order number
  lineItems?: LineItem[];
  rawText?: string;
  serviceDate?: string;
  paymentTerms?: string;
  discountTerms?: string; // For Skonto terms
  [key: string]: any; // Allow additional fields
}

export interface LineItem {
  description?: string;
  quantity?: number;
  unitPrice?: number;
  totalPrice?: number;
  sku?: string;
  [key: string]: any;
}

export interface MemoryMatch {
  memoryId: string;
  memoryType: MemoryType;
  confidence: number;
  context: Record<string, any>;
}

export type MemoryType = 'vendor' | 'correction' | 'resolution';

export interface VendorMemory {
  id: string;
  vendorName: string;
  field: string;
  pattern: string;
  mappedValue: string;
  confidence: number;
  usageCount: number;
  lastUsed: string;
  createdAt: string;
  metadata?: Record<string, any>;
}

export interface CorrectionMemory {
  id: string;
  vendorName?: string;
  errorPattern: string;
  correction: string;
  confidence: number;
  usageCount: number;
  successCount: number;
  lastUsed: string;
  createdAt: string;
  metadata?: Record<string, any>;
}

export interface ResolutionMemory {
  id: string;
  vendorName?: string;
  discrepancyType: string;
  resolution: 'accepted' | 'rejected' | 'modified';
  humanDecision: string;
  confidence: number;
  usageCount: number;
  lastUsed: string;
  createdAt: string;
  metadata?: Record<string, any>;
}

export interface ProcessedInvoice {
  normalizedInvoice: ExtractedInvoice;
  proposedCorrections: string[];
  requiresHumanReview: boolean;
  reasoning: string;
  confidenceScore: number;
  memoryUpdates: string[];
  auditTrail: AuditEntry[];
}

export interface AuditEntry {
  step: 'recall' | 'apply' | 'decide' | 'learn';
  timestamp: string;
  details: string;
}

export interface HumanCorrection {
  invoiceId: string;
  field: string;
  originalValue: any;
  correctedValue: any;
  reason?: string;
  timestamp: string;
}

