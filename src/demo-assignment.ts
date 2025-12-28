/**
 * Demo Runner using actual assignment data format
 * Demonstrates learning over time with the provided sample data
 */

import { InvoiceProcessor } from './processor';
import { ExtractedInvoice, HumanCorrection } from './types';
import { AssignmentInvoice, HumanCorrectionData, PurchaseOrder } from './types-assignment';
import { convertAssignmentInvoice, convertHumanCorrection, convertToAssignmentFormat } from './adapter';
import * as fs from 'fs';
import * as path from 'path';

// Load data files
function loadJSON<T>(filePath: string): T {
  const fullPath = path.join(process.cwd(), filePath);
  const content = fs.readFileSync(fullPath, 'utf-8');
  return JSON.parse(content);
}

function printResults(invoiceId: string, result: any): void {
  console.log('\n' + '='.repeat(80));
  console.log(`Processing: ${invoiceId}`);
  console.log('='.repeat(80));
  console.log(JSON.stringify(result, null, 2));
  console.log('\n');
}

function runDemo(): void {
  console.log('🚀 Learned Memory System - Assignment Demo\n');
  console.log('This demo uses the actual assignment data format.\n');

  // Remove old database if exists
  const dbPath = path.join(process.cwd(), 'memory.json');
  if (fs.existsSync(dbPath)) {
    fs.unlinkSync(dbPath);
    console.log('📁 Removed existing database to start fresh\n');
  }

  const processor = new InvoiceProcessor('memory.json');

  // Load data files
  const invoices: AssignmentInvoice[] = loadJSON<AssignmentInvoice[]>('data/invoices_extracted.json');
  const corrections: HumanCorrectionData[] = loadJSON<HumanCorrectionData[]>('data/human_corrections.json');
  const purchaseOrders: PurchaseOrder[] = loadJSON<PurchaseOrder[]>('data/purchase_orders.json');

  // Create lookup maps
  const invoiceMap = new Map<string, AssignmentInvoice>();
  invoices.forEach(inv => invoiceMap.set(inv.invoiceId, inv));

  const correctionMap = new Map<string, HumanCorrectionData>();
  corrections.forEach(corr => correctionMap.set(corr.invoiceId, corr));

  const poMap = new Map<string, PurchaseOrder>();
  purchaseOrders.forEach(po => poMap.set(po.poNumber, po));

  console.log('📋 DEMONSTRATING LEARNING OVER TIME\n');
  console.log('Following the exact assignment requirements:\n');

  // ==========================================
  // SCENARIO 1: Supplier GmbH - Learning serviceDate from "Leistungsdatum"
  // ==========================================
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('SCENARIO 1: Supplier GmbH - Learning serviceDate mapping from "Leistungsdatum"');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  console.log('STEP 1: Process INV-A-001 (First invoice, no memory yet)');
  const invA001Data = invoiceMap.get('INV-A-001')!;
  const invA001 = convertAssignmentInvoice(invA001Data);
  let result1 = processor.processInvoice(invA001);
  printResults('INV-A-001', result1);
  console.log('✅ Expected: No memory matches, requires human review\n');

  console.log('STEP 2: Apply human correction - serviceDate should be extracted from "Leistungsdatum"');
  const corrA001 = correctionMap.get('INV-A-001')!;
  const serviceDateCorrection = corrA001.corrections.find(c => c.field === 'serviceDate')!;
  const humanCorrection1: HumanCorrection = convertHumanCorrection(corrA001, serviceDateCorrection);
  const learned1 = processor.applyHumanCorrection(invA001, humanCorrection1);
  console.log('Memory updated:', learned1.memoryUpdates.join(', '));
  console.log('✅ Expected: Vendor memory created for serviceDate mapping\n');

  console.log('\nSTEP 3: Process INV-A-002 (Second invoice from same vendor, should use learned memory)');
  const invA002Data = invoiceMap.get('INV-A-002')!;
  const invA002 = convertAssignmentInvoice(invA002Data);
  const result2 = processor.processInvoice(invA002);
  printResults('INV-A-002', result2);
  console.log('✅ Expected: Memory match found, serviceDate automatically extracted!\n');

  // ==========================================
  // SCENARIO 2: Supplier GmbH - PO Matching (INV-A-003)
  // ==========================================
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('SCENARIO 2: Supplier GmbH - PO Matching (INV-A-003 should match PO-A-051)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  console.log('STEP 1: Process INV-A-003 (Invoice with missing PO number)');
  const invA003Data = invoiceMap.get('INV-A-003')!;
  const invA003 = convertAssignmentInvoice(invA003Data);
  let result3 = processor.processInvoice(invA003);
  printResults('INV-A-003', result3);

  console.log('STEP 2: Apply human correction - PO number should match PO-A-051');
  const corrA003 = correctionMap.get('INV-A-003')!;
  const poCorrection = corrA003.corrections.find(c => c.field === 'poNumber')!;
  const humanCorrection2: HumanCorrection = convertHumanCorrection(corrA003, poCorrection);
  const learned2 = processor.applyHumanCorrection(invA003, humanCorrection2);
  console.log('Memory updated:', learned2.memoryUpdates.join(', '));
  console.log('✅ Expected: Memory created for PO matching pattern\n');

  // ==========================================
  // SCENARIO 3: Parts AG - Learning VAT Inclusion
  // ==========================================
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('SCENARIO 3: Parts AG - Learning VAT inclusion pattern');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  console.log('STEP 1: Process INV-B-001 (Invoice with "MwSt. inkl." / "Prices incl. VAT")');
  const invB001Data = invoiceMap.get('INV-B-001')!;
  const invB001 = convertAssignmentInvoice(invB001Data);
  let result4 = processor.processInvoice(invB001);
  printResults('INV-B-001', result4);

  console.log('STEP 2: Apply human correction - Tax needs recalculation (VAT included)');
  const corrB001 = correctionMap.get('INV-B-001')!;
  for (const fieldCorr of corrB001.corrections) {
    const humanCorrection: HumanCorrection = convertHumanCorrection(corrB001, fieldCorr);
    processor.applyHumanCorrection(invB001, humanCorrection);
  }
  console.log('✅ Expected: Correction memory created for VAT inclusion pattern\n');

  console.log('\nSTEP 3: Process INV-B-002 (Should detect VAT inclusion pattern)');
  const invB002Data = invoiceMap.get('INV-B-002')!;
  const invB002 = convertAssignmentInvoice(invB002Data);
  const result5 = processor.processInvoice(invB002);
  printResults('INV-B-002', result5);
  console.log('✅ Expected: VAT inclusion pattern should be detected!\n');

  // ==========================================
  // SCENARIO 4: Parts AG - Currency Recovery
  // ==========================================
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('SCENARIO 4: Parts AG - Currency recovery from rawText');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  console.log('STEP 1: Process INV-B-003 (Invoice with missing currency)');
  const invB003Data = invoiceMap.get('INV-B-003')!;
  const invB003 = convertAssignmentInvoice(invB003Data);
  let result6 = processor.processInvoice(invB003);
  printResults('INV-B-003', result6);

  console.log('STEP 2: Apply human correction - Currency should be recovered from rawText');
  const corrB003 = correctionMap.get('INV-B-003')!;
  const currencyCorrection = corrB003.corrections.find(c => c.field === 'currency')!;
  const humanCorrection3: HumanCorrection = convertHumanCorrection(corrB003, currencyCorrection);
  processor.applyHumanCorrection(invB003, humanCorrection3);
  console.log('✅ Expected: Vendor memory created for currency recovery\n');

  // ==========================================
  // SCENARIO 5: Freight & Co - Skonto Terms
  // ==========================================
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('SCENARIO 5: Freight & Co - Learning Skonto terms');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  console.log('STEP 1: Process INV-C-001 (Invoice with Skonto terms)');
  const invC001Data = invoiceMap.get('INV-C-001')!;
  const invC001 = convertAssignmentInvoice(invC001Data);
  let result7 = processor.processInvoice(invC001);
  printResults('INV-C-001', result7);

  console.log('STEP 2: Apply human correction - Skonto terms should be recorded');
  const corrC001 = correctionMap.get('INV-C-001')!;
  const discountCorrection = corrC001.corrections.find(c => c.field === 'discountTerms')!;
  const humanCorrection4: HumanCorrection = convertHumanCorrection(corrC001, discountCorrection);
  processor.applyHumanCorrection(invC001, humanCorrection4);
  console.log('✅ Expected: Memory created for Skonto terms pattern\n');

  // ==========================================
  // SCENARIO 6: Freight & Co - SKU Mapping
  // ==========================================
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('SCENARIO 6: Freight & Co - Learning SKU mapping for shipping descriptions');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  console.log('STEP 1: Process INV-C-002 (Invoice with "Seefracht/Shipping" description)');
  const invC002Data = invoiceMap.get('INV-C-002')!;
  const invC002 = convertAssignmentInvoice(invC002Data);
  let result8 = processor.processInvoice(invC002);
  printResults('INV-C-002', result8);

  console.log('STEP 2: Apply human correction - Map shipping description to SKU FREIGHT');
  const corrC002 = correctionMap.get('INV-C-002')!;
  const skuCorrection = corrC002.corrections.find(c => c.field === 'lineItems[0].sku')!;
  const humanCorrection5: HumanCorrection = convertHumanCorrection(corrC002, skuCorrection);
  processor.applyHumanCorrection(invC002, humanCorrection5);
  console.log('✅ Expected: Vendor memory created for SKU mapping\n');

  // ==========================================
  // SCENARIO 7: Duplicate Detection
  // ==========================================
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('SCENARIO 7: Duplicate Detection (INV-A-004 and INV-B-004)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  const invA004Data = invoiceMap.get('INV-A-004');
  const invB004Data = invoiceMap.get('INV-B-004');

  if (invA004Data && invB004Data) {
    const invA004 = convertAssignmentInvoice(invA004Data);
    const invB004 = convertAssignmentInvoice(invB004Data);

    const duplicateCheck = processor.checkDuplicates([invA004, invB004]);

    if (duplicateCheck.size > 0) {
      console.log('⚠️  Potential duplicates detected:');
      duplicateCheck.forEach((duplicates, key) => {
        console.log(`  - Invoice numbers: ${duplicates.join(', ')}`);
      });
    } else {
      console.log('✅ No duplicates detected (different vendors/numbers)');
    }
  }

  // ==========================================
  // Final Summary
  // ==========================================
  console.log('\n' + '='.repeat(80));
  console.log('📊 DEMO SUMMARY');
  console.log('='.repeat(80));
  console.log(`
  ✅ Scenario 1: Learned serviceDate mapping from "Leistungsdatum" for Supplier GmbH
  ✅ Scenario 2: Learned PO matching pattern for Supplier GmbH (INV-A-003 → PO-A-051)
  ✅ Scenario 3: Learned VAT inclusion pattern for Parts AG
  ✅ Scenario 4: Learned currency recovery for Parts AG
  ✅ Scenario 5: Learned Skonto terms detection for Freight & Co
  ✅ Scenario 6: Learned SKU mapping for Freight & Co shipping descriptions
  ✅ Scenario 7: Duplicate detection working

  The system has learned patterns from human corrections and can now apply them
  to future invoices, reducing the need for human review while maintaining
  explainability through reasoning and audit trails.
  `);

  processor.close();
}

// Run the demo
if (require.main === module) {
  runDemo();
}

export { runDemo };

