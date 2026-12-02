// Backend de persistência para quando a aplicação corre no browser (sem Electron).
// Implementa o mesmo contrato DbApi que a ponte SQLite do Electron, assente em
// IndexedDB via Dexie, para que o resto do código não note a diferença.
//
// Só é preciso `++id` no esquema: todas as consultas (where/filter/orderBy) são
// feitas em memória sobre a cache do localData, nunca contra índices do Dexie.
import Dexie from 'dexie'
import { TABLE_NAMES, type DbApi, type TableName } from './tables'

const DB_NAME = 'pontorh'

// Remove um id nulo para que o auto-incremento entre em ação, tal como faz a
// camada SQLite (que descarta o id quando vem a null/undefined).
function withoutNullId(obj: any): any {
  if (obj && (obj.id === null || obj.id === undefined)) {
    const { id: _omitido, ...resto } = obj
    return resto
  }
  return obj
}

export function createIndexedDbApi(): DbApi {
  const dexie = new Dexie(DB_NAME)
  // v2 acrescenta a store bancoMovimentos; Dexie faz o upgrade de bases v1 em browser.
  dexie.version(2).stores(
    Object.fromEntries(TABLE_NAMES.map(t => [t, '++id'])),
  )

  const table = (name: TableName) => dexie.table(name)

  return {
    async snapshot() {
      const out = {} as Record<TableName, any[]>
      await Promise.all(TABLE_NAMES.map(async t => { out[t] = await table(t).toArray() }))
      return out
    },
    getAll: async t => table(t).toArray(),
    get: async (t, id) => table(t).get(id),
    add: async (t, obj) => Number(await table(t).add(withoutNullId(obj))),
    update: async (t, id, changes) => table(t).update(id, changes),
    put: async (t, obj) => Number(await table(t).put(withoutNullId(obj))),
    async bulkAdd(t, objs) {
      await table(t).bulkAdd(objs.map(withoutNullId))
      return objs.length   // a camada SQLite devolve o total inserido, não a última chave
    },
    async bulkUpdate(t, items) {
      const existentes = await table(t).bulkGet(items.map(i => i.id))
      const fundidos = existentes
        .map((atual, i) => (atual ? { ...atual, ...items[i].changes, id: items[i].id } : null))
        .filter(Boolean)
      await table(t).bulkPut(fundidos as any[])
      return fundidos.length
    },
    remove: async (t, id) => { await table(t).delete(id) },
    bulkRemove: async (t, ids) => { await table(t).bulkDelete(ids); return ids.length },
    clear: async t => table(t).clear(),
    count: async t => table(t).count(),
    filePath: async () => `IndexedDB "${DB_NAME}" (${location.origin})`,
  }
}
