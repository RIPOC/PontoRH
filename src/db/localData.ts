// Cache em memória de todas as tabelas, sincronizada com o backend de persistência.
// Expõe uma API semelhante à do Dexie para minimizar alterações nas páginas/repositórios,
// e um useLiveQuery próprio que re-executa as consultas quando os dados mudam.
//
// Há dois backends possíveis, ambos a cumprir o contrato DbApi:
//  - SQLite em ficheiro, via IPC do Electron (modo desktop, o normal);
//  - IndexedDB, quando a aplicação corre num separador de browser sem Electron.
import { useEffect, useState } from 'react'
import { TABLE_NAMES, type DbApi, type TableName } from './tables'
import { createIndexedDbApi } from './indexedDbApi'

export type { TableName }

const sqliteApi: DbApi | undefined = (globalThis as any).pontoRH?.db
const api: DbApi = sqliteApi ?? createIndexedDbApi()

/** true quando os dados estão a ser guardados no ficheiro .db via Electron */
export function hasSqliteBackend(): boolean {
  return !!sqliteApi
}

export function backendKind(): 'sqlite' | 'indexeddb' {
  return sqliteApi ? 'sqlite' : 'indexeddb'
}

// ── Cache em memória + reatividade ────────────────────────────────────────────
const cache: Record<TableName, any[]> = {
  companies: [], batches: [], employees: [], timeRecords: [], editLogs: [], alerts: [], settings: [],
  bancoMovimentos: [],
}
let version = 0
let loaded = false
const listeners = new Set<() => void>()

function bump() { version++; listeners.forEach(l => l()) }
function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } }

export function isLoaded() { return loaded }

// Carrega todas as tabelas do backend para a cache (uma vez, no arranque)
export async function loadAll() {
  const snap = await api.snapshot()
  for (const t of TABLE_NAMES) cache[t] = snap[t] ?? []
  loaded = true
  bump()
}

// Recarrega uma tabela após uma mutação, garantindo que a cache reflete o que ficou gravado (ids, etc.)
async function reload(name: TableName) {
  cache[name] = await api.getAll(name)
  bump()
}

export async function dbFilePath(): Promise<string> {
  return api.filePath()
}

// ── Utilitários de consulta ───────────────────────────────────────────────────
function cmp(field: string) {
  return (a: any, b: any) => {
    const x = a?.[field], y = b?.[field]
    if (x < y) return -1
    if (x > y) return 1
    return 0
  }
}

// Dexie indexa booleanos como 0/1; aceitar equivalência boolean <-> 0/1
function eqMatch(rowVal: any, v: any) {
  if (rowVal === v) return true
  if (typeof rowVal === 'boolean') return Number(rowVal) === v
  return false
}

class Collection {
  private name: TableName
  private arr: any[]
  constructor(name: TableName, arr: any[]) {
    this.name = name
    this.arr = arr
  }
  reverse() { return new Collection(this.name, [...this.arr].reverse()) }
  filter(fn: (x: any) => boolean) { return new Collection(this.name, this.arr.filter(fn)) }
  and(fn: (x: any) => boolean) { return new Collection(this.name, this.arr.filter(fn)) }
  limit(n: number) { return new Collection(this.name, this.arr.slice(0, n)) }
  toArray() { return Promise.resolve([...this.arr]) }
  count() { return Promise.resolve(this.arr.length) }
  first() { return Promise.resolve(this.arr[0]) }
  sortBy(field: string) { return Promise.resolve([...this.arr].sort(cmp(field))) }
  async each(fn: (x: any) => void) { this.arr.forEach(fn) }
  async delete() {
    const ids = this.arr.map(r => r?.id).filter((id): id is number => id != null)
    if (ids.length > 0) await api.bulkRemove(this.name, ids)
    await reload(this.name)
    return this.arr.length
  }
  // Aplica alterações a todos os registos da coleção (objeto ou função ao estilo Dexie)
  async modify(changes: any) {
    const items = this.arr
      .filter(r => r?.id != null)
      .map(r => {
        let ch = changes
        if (typeof changes === 'function') { const copy = { ...r }; changes(copy); ch = copy }
        return { id: r.id as number, changes: ch }
      })
    if (items.length > 0) await api.bulkUpdate(this.name, items)
    await reload(this.name)
    return this.arr.length
  }
}

class WhereClause {
  private name: TableName
  private field: string | string[]
  constructor(name: TableName, field: string | string[]) {
    this.name = name
    this.field = field
  }
  equals(v: any) {
    const rows = cache[this.name]
    if (Array.isArray(this.field)) {
      const fields = this.field
      const vals = v as any[]
      return new Collection(this.name, rows.filter(r => fields.every((f, i) => eqMatch(r?.[f], vals[i]))))
    }
    const field = this.field
    return new Collection(this.name, rows.filter(r => eqMatch(r?.[field], v)))
  }
}

class Table {
  public name: TableName
  constructor(name: TableName) {
    this.name = name
  }
  private get rows() { return cache[this.name] }

  toArray() { return Promise.resolve([...this.rows]) }
  count() { return Promise.resolve(this.rows.length) }
  get(id: number) { return Promise.resolve(this.rows.find(r => r.id === id)) }
  orderBy(field: string) { return new Collection(this.name, [...this.rows].sort(cmp(field))) }
  where(field: string | string[]) { return new WhereClause(this.name, field) }
  filter(fn: (x: any) => boolean) { return new Collection(this.name, this.rows.filter(fn)) }
  async each(fn: (x: any) => void) { this.rows.forEach(fn) }

  async add(obj: any): Promise<number> {
    const id = await api.add(this.name, obj)
    await reload(this.name)
    return id
  }
  async put(obj: any): Promise<number> {
    const id = await api.put(this.name, obj)
    await reload(this.name)
    return id
  }
  async update(id: number, changes: any): Promise<number> {
    const n = await api.update(this.name, id, changes)
    await reload(this.name)
    return n
  }
  async bulkAdd(objs: any[]): Promise<void> {
    await api.bulkAdd(this.name, objs)
    await reload(this.name)
  }
  /** Muitas alterações numa só gravação — evita reescrever a base por cada registo */
  async bulkUpdate(items: Array<{ id: number; changes: any }>): Promise<number> {
    if (items.length === 0) return 0
    const n = await api.bulkUpdate(this.name, items)
    await reload(this.name)
    return n
  }
  async delete(id: number): Promise<void> {
    await api.remove(this.name, id)
    await reload(this.name)
  }
  async clear(): Promise<void> {
    await api.clear(this.name)
    await reload(this.name)
  }
}

// Objeto `db` com a mesma forma usada pelo código (db.timeRecords.toArray(), etc.)
export const localDb = {
  companies:   new Table('companies'),
  batches:     new Table('batches'),
  employees:   new Table('employees'),
  timeRecords: new Table('timeRecords'),
  editLogs:    new Table('editLogs'),
  alerts:      new Table('alerts'),
  settings:    new Table('settings'),
  bancoMovimentos: new Table('bancoMovimentos'),
  // transação: sem atomicidade real, executa a função sequencialmente (dados pequenos)
  async transaction(_mode: string, _tables: any, fn: () => Promise<any>) {
    return fn()
  },
}

// ── useLiveQuery próprio ──────────────────────────────────────────────────────
// Re-executa o querier quando os dados mudam (bump) ou quando as deps mudam.
export function useLiveQuery<T>(querier: () => T | Promise<T>, deps: any[] = []): T | undefined {
  const [result, setResult] = useState<T | undefined>(undefined)
  useEffect(() => {
    let active = true
    const run = () => {
      Promise.resolve(querier()).then(r => { if (active) setResult(r) })
    }
    run()
    const unsub = subscribe(run)
    return () => { active = false; unsub() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return result
}
