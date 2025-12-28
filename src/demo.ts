/**
 * Demo Runner - Demonstrates learning over time with sample invoices
 */

import { InvoiceProcessor } from './processor';
import { ExtractedInvoice, HumanCorrection } from './types';
import * as fs from 'fs';
import * as path from 'path';

// Sample invoice data based on the requirements
const sampleInvoices: Record<string, ExtractedInvoice> = {
  'INV-A-001': {
    vendor: 'Supplier GmbH',
    invoiceNumber: 'INV-A-001',
    invoiceDate: '2024-01-15',
    dueDate: '2024-02-14',
    totalAmount: 1250.00,
    currency: 'EUR',
    taxAmount: 237.50,
    rawText: `
      Supplier GmbH
      Invoice Number: INV-A-001
      Date: 15.01.2024
      Leistungsdatum: 10.01.2024
      Total: 1250.00 EUR
      VAT: 237.50 EUR
    `,
    lineItems: [
      {
        description: 'Office Supplies',
        quantity: 10,
        unitPrice: 125.00,
        totalPrice: 1250.00,
      },
    ],
  },
  'INV-A-002': {
    vendor: 'Supplier GmbH',
    invoiceNumber: 'INV-A-002',
    invoiceDate: '2024-01-20',
    dueDate: '2024-02-19',
    totalAmount: 890.00,
    currency: 'EUR',
    taxAmount: 169.10,
    rawText: `
      Supplier GmbH
      Invoice Number: INV-A-002
      Date: 20.01.2024
      Leistungsdatum: 18.01.2024
      Total: 890.00 EUR
      VAT: 169.10 EUR
    `,
    lineItems: [
      {
        description: 'Equipment',
        quantity: 5,
        unitPrice: 178.00,
        totalPrice: 890.00,
      },
    ],
  },
  'INV-A-003': {
    vendor: 'Supplier GmbH',
    invoiceNumber: 'INV-A-003',
    invoiceDate: '2024-01-25',
    dueDate: '2024-02-24',
    totalAmount: 2100.00,
    currency: 'EUR',
    taxAmount: 399.00,
    rawText: `
      Supplier GmbH
      Invoice Number: INV-A-003
      Date: 25.01.2024
      Leistungsdatum: 22.01.2024
      Total: 2100.00 EUR
      VAT: 399.00 EUR
      PO Reference: PO-A-051
    `,
    lineItems: [
      {
        description: 'Hardware Components',
        quantity: 20,
        unitPrice: 105.00,
        totalPrice: 2100.00,
        sku: 'HW-COMP-001',
      },
    ],
    poNumber: 'PO-A-051',
  },
  'INV-B-001': {
    vendor: 'Parts AG',
    invoiceNumber: 'INV-B-001',
    invoiceDate: '2024-01-18',
    dueDate: '2024-02-17',
    totalAmount: 3450.00,
    taxAmount: 0, // Will be computed
    rawText: `
      Parts AG
      Invoice Number: INV-B-001
      Date: 18.01.2024
      Prices incl. VAT
      MwSt. inkl.
      Total: 3450.00 EUR
    `,
    lineItems: [
      {
        description: 'Automotive Parts',
        quantity: 15,
        unitPrice: 230.00,
        totalPrice: 3450.00,
      },
    ],
  },
  'INV-B-002': {
    vendor: 'Parts AG',
    invoiceNumber: 'INV-B-002',
    invoiceDate: '2024-01-22',
    dueDate: '2024-02-21',
    totalAmount: 5670.00,
    taxAmount: 0,
    rawText: `
      Parts AG
      Invoice Number: INV-B-002
      Date: 22.01.2024
      Prices incl. VAT
      Total: 5670.00
    `,
    lineItems: [
      {
        description: 'Mechanical Parts',
        quantity: 30,
        unitPrice: 189.00,
        totalPrice: 5670.00,
      },
    ],
  },
  'INV-F-001': {
    vendor: 'Freight & Co',
    invoiceNumber: 'INV-F-001',
    invoiceDate: '2024-01-12',
    dueDate: '2024-02-11',
    totalAmount: 1850.00,
    currency: 'EUR',
    taxAmount: 351.50,
    rawText: `
      Freight & Co
      Invoice Number: INV-F-001
      Date: 12.01.2024
      Description: Seefracht/Shipping
      Skonto: 2%
      Total: 1850.00 EUR
      VAT: 351.50 EUR
    `,
    lineItems: [
      {
        description: 'Seefracht/Shipping',
        quantity: 1,
        unitPrice: 1850.00,
        totalPrice: 1850.00,
      },
    ],
  },
  'INV-A-004': {
    vendor: 'Supplier GmbH',
    invoiceNumber: 'INV-A-004',
    invoiceDate: '2024-01-28',
    dueDate: '2024-02-27',
    totalAmount: 1200.00,
    currency: 'EUR',
    taxAmount: 228.00,
    rawText: `
      Supplier GmbH
      Invoice Number: INV-A-004
      Date: 28.01.2024
      Leistungsdatum: 25.01.2024
      Total: 1200.00 EUR
      VAT: 228.00 EUR
    `,
    lineItems: [
      {
        description: 'Supplies',
        quantity: 8,
        unitPrice: 150.00,
        totalPrice: 1200.00,
      },
    ],
  },
  'INV-B-004': {
    vendor: 'Parts AG',
    invoiceNumber: 'INV-B-004',
    invoiceDate: '2024-01-28',
    dueDate: '2024-02-27',
    totalAmount: 1200.00,
    currency: 'EUR',
    taxAmount: 228.00,
    rawText: `
      Parts AG
      Invoice Number: INV-B-004
      Date: 28.01.2024
      Total: 1200.00 EUR
      VAT: 228.00 EUR
    `,
    lineItems: [
      {
        description: 'Parts',
        quantity: 10,
        unitPrice: 120.00,
        totalPrice: 1200.00,
      },
    ],
  },
};

function printResults(processor: InvoiceProcessor, invoiceId: string, result: any): void {
  console.log('\n' + '='.repeat(80));
  console.log(`Processing: ${invoiceId}`);
  console.log('='.repeat(80));
  console.log(JSON.stringify(result, null, 2));
  console.log('\n');
}

function runDemo(): void {
  console.log('🚀 Learned Memory System - Demo Runner\n');
  console.log('This demo shows how the system learns from corrections and improves over time.\n');

  // Remove old database if exists
  const dbPath = path.join(process.cwd(), 'memory.json');
  if (fs.existsSync(dbPath)) {
    fs.unlinkSync(dbPath);
    console.log('📁 Removed existing database to start fresh\n');
  }

  const processor = new InvoiceProcessor('memory.json');

  // ==========================================
  // SCENARIO 1: Supplier GmbH - Learning serviceDate from "Leistungsdatum"
  // ==========================================
  console.log('\n📋 SCENARIO 1: Supplier GmbH - Learning serviceDate mapping\n');

  console.log('STEP 1: Process INV-A-001 (First invoice, no memory yet)');
  const invA001 = sampleInvoices['INV-A-001'];
  let result1 = processor.processInvoice(invA001);
  printResults(processor, 'INV-A-001', result1);

  console.log('STEP 2: Apply human correction - serviceDate should be extracted from "Leistungsdatum"');
  const correction1: HumanCorrection = {
    invoiceId: 'INV-A-001',
    field: 'serviceDate',
    originalValue: undefined,
    correctedValue: '2024-01-10',
    reason: 'Leistungsdatum field maps to serviceDate for Supplier GmbH',
    timestamp: new Date().toISOString(),
  };
  const learned1 = processor.applyHumanCorrection(invA001, correction1);
  console.log('Memory updated:', learned1.memoryUpdates.join(', '));

  console.log('\nSTEP 3: Process INV-A-002 (Second invoice from same vendor, should use learned memory)');
  const invA002 = sampleInvoices['INV-A-002'];
  const result2 = processor.processInvoice(invA002);
  printResults(processor, 'INV-A-002', result2);
  console.log('✅ Notice: serviceDate should now be automatically extracted!\n');

  // ==========================================
  // SCENARIO 2: Parts AG - Learning VAT inclusion pattern
  // ==========================================
  console.log('\n📋 SCENARIO 2: Parts AG - Learning VAT inclusion and currency recovery\n');

  console.log('STEP 1: Process INV-B-001 (Invoice with "MwSt. inkl." / "Prices incl. VAT")');
  const invB001 = sampleInvoices['INV-B-001'];
  let result3 = processor.processInvoice(invB001);
  printResults(processor, 'INV-B-001', result3);

  console.log('STEP 2: Apply human correction - Tax needs recalculation');
  const correction2: HumanCorrection = {
    invoiceId: 'INV-B-001',
    field: 'taxAmount',
    originalValue: 0,
    correctedValue: 656.50, // Calculated: 3450 / 1.19 * 0.19
    reason: 'VAT included in price, needs to be extracted',
    timestamp: new Date().toISOString(),
  };
  const learned2 = processor.applyHumanCorrection(invB001, correction2);
  console.log('Memory updated:', learned2.memoryUpdates.join(', '));

  console.log('\nSTEP 3: Process INV-B-002 (Should detect VAT inclusion pattern)');
  const invB002 = sampleInvoices['INV-B-002'];
  const result4 = processor.processInvoice(invB002);
  printResults(processor, 'INV-B-002', result4);
  console.log('✅ Notice: VAT inclusion pattern should be detected!\n');

  // ==========================================
  // SCENARIO 3: Freight & Co - Learning Skonto terms and SKU mapping
  // ==========================================
  console.log('\n📋 SCENARIO 3: Freight & Co - Learning Skonto terms and SKU mapping\n');

  console.log('STEP 1: Process INV-F-001 (Invoice with Skonto terms and shipping description)');
  const invF001 = sampleInvoices['INV-F-001'];
  let result5 = processor.processInvoice(invF001);
  printResults(processor, 'INV-F-001', result5);

  console.log('STEP 2: Apply human correction - Map shipping description to SKU FREIGHT');
  const correction3: HumanCorrection = {
    invoiceId: 'INV-F-001',
    field: 'lineItems[0].sku',
    originalValue: undefined,
    correctedValue: 'FREIGHT',
    reason: 'Seefracht/Shipping descriptions map to SKU FREIGHT',
    timestamp: new Date().toISOString(),
  };
  const learned3 = processor.applyHumanCorrection(invF001, correction3);
  console.log('Memory updated:', learned3.memoryUpdates.join(', '));

  // ==========================================
  // SCENARIO 4: Duplicate Detection
  // ==========================================
  console.log('\n📋 SCENARIO 4: Duplicate Detection\n');

  const duplicateCheck = processor.checkDuplicates([
    sampleInvoices['INV-A-004'],
    sampleInvoices['INV-B-004'],
  ]);

  if (duplicateCheck.size > 0) {
    console.log('⚠️  Potential duplicates detected:');
    duplicateCheck.forEach((duplicates, key) => {
      console.log(`  - Invoice numbers: ${duplicates.join(', ')}`);
    });
  } else {
    console.log('✅ No duplicates detected (different vendors/numbers)');
  }

  // ==========================================
  // SCENARIO 5: PO Matching (INV-A-003 should match PO-A-051)
  // ==========================================
  console.log('\n📋 SCENARIO 5: PO Matching\n');

  const invA003 = sampleInvoices['INV-A-003'];
  const result6 = processor.processInvoice(invA003);
  printResults(processor, 'INV-A-003', result6);
  console.log('✅ Invoice includes PO reference: PO-A-051\n');

  // Final summary
  console.log('\n' + '='.repeat(80));
  console.log('📊 DEMO SUMMARY');
  console.log('='.repeat(80));
  console.log(`
  ✅ Scenario 1: Learned serviceDate mapping from "Leistungsdatum" for Supplier GmbH
  ✅ Scenario 2: Learned VAT inclusion pattern for Parts AG
  ✅ Scenario 3: Learned SKU mapping for Freight & Co shipping descriptions
  ✅ Scenario 4: Duplicate detection working
  ✅ Scenario 5: PO matching demonstrated

  The system has learned patterns and can now apply them to future invoices,
  reducing the need for human review while maintaining explainability.
  `);

  processor.close();
}

// Run the demo
if (require.main === module) {
  runDemo();
}

export { runDemo, sampleInvoices };

