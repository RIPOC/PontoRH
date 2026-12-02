import { db } from '../database'
import type { EditLog } from '../../types/entities'

export const editLogRepo = {
  async getAll(): Promise<EditLog[]> {
    return db.editLogs.orderBy('dataHora').reverse().toArray()
  },

  async getByRecord(recordId: number): Promise<EditLog[]> {
    return db.editLogs.where('recordId').equals(recordId).sortBy('dataHora')
  },

  async add(log: Omit<EditLog, 'id'>): Promise<number> {
    return db.editLogs.add(log as EditLog)
  },

  async bulkAdd(logs: Omit<EditLog, 'id'>[]): Promise<void> {
    await db.editLogs.bulkAdd(logs as EditLog[])
  },

  async deleteByRecord(recordId: number): Promise<void> {
    await db.editLogs.where('recordId').equals(recordId).delete()
  },

  async count(): Promise<number> {
    return db.editLogs.count()
  },
}
