import { db } from '../database'
import type { ImportBatch } from '../../types/entities'

export const batchRepo = {
  async getAll(): Promise<ImportBatch[]> {
    return db.batches.orderBy('dataImportacao').reverse().toArray()
  },

  async getById(id: number): Promise<ImportBatch | undefined> {
    return db.batches.get(id)
  },

  async add(batch: Omit<ImportBatch, 'id'>): Promise<number> {
    return db.batches.add(batch as ImportBatch)
  },

  async update(id: number, changes: Partial<ImportBatch>): Promise<void> {
    await db.batches.update(id, changes)
  },

  async delete(id: number): Promise<void> {
    await db.batches.delete(id)
  },

  async count(): Promise<number> {
    return db.batches.count()
  },
}
