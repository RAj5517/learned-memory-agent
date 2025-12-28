/**
 * Adapter to convert between assignment format and internal format
 */

import { AssignmentInvoice, HumanCorrectionData } from './types-assignment';
import { ExtractedInvoice, HumanCorrection } from './types';

/**
 * Convert assignment invoice format to internal ExtractedInvoice format
 */
export function convertAssignmentInvoice(assignmentInvoice: AssignmentInvoice): ExtractedInvoice {
  const invoice: ExtractedInvoice = {
    invoiceId: assignmentInvoice.invoiceId,
    vendor: assignmentInvoice.vendor,
    invoiceNumber: assignmentInvoice.fields.invoiceNumber,
    invoiceDate: assignmentInvoice.fields.invoiceDate,
    serviceDate: assignmentInvoice.fields.serviceDate || undefined,
    currency: assignmentInvoice.fields.currency || undefined,
    poNumber: assignmentInvoice.fields.poNumber || undefined,
    rawText: assignmentInvoice.rawText,
    // Copy all field values to top level for easier access
    netTotal: assignmentInvoice.fields.netTotal,
    taxRate: assignmentInvoice.fields.taxRate,
    taxTotal: assignmentInvoice.fields.taxTotal,
    grossTotal: assignmentInvoice.fields.grossTotal,
    discountTerms: assignmentInvoice.fields.discountTerms,
    // Convert line items
    lineItems: assignmentInvoice.fields.lineItems.map(item => ({
      sku: item.sku || undefined,
      description: item.description,
      quantity: item.qty || item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: item.totalPrice,
    })),
  };

  return invoice;
}

/**
 * Convert human correction data to internal format
 */
export function convertHumanCorrection(
  correctionData: HumanCorrectionData,
  fieldCorrection: { field: string; from: any; to: any; reason: string }
): HumanCorrection {
  return {
    invoiceId: correctionData.invoiceId,
    field: fieldCorrection.field,
    originalValue: fieldCorrection.from,
    correctedValue: fieldCorrection.to,
    reason: fieldCorrection.reason,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Convert internal ExtractedInvoice back to assignment format (for output)
 */
export function convertToAssignmentFormat(invoice: ExtractedInvoice): any {
  return {
    invoiceId: invoice.invoiceId,
    vendor: invoice.vendor,
    fields: {
      invoiceNumber: invoice.invoiceNumber,
      invoiceDate: invoice.invoiceDate,
      serviceDate: invoice.serviceDate || null,
      currency: invoice.currency || null,
      poNumber: invoice.poNumber || null,
      netTotal: invoice.netTotal,
      taxRate: invoice.taxRate,
      taxTotal: invoice.taxTotal,
      grossTotal: invoice.grossTotal,
      discountTerms: invoice.discountTerms,
      lineItems: (invoice.lineItems || []).map(item => ({
        sku: item.sku || null,
        description: item.description,
        qty: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.totalPrice,
      })),
    },
    rawText: invoice.rawText,
  };
}

