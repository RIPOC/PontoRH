import * as XLSX from 'xlsx'
import { normalizeRows, type NormalizerResult } from './normalizer'

export type SupportedFormat = 'csv' | 'xls' | 'xlsx'

export interface ParseResult extends NormalizerResult {
  format: SupportedFormat
  sheetNames: string[]
  selectedSheet: string
  totalRawRows: number
}

function detectFormat(file: File): SupportedFormat {
  const name = file.name.toLowerCase()
  if (name.endsWith('.csv')) return 'csv'
  if (name.endsWith('.xls')) return 'xls'
  return 'xlsx'
}

async function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = e => resolve(e.target!.result as ArrayBuffer)
    reader.onerror = () => reject(new Error('Erro ao ler ficheiro'))
    reader.readAsArrayBuffer(file)
  })
}

export async function parseFile(
  file: File,
  sheetIndex: number = 0,
): Promise<ParseResult> {
  const format = detectFormat(file)
  const buffer = await readFileAsArrayBuffer(file)

  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: false,   // keep as raw values; we normalise dates ourselves
    raw: true,
    dense: false,
  })

  const sheetNames = workbook.SheetNames
  const selectedSheet = sheetNames[sheetIndex] ?? sheetNames[0]
  const ws = workbook.Sheets[selectedSheet]

  // Convert to array of arrays (raw)
  const rawMatrix: unknown[][] = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    defval: '',
    raw: true,
    blankrows: false,
  })

  const totalRawRows = rawMatrix.length

  const normalised = normalizeRows(rawMatrix)

  return {
    ...normalised,
    format,
    sheetNames,
    selectedSheet,
    totalRawRows,
  }
}

/** Re-parse a file using a specific sheet */
export async function parseFileSheet(
  file: File,
  sheetName: string,
): Promise<ParseResult> {
  const format = detectFormat(file)
  const buffer = await readFileAsArrayBuffer(file)

  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: false,
    raw: true,
  })

  const ws = workbook.Sheets[sheetName]
  if (!ws) throw new Error(`Folha "${sheetName}" não encontrada`)

  const rawMatrix: unknown[][] = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    defval: '',
    raw: true,
    blankrows: false,
  })

  const normalised = normalizeRows(rawMatrix)

  return {
    ...normalised,
    format,
    sheetNames: workbook.SheetNames,
    selectedSheet: sheetName,
    totalRawRows: rawMatrix.length,
  }
}
