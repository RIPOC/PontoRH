import { db } from '../database'
import type { Alert } from '../../types/entities'

export const alertRepo = {
  async getAll(): Promise<Alert[]> {
    return db.alerts.orderBy('dataHora').reverse().toArray()
  },

  async getAtivos(): Promise<Alert[]> {
    return db.alerts.where('resolvido').equals(0).toArray()
  },

  async getByBatch(batchId: number): Promise<Alert[]> {
    return db.alerts.where('batchId').equals(batchId).toArray()
  },

  async getByEmployee(employeeId: number): Promise<Alert[]> {
    return db.alerts.where('employeeId').equals(employeeId).toArray()
  },

  async add(alert: Omit<Alert, 'id'>): Promise<number> {
    return db.alerts.add(alert as Alert)
  },

  async bulkAdd(alerts: Omit<Alert, 'id'>[]): Promise<void> {
    if (alerts.length > 0) await db.alerts.bulkAdd(alerts as Alert[])
  },

  async resolver(id: number): Promise<void> {
    await db.alerts.update(id, { resolvido: true })
  },

  async deleteByBatch(batchId: number): Promise<void> {
    await db.alerts.where('batchId').equals(batchId).delete()
  },

  async count(): Promise<number> {
    return db.alerts.count()
  },

  async countAtivos(): Promise<number> {
    return db.alerts.where('resolvido').equals(0).count()
  },
}
