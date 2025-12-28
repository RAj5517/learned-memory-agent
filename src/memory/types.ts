/**
 * Memory storage types and interfaces
 */

export interface StoredMemory {
  id: string;
  type: 'vendor' | 'correction' | 'resolution';
  vendor_name: string | null;
  data: string; // JSON stringified memory data
  confidence: number;
  usage_count: number;
  success_count: number;
  last_used: string;
  created_at: string;
  metadata: string; // JSON stringified metadata
}

export interface MemoryQuery {
  vendorName?: string;
  field?: string;
  errorPattern?: string;
  discrepancyType?: string;
  minConfidence?: number;
}

