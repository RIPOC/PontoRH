// Camada de base de dados SQLite via sql.js (WebAssembly, sem compilação nativa).
// Cada tabela guarda: id (chave) + json (objeto completo serializado).
// sql.js corre em memória; persistimos exportando os bytes para o ficheiro .db após cada alteração.
const initSqlJs = require('sql.js')
const fs = require('fs')
const path = require('path')

const TABLES = [
  'companies',
  'batches',
  'employees',
  'timeRecords',
  'editLogs',
  'alerts',
  'settings',
  'bancoMovimentos',
]

let db = null
let filePath = null

async function init(dbFile, wasmDir) {
  filePath = dbFile
  const SQL = await initSqlJs({ locateFile: (f) => path.join(wasmDir, f) })
  const bytes = fs.existsSync(dbFile) ? fs.readFileSync(dbFile) : null
  db = new SQL.Database(bytes && bytes.length ? bytes : undefined)
  for (const t of TABLES) {
    db.run(`CREATE TABLE IF NOT EXISTS "${t}" (
      id   INTEGER PRIMARY KEY AUTOINCREMENT,
      json TEXT NOT NULL
    )`)
  }
  save()
  return true
}

// Escreve o estado atual da base de dados para o ficheiro .db no disco
function save() {
  if (!db || !filePath) return
  const data = Buffer.from(db.export())
  const tmp = filePath + '.tmp'
  fs.writeFileSync(tmp, data)
  fs.renameSync(tmp, filePath) // escrita atómica: evita ficheiro corrompido se falhar a meio
}

function assertTable(table) {
  if (!TABLES.includes(table)) throw new Error(`Tabela desconhecida: ${table}`)
}

function getAll(table) {
  assertTable(table)
  const res = db.exec(`SELECT id, json FROM "${table}"`)
  if (!res.length) return []
  return res[0].values.map(([id, json]) => {
    const o = JSON.parse(json)
    o.id = id
    return o
  })
}

function get(table, id) {
  assertTable(table)
  const stmt = db.prepare(`SELECT id, json FROM "${table}" WHERE id = ?`)
  stmt.bind([id])
  let obj
  if (stmt.step()) {
    const row = stmt.getAsObject()
    obj = JSON.parse(row.json)
    obj.id = row.id
  }
  stmt.free()
  return obj
}

function lastInsertId() {
  const r = db.exec('SELECT last_insert_rowid() AS id')
  return r[0].values[0][0]
}

function add(table, obj) {
  assertTable(table)
  const { id, ...rest } = obj || {}
  if (id != null) {
    db.run(`INSERT INTO "${table}" (id, json) VALUES (?, ?)`, [id, JSON.stringify(rest)])
    save()
    return id
  }
  db.run(`INSERT INTO "${table}" (json) VALUES (?)`, [JSON.stringify(rest)])
  const newId = lastInsertId()
  save()
  return newId
}

function update(table, id, changes) {
  assertTable(table)
  const existing = get(table, id)
  if (!existing) return 0
  const merged = { ...existing, ...changes }
  delete merged.id
  db.run(`UPDATE "${table}" SET json = ? WHERE id = ?`, [JSON.stringify(merged), id])
  save()
  return 1
}

function put(table, obj) {
  assertTable(table)
  const { id, ...rest } = obj || {}
  if (id != null) {
    db.run(
      `INSERT INTO "${table}" (id, json) VALUES (?, ?)
       ON CONFLICT(id) DO UPDATE SET json = excluded.json`,
      [id, JSON.stringify(rest)],
    )
    save()
    return id
  }
  return add(table, obj)
}

function bulkAdd(table, objs) {
  assertTable(table)
  db.run('BEGIN')
  try {
    for (const obj of objs) {
      const { id, ...rest } = obj || {}
      if (id != null) db.run(`INSERT INTO "${table}" (id, json) VALUES (?, ?)`, [id, JSON.stringify(rest)])
      else db.run(`INSERT INTO "${table}" (json) VALUES (?)`, [JSON.stringify(rest)])
    }
    db.run('COMMIT')
  } catch (e) {
    db.run('ROLLBACK')
    throw e
  }
  save()
  return objs.length
}

// Aplica muitas alterações de uma vez: uma única transação e uma única gravação
// do ficheiro. Actualizar registo a registo exportava a base inteira em cada um.
function bulkUpdate(table, items) {
  assertTable(table)
  db.run('BEGIN')
  try {
    for (const { id, changes } of items) {
      const existing = get(table, id)
      if (!existing) continue
      const merged = { ...existing, ...changes }
      delete merged.id
      db.run(`UPDATE "${table}" SET json = ? WHERE id = ?`, [JSON.stringify(merged), id])
    }
    db.run('COMMIT')
  } catch (e) {
    db.run('ROLLBACK')
    throw e
  }
  save()
  return items.length
}

// Apaga muitos registos de uma vez: uma única transação e uma única gravação
// do ficheiro. Apagar um a um (ex.: eliminar um lote inteiro de importação)
// exportava a base inteira a cada registo — lento e faz o UI parecer preso.
function bulkRemove(table, ids) {
  assertTable(table)
  db.run('BEGIN')
  try {
    for (const id of ids) {
      db.run(`DELETE FROM "${table}" WHERE id = ?`, [id])
    }
    db.run('COMMIT')
  } catch (e) {
    db.run('ROLLBACK')
    throw e
  }
  save()
  return ids.length
}

function remove(table, id) {
  assertTable(table)
  db.run(`DELETE FROM "${table}" WHERE id = ?`, [id])
  save()
}

function clear(table) {
  assertTable(table)
  db.run(`DELETE FROM "${table}"`)
  save()
}

function count(table) {
  assertTable(table)
  const r = db.exec(`SELECT COUNT(*) AS n FROM "${table}"`)
  return r.length ? r[0].values[0][0] : 0
}

module.exports = {
  TABLES,
  init,
  save,
  getAll,
  get,
  add,
  update,
  put,
  bulkAdd,
  bulkUpdate,
  bulkRemove,
  remove,
  clear,
  count,
}
