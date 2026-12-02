/**
 * Flexible header mapping — handles variations in column names
 * from different clock/attendance report exports.
 */

export type FieldKey =
  | 'numero' | 'nome' | 'departamento'
  | 'data' | 'diaSemana' | 'tipoDia'
  | 'E1' | 'S1' | 'E2' | 'S2' | 'E3' | 'S3' | 'E4' | 'S4'
  | 'ausencia' | 'falta' | 'efetivo' | 'extra' | 'justificacao'

const MAPPINGS: Record<FieldKey, string[]> = {
  numero: [
    'número', 'numero', 'num', 'nº', 'n.º', 'cod', 'código', 'code', 'id',
    'cód.', 'cod.', 'ref', 'ref.', 'matricula', 'matrícula', 'badge',
    'número de funcionário', 'numero de funcionario', 'n funcionário',
    'cartão', 'cartao', 'cód. funcionário', 'cod. funcionario',
  ],
  nome: [
    'nome', 'name', 'trabalhador', 'funcionário', 'funcionario', 'colaborador',
    'empregado', 'worker', 'staff', 'nome completo', 'designação', 'pessoa',
    'nome do funcionário', 'nome trabalhador',
  ],
  departamento: [
    'departamento', 'dept', 'depto', 'secção', 'seccao', 'section',
    'department', 'sector', 'setor', 'centro de custo', 'unidade', 'grupo',
  ],
  data: [
    'data', 'date', 'dia', 'data da picagem', 'data do registo', 'data registo',
    'data picagem', 'day date',
  ],
  diaSemana: [
    'dia semana', 'dia da semana', 'weekday', 'semana', 'day', 'day of week',
  ],
  tipoDia: [
    'tipo', 'tipo dia', 'tipo de dia', 'estado', 'classificação', 'classificacao',
    'ocorrência', 'ocorrencia', 'situação', 'situacao', 'type',
  ],
  E1: [
    'e1', 'entrada 1', 'entrada1', 'ent.1', 'ent1', 'in1', 'entrada', 'ent',
    'hora entrada', 'h entrada', 'h. entrada', '1 entrada', '1ª entrada',
    'time in', 'clock in', 'punch in', 'primeiro registo', '1 registo',
    'hora de entrada', 'ponto entrada', 'reg. entrada',
  ],
  S1: [
    's1', 'saída 1', 'saida 1', 'saida1', 'sai.1', 'sai1', 'out1', 'saída', 'saida',
    'hora saida', 'h saida', 'h. saida', '1 saida', '1ª saida',
    'time out', 'clock out', 'punch out', 'último registo', 'ultimo registo',
    'hora de saída', 'hora de saida', 'ponto saida', 'reg. saida',
  ],
  E2: [
    'e2', 'entrada 2', 'entrada2', 'ent.2', 'ent2', 'in2', '2 entrada', '2ª entrada',
  ],
  S2: [
    's2', 'saída 2', 'saida 2', 'saida2', 'sai.2', 'sai2', 'out2', '2 saida', '2ª saida',
  ],
  E3: [
    'e3', 'entrada 3', 'entrada3', 'ent.3', 'ent3', 'in3', '3 entrada', '3ª entrada',
  ],
  S3: [
    's3', 'saída 3', 'saida 3', 'saida3', 'sai.3', 'sai3', 'out3', '3 saida', '3ª saida',
  ],
  E4: [
    'e4', 'entrada 4', 'entrada4', 'ent.4', 'ent4', 'in4', '4 entrada', '4ª entrada',
  ],
  S4: [
    's4', 'saída 4', 'saida 4', 'saida4', 'sai.4', 'sai4', 'out4', '4 saida', '4ª saida',
  ],
  ausencia: [
    'ausência', 'ausencia', 'absence', 'aus', 'ausente', 'horas ausência',
  ],
  falta: [
    'falta', 'faltas', 'absence time', 'falta total', 'horas em falta',
    'h. falta', 'tempo em falta',
  ],
  efetivo: [
    'efetivo', 'efectivo', 'trabalho', 'horas trab.', 'horas trabalhadas',
    'total trabalho', 'work', 'worked', 'h. trabalho', 'tempo efetivo',
    'horas efetivas', 'working hours', 'horas de trabalho', 'h efetivo',
    'total efetivo', 'trab.', 'horas reais',
  ],
  extra: [
    'extra', 'horas extra', 'overtime', 'extraordinário', 'extraordinario',
    'horas extraordinárias', 'horas extraordinarias', 'h. extra', 'he',
    'h extra', 'horas ext.',
  ],
  justificacao: [
    'justificação', 'justificacao', 'justification', 'motivo', 'obs',
    'nota', 'descritivo', 'observação', 'observacao', 'remark',
  ],
}

/** Build a reverse lookup: normalised header → FieldKey */
function buildLookup(): Map<string, FieldKey> {
  const map = new Map<string, FieldKey>()
  for (const [field, aliases] of Object.entries(MAPPINGS)) {
    for (const alias of aliases) {
      const key = normalise(alias)
      if (!map.has(key)) {   // first match wins — order of MAPPINGS matters
        map.set(key, field as FieldKey)
      }
    }
  }
  return map
}

export function normalise(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')  // strip accents
    .replace(/[^a-z0-9 ]/g, '')       // keep alphanum + space
    .trim()
    .replace(/\s+/g, ' ')
}

const LOOKUP = buildLookup()

/** Resolve a single raw header cell to its FieldKey, if recognised */
export function lookupHeader(value: unknown): FieldKey | undefined {
  if (value === null || value === undefined) return undefined
  return LOOKUP.get(normalise(String(value)))
}

/** Map an array of raw headers to FieldKey positions */
export function mapHeaders(rawHeaders: string[]): Map<FieldKey, number> {
  const result = new Map<FieldKey, number>()
  rawHeaders.forEach((h, idx) => {
    const key = LOOKUP.get(normalise(h))
    if (key && !result.has(key)) {
      result.set(key, idx)
    }
  })
  return result
}

/** Extract a value by FieldKey from a raw row using the header map */
export function extractField(
  row: unknown[],
  headerMap: Map<FieldKey, number>,
  field: FieldKey,
): string {
  const idx = headerMap.get(field)
  if (idx === undefined) return ''
  const val = row[idx]
  if (val === null || val === undefined) return ''
  return String(val).trim()
}

/** Diagnostic: which headers were recognised and which weren't */
export function diagnoseHeaders(rawHeaders: string[]): {
  mapped: { raw: string; field: FieldKey }[]
  unmapped: string[]
} {
  const mapped: { raw: string; field: FieldKey }[] = []
  const unmapped: string[] = []
  rawHeaders.forEach(h => {
    const key = LOOKUP.get(normalise(h))
    if (key) {
      mapped.push({ raw: h, field: key })
    } else if (h.trim()) {
      unmapped.push(h)
    }
  })
  return { mapped, unmapped }
}
