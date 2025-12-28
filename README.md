# Learned Memory System for AI Document Automation

## Overview

This project implements a **Learned Memory Layer** for AI agent systems that process invoices. The system learns from past human corrections and vendor-specific patterns to improve automation rates over time, while maintaining explainability and auditability.

## Key Features

- **Memory-Driven Learning**: Stores and retrieves reusable insights from past invoice processing
- **Three Memory Types**:
  - **Vendor Memory**: Vendor-specific field mappings and patterns (e.g., "Leistungsdatum" → serviceDate)
  - **Correction Memory**: Learned patterns from repeated corrections
  - **Resolution Memory**: Tracks how discrepancies were resolved
- **Decision Logic**: Auto-accept, auto-correct, or escalate based on confidence scores
- **Persistence**: File-based JSON storage for memory persistence across runs (SQLite-compatible interface)
- **Audit Trail**: Complete traceability of all memory operations

## Architecture

### Core Components

1. **MemoryManager** (`src/memory/memory-manager.ts`)
   - **Recall**: Retrieves relevant memories for a given invoice
   - **Apply**: Normalizes fields and suggests corrections based on memories
   - **Decide**: Determines action (auto-accept/correct/escalate) based on confidence
   - **Learn**: Stores new memories and reinforces existing ones

2. **InvoiceProcessor** (`src/processor.ts`)
   - Main entry point for processing invoices
   - Orchestrates the memory workflow (Recall → Apply → Decide → Learn)
   - Handles vendor-specific normalizations
   - Duplicate detection

3. **MemoryDatabase** (`src/memory/file-database.ts`)
   - File-based JSON persistence layer
   - Stores all memory types with confidence tracking
   - Supports querying by vendor, type, and confidence threshold
   - Cross-platform compatible (no native dependencies)

## Design Decisions

### Memory Confidence System

- **Initial Confidence**: New memories start at 0.7 (70%)
- **Reinforcement**: Success increases confidence by 0.05 (up to 1.0)
- **Weakening**: Failure decreases confidence by 0.1 (down to 0.0)
- **Decay**: Unused memories (>90 days) gradually lose confidence
- **Thresholds**:
  - `HIGH_CONFIDENCE_THRESHOLD = 0.8`: Auto-accept
  - `CONFIDENCE_THRESHOLD = 0.6`: Auto-correct
  - Below threshold: Requires human review

### Pattern Matching Strategy

The system uses multiple strategies to match memories:

1. **Vendor-Specific Matching**: Memories tied to specific vendors have higher priority
2. **Pattern-Based Matching**: Extracts context around keywords (e.g., "Leistungsdatum", "MwSt. inkl.")
3. **Usage-Based Confidence**: Frequently used memories gain higher confidence
4. **Success Rate Tracking**: Memories with high success rates are preferred

### Learning Strategy

1. **Field Mapping Learning**: When a human corrects a field, the system:
   - Extracts patterns from raw text
   - Creates vendor-specific memory linking pattern → field
   - Reinforces existing memories if pattern already exists

2. **Correction Learning**: Error patterns are stored with their corrections
3. **Resolution Learning**: Human decisions (accept/reject/modify) are recorded for future reference

### Duplicate Detection

Invoices are considered duplicates if they share:
- Same vendor
- Same invoice number
- Same invoice date (within same day)

## Output Contract

Each processed invoice returns this JSON structure:

```json
{
  "normalizedInvoice": {
    "vendor": "Supplier GmbH",
    "invoiceNumber": "INV-A-001",
    "serviceDate": "2024-01-10",
    // ... other normalized fields
  },
  "proposedCorrections": [
    "Applied vendor memory: serviceDate = 2024-01-10"
  ],
  "requiresHumanReview": false,
  "reasoning": "High confidence (0.85) based on 2 memory matches. Auto-approved.",
  "confidenceScore": 0.85,
  "memoryUpdates": [],
  "auditTrail": [
    {
      "step": "recall",
      "timestamp": "2024-01-15T10:00:00.000Z",
      "details": "Retrieved 2 memory matches for vendor: Supplier GmbH"
    },
    {
      "step": "apply",
      "timestamp": "2024-01-15T10:00:00.100Z",
      "details": "Applied 1 corrections based on memories"
    },
    {
      "step": "decide",
      "timestamp": "2024-01-15T10:00:00.200Z",
      "details": "Decision: AUTO_PROCESSED (confidence: 0.85)"
    }
  ]
}
```

## Getting Started

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Installation

```bash
npm install
```

### Build

```bash
npm run build
```

### Run Demo

```bash
npm run demo
```

The demo script (`src/demo.ts`) demonstrates:

1. **Scenario 1**: Learning serviceDate mapping from "Leistungsdatum" for Supplier GmbH
2. **Scenario 2**: Learning VAT inclusion pattern for Parts AG
3. **Scenario 3**: Learning SKU mapping for Freight & Co shipping descriptions
4. **Scenario 4**: Duplicate detection
5. **Scenario 5**: PO matching

### Usage Example

```typescript
import { InvoiceProcessor } from './processor';
import { ExtractedInvoice, HumanCorrection } from './types';

const processor = new InvoiceProcessor('memory.db');

// Process first invoice
const invoice: ExtractedInvoice = {
  vendor: 'Supplier GmbH',
  invoiceNumber: 'INV-A-001',
  rawText: '...',
  // ... other fields
};

const result = processor.processInvoice(invoice);
console.log(result);

// Apply human correction
const correction: HumanCorrection = {
  invoiceId: 'INV-A-001',
  field: 'serviceDate',
  originalValue: undefined,
  correctedValue: '2024-01-10',
  reason: 'Leistungsdatum maps to serviceDate',
  timestamp: new Date().toISOString(),
};

processor.applyHumanCorrection(invoice, correction);

// Process second invoice (will use learned memory)
const invoice2: ExtractedInvoice = {
  vendor: 'Supplier GmbH',
  invoiceNumber: 'INV-A-002',
  rawText: '...',
  // ... other fields
};

const result2 = processor.processInvoice(invoice2);
// result2.normalizedInvoice.serviceDate will be automatically extracted!
```

## Expected Outcomes (Based on Requirements)

### Supplier GmbH

✅ **INV-A-001 → INV-A-002**: After learning from INV-A-001, the system reliably extracts `serviceDate` from "Leistungsdatum" for later Supplier GmbH invoices.

✅ **INV-A-003**: Should be auto-suggested to match PO-A-051 (single matching PO + item match) after learning.

### Parts AG

✅ **INV-B-001 → INV-B-002**: After learning from INV-B-001, invoices with "MwSt. inkl." / "Prices incl. VAT" trigger tax recalculation with clear reasoning.

✅ **Missing Currency**: Currency is recovered from rawText with vendor-specific confidence.

### Freight & Co

✅ **Skonto Terms**: Skonto terms are detected and recorded as structured memory; later invoices are flagged less often.

✅ **SKU Mapping**: Descriptions like "Seefracht/Shipping" map to SKU FREIGHT with increasing confidence.

### Duplicates

✅ **INV-A-004 and INV-B-004**: Should be flagged as potential duplicates if they share vendor, invoice number, and close dates.

## Database Schema

The file-based database stores memories in JSON format (`memory.json`):

```json
[
  {
    "id": "uuid",
    "type": "vendor|correction|resolution",
    "vendor_name": "Supplier GmbH",
    "data": "{...}",  // JSON stringified memory object
    "confidence": 0.85,
    "usage_count": 5,
    "success_count": 5,
    "last_used": "2024-01-15T10:00:00.000Z",
    "created_at": "2024-01-10T10:00:00.000Z",
    "metadata": "{}"
  }
]
```

The schema supports:
- All three memory types (vendor, correction, resolution)
- Confidence tracking and evolution
- Usage and success statistics
- Vendor-specific and general memories

## Testing Strategy

The demo script (`src/demo.ts`) provides comprehensive testing scenarios:

1. **First Invoice Processing**: Shows system behavior without prior memory
2. **Human Correction Application**: Demonstrates learning mechanism
3. **Subsequent Invoice Processing**: Shows improved automation due to learned memories
4. **Edge Cases**: Duplicate detection, missing fields, pattern variations

## Future Enhancements

Potential improvements for production:

1. **Memory Visualization UI**: Web interface to view and manage memories
2. **Advanced Pattern Matching**: NLP-based pattern extraction
3. **Confidence Calibration**: Machine learning for confidence score adjustment
4. **Memory Clustering**: Group similar memories to reduce redundancy
5. **Memory Pruning**: Automatic removal of low-confidence, unused memories
6. **Multi-vendor Patterns**: Learn cross-vendor patterns when appropriate

## License

MIT

## Documentation

Complete documentation is available in multiple formats:

- **README.md** - This file: Overview and quick reference
- **QUICK_START.md** - Get running in 30 seconds
- **DOCUMENTATION.md** - Comprehensive guide with architecture, concepts, and detailed explanations
- **VIDEO_GUIDE.md** - Step-by-step guide for recording the demo video
- **DOCS_INDEX.md** - Documentation index (start here to find what you need!)

**Recommended**: Start with `QUICK_START.md` to get it running, then read `README.md` for understanding, and `DOCUMENTATION.md` for deep dive.

## Submission

**Completed assignment submission to**: recruit@flowbitai.com

**Deadline**: 28th December 2025

**Deliverables**:
- ✅ Working code (TypeScript, strict mode)
- ✅ GitHub repository link
- ✅ README with design explanation
- ✅ Demo runner script
- ✅ Comprehensive documentation (DOCUMENTATION.md)
- ✅ Video recording guide (VIDEO_GUIDE.md)
- ⏳ Video demo (to be created - see VIDEO_GUIDE.md for instructions)

