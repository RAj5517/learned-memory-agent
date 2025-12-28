/**
 * Type definitions matching the assignment data format
 */

export interface AssignmentInvoice {
  invoiceId: string;
  vendor: string;
  fields: {
    invoiceNumber: string;
    invoiceDate: string;
    serviceDate: string | null;
    currency: string | null;
    poNumber: string | null;
    netTotal: number;
    taxRate: number;
    taxTotal: number;
    grossTotal: number;
    lineItems: AssignmentLineItem[];
    [key: string]: any;
  };
  confidence: number;
  rawText: string;
}

export interface AssignmentLineItem {
  sku?: string | null;
  description?: string;
  qty?: number;
  quantity?: number;
  unitPrice: number;
  totalPrice?: number;
  [key: string]: any;
}

export interface PurchaseOrder {
  poNumber: string;
  vendor: string;
  date: string;
  lineItems: POLineItem[];
}

export interface POLineItem {
  sku: string;
  qty: number;
  unitPrice: number;
}

export interface DeliveryNote {
  dnNumber: string;
  vendor: string;
  poNumber: string;
  date: string;
  lineItems: DNLineItem[];
}

export interface DNLineItem {
  sku: string;
  qtyDelivered: number;
}

export interface HumanCorrectionData {
  invoiceId: string;
  vendor: string;
  corrections: Array<{
    field: string;
    from: any;
    to: any;
    reason: string;
  }>;
  finalDecision: 'approved' | 'rejected' | 'modified';
}

