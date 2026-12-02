import { db } from '../database'
import type { TimeRecord } from '../../types/entities'
import { EstadoRegisto } from '../../types/enums'

export const timeRecordRepo = {
  async getAll(): Promise<TimeRecord[]> {
    return db.timeRecords.orderBy('data').toArray()
  },

  async getByBatch(batchId: number): Promise<TimeRecord[]> {
    return db.timeRecords.where('batchId').equals(batchId).sortBy('data')
  },

  async getByEmployee(employeeId: number): Promise<TimeRecord[]> {
    return db.timeRecords.where('employeeId').equals(employeeId).sortBy('data')
  },

  async getByEmployeeAndBatch(employeeId: number, batchId: number): Promise<TimeRecord[]> {
    return db.timeRecords
      .where(['employeeId', 'batchId'])
      .equals([employeeId, batchId])
      .sortBy('data')
  },

  async getByEmployeeAndData(employeeId: number, data: string): Promise<TimeRecord[]> {
    return db.timeRecords
      .where('employeeId').equals(employeeId)
      .and(r => r.data === data)
      .toArray()
  },

  async getConflitos(): Promise<TimeRecord[]> {
    return db.timeRecords.where('hasConflict').equals(1).toArray()
  },

  async getPorRever(): Promise<TimeRecord[]> {
    return db.timeRecords.where('estado').equals(EstadoRegisto.PorRever).toArray()
  },

  async getEditados(): Promise<TimeRecord[]> {
    return db.timeRecords.where('isEdited').equals(1).toArray()
  },

  async add(record: Omit<TimeRecord, 'id'>): Promise<number> {
    return db.timeRecords.add(record as TimeRecord)
  },

  async bulkAdd(records: Omit<TimeRecord, 'id'>[]): Promise<void> {
    await db.timeRecords.bulkAdd(records as TimeRecord[])
  },

  async update(id: number, changes: Partial<TimeRecord>): Promise<void> {
    await db.timeRecords.update(id, changes)
  },

  async delete(id: number): Promise<void> {
    await db.timeRecords.delete(id)
  },

  async deleteByBatch(batchId: number): Promise<void> {
    await db.timeRecords.where('batchId').equals(batchId).delete()
  },

  async count(): Promise<number> {
    return db.timeRecords.count()
  },

  async countByBatch(batchId: number): Promise<number> {
    return db.timeRecords.where('batchId').equals(batchId).count()
  },
}
