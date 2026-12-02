import { normalizeDate, diaSemanaFromDate, parseDurationToMinutes } from '../utils/timeUtils'
import { mapHeaders, extractField, diagnoseHeaders, lookupHeader, type FieldKey } from './fieldMapper'

export interface RawRow {
  [key: string]: unknown
}

export interface NormalizedRow {
  numero: string
  nome: string
  departamento: string
  data: string
  diaSemana: string
  tipoOriginal: string
  E1: string; S1: string
  E2: string; S2: string
  E3: string; S3: string
  E4: string; S4: string
  ausenciaImportada: number
  faltaImportada: number
  efetivoImportado: number
  extraImportado: number
  justificacaoOriginal: string
  rawData: string
}

export interface NormalizerResult {
  rows: NormalizedRow[]
  duplicadosRemovidos: number
  conflitos: Array<{ numero: string; nome: string; data: string; count: number }>
  cabecalhosRepetidos: number
  linhasVazias: number
  avisos: string[]
  // Diagnostic
  rawHeaders: string[]
  mappedColumns: { raw: string; field: FieldKey }[]
  unmappedColumns: string[]
  rawPreview: unknown[][]   // first 5 raw rows after header, for diagnosis
}

function isHeaderRow(row: unknown[], _knownHeaders: string[]): boolean {
  if (!Array.isArray(row)) return false
  const first = String(row[0] ?? '').trim().toLowerCase()
  const headerWords = ['nome', 'numero', 'número', 'data', 'date', 'trabalhador', 'nº', 'n.º']
  return headerWords.some(w => first.includes(w))
}

function isEmptyRow(row: unknown[]): boolean {
  return row.every(cell => cell === null || cell === undefined || String(cell).trim() === '')
}

function normaliseTimeStr(value: unknown): string {
  if (value === null || value === undefined) return ''
  const s = String(value).trim()
  if (!s || s === '-' || s === '0' || s === '00:00') return ''
  const n = parseFloat(s)
  if (!isNaN(n) && s.indexOf(':') === -1 && n > 0 && n < 1) {
    const totalMin = Math.round(n * 24 * 60)
    const h = Math.floor(totalMin / 60)
    const m = totalMin % 60
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }
  const match = s.match(/^(\d{1,2}):(\d{2})/)
  if (match) {
    return `${match[1].padStart(2, '0')}:${match[2]}`
  }
  return ''
}

const PUNCH_KEYS: FieldKey[] = ['E1', 'S1', 'E2', 'S2', 'E3', 'S3', 'E4', 'S4']

interface BlockIdentity {
  numero: string
  nome: string
  departamento: string
}

/** Index → FieldKey for every cell of a row that is a recognised header label */
function labelPositions(row: unknown[]): Map<number, FieldKey> {
  const labels = new Map<number, FieldKey>()
  row.forEach((cell, i) => {
    const key = lookupHeader(cell)
    if (key) labels.set(i, key)
  })
  return labels
}

/**
 * Identify a per-employee block row, i.e. one carrying "Número"/"Nome" labels
 * followed by their values. Layouts differ between exports — the labels and
 * their values may sit in adjacent columns or be spread apart by merged cells:
 *
 *   [1]"Número" [2]"1"  [5]"Nome" [9]"Rui ..."  [27]"Departamento" [33]"Administrativo"
 *   [0]"Número" [1]"105" [2]"Nome" [3]"Guido..." [4]"Departamento" [5]"Produção"
 *
 * So each value is taken as the first non-empty cell to the right of its label,
 * stopping at the next label. Returns null when the row carries no values —
 * that is a plain header row, not an employee block.
 */
function extractBlockIdentity(row: unknown[]): BlockIdentity | null {
  if (!Array.isArray(row)) return null
  const labels = labelPositions(row)

  const valueAfter = (start: number): string => {
    for (let i = start + 1; i < row.length; i++) {
      if (labels.has(i)) break
      const v = String(row[i] ?? '').trim()
      if (v) return v
    }
    return ''
  }

  let numero = ''
  let nome = ''
  let departamento = ''
  for (const [i, key] of labels) {
    if (key === 'numero' && !numero) numero = valueAfter(i)
    else if (key === 'nome' && !nome) nome = valueAfter(i)
    else if (key === 'departamento' && !departamento) departamento = valueAfter(i)
  }

  if (!numero && !nome) return null
  return { numero, nome, departamento }
}

/**
 * Build the column map from a per-block column header row, e.g.
 *   [0]"Data" [3]"Tipo" [8]"E1" [10]"S1" [13]"E2" ... [33]"Efectivo" [36]"Justificação"
 *
 * Positions are irregular and vary between exports, so they are always read
 * from the header row itself rather than assumed.
 */
function extractColumnMap(row: unknown[]): Map<FieldKey, number> | null {
  if (!Array.isArray(row)) return null
  const map = new Map<FieldKey, number>()
  for (const [i, key] of labelPositions(row)) {
    if (!map.has(key)) map.set(key, i)
  }
  if (!map.has('data')) return null
  if (!PUNCH_KEYS.some(k => map.has(k)) && !map.has('efetivo')) return null
  return map
}

/**
 * Convert an Excel datetime float (e.g. 46168.368) to "HH:MM".
 * The integer part is the date serial; the fractional part is the time.
 * Returns '' for zero/empty/invalid values (= no punch).
 */
function normaliseTimeFromDatetime(value: unknown): string {
  if (value === null || value === undefined) return ''
  const n = typeof value === 'number' ? value : parseFloat(String(value))
  if (isNaN(n) || n === 0) return ''
  const fraction = n > 1 ? n - Math.floor(n) : n
  if (fraction <= 0 || fraction >= 1) return ''
  const totalMin = Math.round(fraction * 24 * 60)
  if (totalMin <= 0) return ''
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** A punch cell may be an Excel datetime float or an "HH:MM" string */
function normalisePunch(value: unknown): string {
  if (typeof value === 'number') return normaliseTimeFromDatetime(value)
  return normaliseTimeStr(value)
}

function deduplicateAndDetectConflicts(
  normalizedRows: NormalizedRow[],
  avisos: string[],
): Pick<NormalizerResult, 'rows' | 'duplicadosRemovidos' | 'conflitos'> {
  let duplicadosRemovidos = 0

  const fingerprints = new Map<string, NormalizedRow>()
  for (const row of normalizedRows) {
    const key = `${row.numero}|${row.nome}|${row.data}|${row.E1}|${row.S1}|${row.E2}|${row.S2}|${row.tipoOriginal}`
    if (fingerprints.has(key)) {
      duplicadosRemovidos++
    } else {
      fingerprints.set(key, row)
    }
  }
  const deduped = Array.from(fingerprints.values())

  const byWorkerDate = new Map<string, NormalizedRow[]>()
  for (const row of deduped) {
    const key = `${row.numero || row.nome}|${row.data}`
    if (!byWorkerDate.has(key)) byWorkerDate.set(key, [])
    byWorkerDate.get(key)!.push(row)
  }

  const conflitos: NormalizerResult['conflitos'] = []
  for (const [, rows] of byWorkerDate) {
    if (rows.length > 1) {
      conflitos.push({ numero: rows[0].numero, nome: rows[0].nome, data: rows[0].data, count: rows.length })
    }
  }

  if (duplicadosRemovidos > 0) avisos.push(`${duplicadosRemovidos} linha(s) duplicada(s) removida(s).`)
  if (conflitos.length > 0) avisos.push(`${conflitos.length} conflito(s) detectado(s) (mesmo trabalhador + data com dados diferentes).`)

  return { rows: deduped, duplicadosRemovidos, conflitos }
}

/**
 * Parse the per-employee block format produced by clock report exports.
 *
 * The sheet is a printed report rather than a table: a company header, then one
 * block per employee. A block is an identity row followed by its own column
 * header row and the punch rows:
 *
 *   [1]"Número" [2]"1" [5]"Nome" [9]"Rui ..." [27]"Departamento" [33]"Administrativo"
 *   [0]"Data" [3]"Tipo" [8]"E1" [10]"S1" ... [33]"Efectivo" [36]"Justificação"
 *   [0]46168 [3]"Normal" [8]46168.368 [10]46168.544 ... [33]"08:00"
 *
 * Both the identity row and the column positions are resolved per block, since
 * the column layout differs between exports of the same system.
 */
function parseBlockFormat(rawMatrix: unknown[][], avisos: string[]): NormalizerResult {
  let linhasVazias = 0
  let cabecalhosRepetidos = 0
  const normalizedRows: NormalizedRow[] = []

  let currentNumero = ''
  let currentNome = ''
  let currentDepto = ''
  let colMap: Map<FieldKey, number> | null = null
  let headerRow: string[] = []
  let identityHeaders: string[] = []

  for (const row of rawMatrix) {
    if (!Array.isArray(row)) continue
    if (isEmptyRow(row)) { linhasVazias++; continue }

    const identity = extractBlockIdentity(row)
    if (identity) {
      currentNumero = identity.numero
      currentNome = identity.nome
      currentDepto = identity.departamento
      identityHeaders = [...labelPositions(row).keys()].map(i => String(row[i] ?? '').trim())
      cabecalhosRepetidos++
    }

    // Some exports put the identity and the column headers on the same row,
    // so this is checked even when an identity was just read.
    const cols = extractColumnMap(row)
    if (cols) {
      colMap = cols
      headerRow = row.map(c => String(c ?? '').trim())
      if (!identity) cabecalhosRepetidos++
      continue
    }
    if (identity) continue

    // Rows before the first block (company address, report title, …)
    if (!colMap) continue
    if (!currentNome && !currentNumero) continue

    const cell = (f: FieldKey): unknown => {
      const idx = colMap!.get(f)
      return idx === undefined ? undefined : row[idx]
    }
    const text = (f: FieldKey): string => String(cell(f) ?? '').trim()
    const duration = (f: FieldKey): number =>
      parseDurationToMinutes((cell(f) ?? '') as string | number)

    const dateRaw = cell('data')
    // Excel serials below 40000 (~2009) are noise, not report dates
    if (typeof dateRaw === 'number' && dateRaw < 40000) { linhasVazias++; continue }
    const data = normalizeDate(dateRaw as string | number | null | undefined)
    if (!data) { linhasVazias++; continue }

    normalizedRows.push({
      numero: currentNumero,
      nome: currentNome,
      departamento: currentDepto,
      data,
      diaSemana: text('diaSemana') || diaSemanaFromDate(data),
      tipoOriginal: text('tipoDia'),
      E1: normalisePunch(cell('E1')),
      S1: normalisePunch(cell('S1')),
      E2: normalisePunch(cell('E2')),
      S2: normalisePunch(cell('S2')),
      E3: normalisePunch(cell('E3')),
      S3: normalisePunch(cell('S3')),
      E4: normalisePunch(cell('E4')),
      S4: normalisePunch(cell('S4')),
      ausenciaImportada: duration('ausencia'),
      faltaImportada: duration('falta'),
      efetivoImportado: duration('efetivo'),
      extraImportado: duration('extra'),
      justificacaoOriginal: text('justificacao'),
      rawData: JSON.stringify(row),
    })
  }

  const { rows, duplicadosRemovidos, conflitos } = deduplicateAndDetectConflicts(normalizedRows, avisos)

  const nonEmptyHeaders = [...identityHeaders, ...headerRow.filter(Boolean)]
  const { mapped: mappedColumns, unmapped: unmappedColumns } = diagnoseHeaders(nonEmptyHeaders)

  return {
    rows,
    duplicadosRemovidos,
    conflitos,
    cabecalhosRepetidos,
    linhasVazias,
    avisos,
    rawHeaders: nonEmptyHeaders,
    mappedColumns,
    unmappedColumns,
    rawPreview: rawMatrix.slice(0, 5),
  }
}

/**
 * Normalise a raw 2D array (from SheetJS) into clean NormalizedRow objects.
 * Handles:
 *  - MAXLAC/Alumitermica per-employee block format (detected automatically)
 *  - Multiple header rows (repeated headers between employee blocks)
 *  - Empty rows
 *  - Exact duplicate rows
 *  - Conflict detection (same employee+date, different data)
 */
export function normalizeRows(rawMatrix: unknown[][]): NormalizerResult {
  const avisos: string[] = []
  let linhasVazias = 0
  let cabecalhosRepetidos = 0

  // ── 0. Detect per-employee block format ─────────────────────────────────────
  // Needs both an employee identity row (labels *with* values) and a column
  // header row. A plain table has the latter only, so it falls through below.
  const hasIdentityRow = rawMatrix.some(row => extractBlockIdentity(row) !== null)
  const hasColumnRow = rawMatrix.some(row => extractColumnMap(row) !== null)
  if (hasIdentityRow && hasColumnRow) {
    return parseBlockFormat(rawMatrix, avisos)
  }

  // ── 1. Find first valid header row ────────────────────────────────────────
  let headerRow: string[] = []
  let headerIdx = -1
  for (let i = 0; i < Math.min(20, rawMatrix.length); i++) {
    const row = rawMatrix[i]
    if (!Array.isArray(row)) continue
    const cells = row.map(c => String(c ?? '').trim())
    const mapped = mapHeaders(cells)
    if (
      (mapped.has('nome') || mapped.has('numero')) &&
      mapped.has('data')
    ) {
      headerRow = cells
      headerIdx = i
      break
    }
  }

  if (headerIdx === -1) {
    avisos.push('Não foi possível identificar linha de cabeçalho. O ficheiro precisa de ter colunas "Nome" (ou "Número") e "Data".')
    const firstRaw = rawMatrix[0]
    const rawH = Array.isArray(firstRaw) ? firstRaw.map(c => String(c ?? '').trim()).filter(Boolean) : []
    return {
      rows: [], duplicadosRemovidos: 0, conflitos: [],
      cabecalhosRepetidos: 0, linhasVazias: 0, avisos,
      rawHeaders: rawH, mappedColumns: [], unmappedColumns: rawH,
      rawPreview: rawMatrix.slice(0, 5),
    }
  }

  const headerMap = mapHeaders(headerRow)
  const { mapped: mappedColumns, unmapped: unmappedColumns } = diagnoseHeaders(headerRow)
  const allRows = rawMatrix.slice(headerIdx + 1)

  // ── 2. Process data rows ──────────────────────────────────────────────────
  const normalizedRows: NormalizedRow[] = []

  let currentNumero = ''
  let currentNome = ''
  let currentDepto = ''

  for (const rawRow of allRows) {
    if (!Array.isArray(rawRow)) continue

    if (isEmptyRow(rawRow)) {
      linhasVazias++
      continue
    }

    if (isHeaderRow(rawRow, headerRow)) {
      cabecalhosRepetidos++
      continue
    }

    const get = (f: FieldKey) => extractField(rawRow, headerMap, f)

    const rawNumero = get('numero')
    const rawNome = get('nome')
    const rawData = get('data')
    const rawDepto = get('departamento')

    // Block format: if a row has nome but no date, it's a worker header block
    if (rawNome && !rawData) {
      currentNumero = rawNumero
      currentNome = rawNome
      currentDepto = rawDepto
      continue
    }

    const data = normalizeDate(rawData)
    if (!data) {
      linhasVazias++
      continue
    }

    const numero = rawNumero || currentNumero
    const nome = rawNome || currentNome
    const departamento = rawDepto || currentDepto

    if (!nome && !numero) {
      linhasVazias++
      continue
    }

    const row: NormalizedRow = {
      numero,
      nome,
      departamento,
      data,
      diaSemana: get('diaSemana') || diaSemanaFromDate(data),
      tipoOriginal: get('tipoDia') || '',
      E1: normaliseTimeStr(get('E1')),
      S1: normaliseTimeStr(get('S1')),
      E2: normaliseTimeStr(get('E2')),
      S2: normaliseTimeStr(get('S2')),
      E3: normaliseTimeStr(get('E3')),
      S3: normaliseTimeStr(get('S3')),
      E4: normaliseTimeStr(get('E4')),
      S4: normaliseTimeStr(get('S4')),
      ausenciaImportada: parseDurationToMinutes(get('ausencia')),
      faltaImportada: parseDurationToMinutes(get('falta')),
      efetivoImportado: parseDurationToMinutes(get('efetivo')),
      extraImportado: parseDurationToMinutes(get('extra')),
      justificacaoOriginal: get('justificacao'),
      rawData: JSON.stringify(rawRow),
    }

    normalizedRows.push(row)
  }

  // ── 3. Deduplicate and detect conflicts ───────────────────────────────────
  const { rows: deduped, duplicadosRemovidos, conflitos } = deduplicateAndDetectConflicts(normalizedRows, avisos)

  return {
    rows: deduped,
    duplicadosRemovidos,
    conflitos,
    cabecalhosRepetidos,
    linhasVazias,
    avisos,
    rawHeaders: headerRow,
    mappedColumns,
    unmappedColumns,
    rawPreview: allRows.slice(0, 5),
  }
}
