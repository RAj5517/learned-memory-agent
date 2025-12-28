/**
 * File-based JSON persistence layer for memories (alternative to SQLite)
 */

import * as fs from 'fs';
import * as path from 'path';
import { StoredMemory } from './types';
import { VendorMemory, CorrectionMemory, ResolutionMemory } from '../types';

type MemoryType = 'vendor' | 'correction' | 'resolution';

export class FileDatabase {
  private dbPath: string;
  private memories: Map<string, StoredMemory>;

  constructor(dbPath: string = 'memory.json') {
    this.dbPath = dbPath;
    this.memories = new Map();
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (fs.existsSync(this.dbPath)) {
      try {
        const data = fs.readFileSync(this.dbPath, 'utf-8');
        const records: StoredMemory[] = JSON.parse(data);
        records.forEach(record => {
          this.memories.set(record.id, record);
        });
      } catch (error) {
        console.warn(`Failed to load database from ${this.dbPath}:`, error);
        this.memories = new Map();
      }
    }
  }

  private saveToDisk(): void {
    try {
      const records = Array.from(this.memories.values());
      fs.writeFileSync(this.dbPath, JSON.stringify(records, null, 2), 'utf-8');
    } catch (error) {
      console.error(`Failed to save database to ${this.dbPath}:`, error);
      throw error;
    }
  }

  insertMemory(memory: VendorMemory | CorrectionMemory | ResolutionMemory, type: MemoryType): void {
    const vendorName = 'vendorName' in memory ? memory.vendorName : null;
    const successCount = 'successCount' in memory ? memory.successCount : 0;

    const stored: StoredMemory = {
      id: memory.id,
      type,
      vendor_name: vendorName || null,
      data: JSON.stringify(memory),
      confidence: memory.confidence,
      usage_count: memory.usageCount,
      success_count: successCount,
      last_used: memory.lastUsed,
      created_at: memory.createdAt,
      metadata: JSON.stringify(memory.metadata || {}),
    };

    this.memories.set(memory.id, stored);
    this.saveToDisk();
  }

  updateMemory(id: string, updates: Partial<StoredMemory>): void {
    const existing = this.memories.get(id);
    if (!existing) return;

    const updated: StoredMemory = {
      ...existing,
      ...updates,
    };

    this.memories.set(id, updated);
    this.saveToDisk();
  }

  findMemories(query: {
    type?: MemoryType;
    vendorName?: string;
    minConfidence?: number;
  }): StoredMemory[] {
    let results = Array.from(this.memories.values());

    if (query.type) {
      results = results.filter(m => m.type === query.type);
    }
    if (query.vendorName) {
      results = results.filter(m => m.vendor_name === query.vendorName);
    }
    if (query.minConfidence !== undefined) {
      results = results.filter(m => m.confidence >= query.minConfidence!);
    }

    // Sort by confidence DESC, then usage_count DESC
    results.sort((a, b) => {
      if (b.confidence !== a.confidence) {
        return b.confidence - a.confidence;
      }
      return b.usage_count - a.usage_count;
    });

    return results;
  }

  findMemoryById(id: string): StoredMemory | null {
    return this.memories.get(id) || null;
  }

  getAllMemories(): StoredMemory[] {
    return Array.from(this.memories.values()).sort((a, b) => 
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  deleteMemory(id: string): void {
    this.memories.delete(id);
    this.saveToDisk();
  }

  close(): void {
    // File-based storage doesn't need explicit closing
    this.saveToDisk();
  }
}

