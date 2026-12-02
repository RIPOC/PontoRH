// Nomes das tabelas e o contrato que qualquer backend de persistência tem de cumprir.
// Vive num módulo próprio para que o backend SQLite (Electron) e o backend
// IndexedDB (browser) possam partilhá-lo sem se importarem um ao outro.

export type TableName =
  | 'companies' | 'batches' | 'employees'
  | 'timeRecords' | 'editLogs' | 'alerts' | 'settings'
  | 'bancoMovimentos'

export const TABLE_NAMES: TableName[] = [
  'companies', 'batches', 'employees', 'timeRecords', 'editLogs', 'alerts', 'settings',
  'bancoMovimentos',
]

export interface DbApi {
  snapshot(): Promise<Record<TableName, any[]>>
  getAll(table: TableName): Promise<any[]>
  get(table: TableName, id: number): Promise<any>
  add(table: TableName, obj: any): Promise<number>
  update(table: TableName, id: number, changes: any): Promise<number>
  put(table: TableName, obj: any): Promise<number>
  bulkAdd(table: TableName, objs: any[]): Promise<number>
  bulkUpdate(table: TableName, items: Array<{ id: number; changes: any }>): Promise<number>
  bulkRemove(table: TableName, ids: number[]): Promise<number>
  remove(table: TableName, id: number): Promise<void>
  clear(table: TableName): Promise<void>
  count(table: TableName): Promise<number>
  filePath(): Promise<string>
}
