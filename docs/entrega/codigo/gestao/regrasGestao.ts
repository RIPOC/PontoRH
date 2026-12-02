// Regras de GESTÃO do PontoRH, extraídas dos ecrãs (Picagens, Resumo Mensal, Banco de Horas)
// para funções puras, sem React nem base de dados. Cada função diz de onde vem a regra.
//
// Convenções: durações em minutos inteiros; datas "YYYY-MM-DD"; `feriados` = lista/Set
// de datas ISO (Configurações → Feriados).
import { ClassificacaoFalta } from '../types/enums'
import { extraEfetivo, calcularDia, scheduleFromEmployee } from '../calc/timeCalc'
import { resumoPeriodo } from '../calc/bancoHoras'
import { diaSemanaFromDate } from '../utils/timeUtils'
import type { ResumoPeriodoBanco } from '../calc/bancoHoras'
import type { TimeRecord, Employee, BancoMovimento } from '../types/entities'

type Feriados = Set<string> | string[]
const comoSet = (f: Feriados): Set<string> => (f instanceof Set ? f : new Set(f))

// ── Dia útil / não útil ─────────────────────────────────────────────────────────
// Não útil: sábado, domingo, tipo original "folga"/"feriado", ou data nos feriados.
// (Origem: TimeRecordsPage.isNonWorkDay e ResumoMensalPage.isNonWork.)
export function ehDiaNaoUtil(r: Pick<TimeRecord, 'diaSemana' | 'tipoOriginal' | 'data'>, feriados: Feriados): boolean {
  const d = r.diaSemana?.toLowerCase()
  const t = r.tipoOriginal?.toLowerCase()
  return d === 'sábado' || d === 'sabado' || d === 'domingo'
    || t === 'folga' || t === 'feriado'
    || comoSet(feriados).has(r.data)
}

/** Dia de férias: classificação manual "férias", ou (sem classificação) tipo RH/original "férias". */
export function ehFerias(r: Pick<TimeRecord, 'classificacaoFalta' | 'tipoRH' | 'tipoOriginal'>): boolean {
  if (r.classificacaoFalta != null) return r.classificacaoFalta === ClassificacaoFalta.Ferias
  return r.tipoRH?.toLowerCase() === 'férias' || r.tipoOriginal?.toLowerCase() === 'férias'
}

// ── Classificação efetiva da falta ───────────────────────────────────────────────
// Ordem: manual > férias (por tipo) > dia não útil (não aplicável) > trabalhador comercial
// > falta calculada > 0 (injustificada) > não aplicável.
export function classificacaoEfetiva(
  r: Pick<TimeRecord, 'classificacaoFalta' | 'tipoRH' | 'tipoOriginal' | 'diaSemana' | 'data' | 'faltaCalculada'>,
  emp: Pick<Employee, 'comercial'> | null | undefined,
  feriados: Feriados,
): ClassificacaoFalta {
  if (r.classificacaoFalta != null) return r.classificacaoFalta
  if (ehFerias(r)) return ClassificacaoFalta.Ferias
  if (ehDiaNaoUtil(r, feriados)) return ClassificacaoFalta.NaoAplicavel
  if (emp?.comercial) return ClassificacaoFalta.Comercial
  if (r.faltaCalculada > 0) return ClassificacaoFalta.Injustificada
  return ClassificacaoFalta.NaoAplicavel
}

/** Classificações cuja falta é sempre 0 (a célula de falta não é editável). */
export function classificacaoSemFalta(c: ClassificacaoFalta): boolean {
  return c === ClassificacaoFalta.NaoAplicavel
    || c === ClassificacaoFalta.Ferias
    || c === ClassificacaoFalta.Comercial
    || c === ClassificacaoFalta.DHExtra
    || c === ClassificacaoFalta.Compensacao
}

/** Falta mostrada na coluna "Falta": 0 em dia não útil ou classificação sem falta; senão manual ?? calculada. */
export function faltaMostrada(
  r: Pick<TimeRecord, 'classificacaoFalta' | 'tipoRH' | 'tipoOriginal' | 'diaSemana' | 'data' | 'faltaCalculada' | 'faltaManualMin'>,
  emp: Pick<Employee, 'comercial'> | null | undefined,
  feriados: Feriados,
): number {
  if (ehDiaNaoUtil(r, feriados)) return 0
  if (classificacaoSemFalta(classificacaoEfetiva(r, emp, feriados))) return 0
  return r.faltaManualMin ?? r.faltaCalculada
}

/** Minutos de um dia para os cartões de resumo por classificação (painel das Picagens). */
export function minutosParaPainel(
  r: TimeRecord, emp: Pick<Employee, 'comercial'> | null | undefined, feriados: Feriados,
): number {
  if (ehDiaNaoUtil(r, feriados)) return 0
  const c = classificacaoEfetiva(r, emp, feriados)
  if (c === ClassificacaoFalta.NaoAplicavel) return 0
  if (c === ClassificacaoFalta.Comercial) return 0
  if (c === ClassificacaoFalta.Ferias) return r.feriasMeioDia ? Math.round(r.horasNormaisDia / 2) : r.horasNormaisDia
  if (c === ClassificacaoFalta.Compensacao) return Math.max(0, r.horasNormaisDia - r.efetivoCalculado)
  return r.faltaManualMin ?? r.faltaCalculada
}

// ── Totais da lista de Picagens (rodapé) ────────────────────────────────────────
// A falta de um dia classificado "D.H. Extra" (em dia útil) NÃO entra na falta total e é
// descontada do "extra +1h" total (pode ficar negativo). O extra da 1ª hora não é tocado.
export interface TotaisPicagens { falta: number; extra1: number; extra2: number; dhExtraFalta: number }

export function totaisPicagens(
  registos: TimeRecord[],
  empPorId: Map<number, Pick<Employee, 'comercial'>>,
  feriados: Feriados,
): TotaisPicagens {
  let falta = 0, dhExtraFalta = 0, extra1 = 0, extra2 = 0
  for (const r of registos) {
    const emp = empPorId.get(r.employeeId)
    const eDHExtra = !ehDiaNaoUtil(r, feriados) && r.classificacaoFalta === ClassificacaoFalta.DHExtra
    const e = extraEfetivo(r)
    falta += faltaMostrada(r, emp, feriados)
    dhExtraFalta += eDHExtra ? (r.faltaManualMin ?? r.faltaCalculada) : 0
    extra1 += e.extra1
    extra2 += e.extra2
  }
  return { falta, extra1, extra2: extra2 - dhExtraFalta, dhExtraFalta }
}

// ── Banco de horas: guardar extra de um dia ("→ Banco") ──────────────────────────
// Deposita `deposito` minutos (limitado ao extra do dia). Tira primeiro do extra além da
// 1ª hora (extra2) e só depois do extra1. Devolve os novos valores manuais de extra1/extra2
// (a gravar em extra1ManualMin/extra2ManualMin) e o depósito efetivo. Repor = apagar o
// depósito e limpar os dois valores manuais (undefined).
export function dividirDepositoExtra(extra1: number, extra2: number, deposito: number) {
  const total = extra1 + extra2
  const dep = Math.max(0, Math.min(deposito, total))
  const extra2Novo = Math.max(0, extra2 - dep)
  const restante = dep - (extra2 - extra2Novo)
  const extra1Novo = Math.max(0, extra1 - restante)
  return { extra1Manual: extra1Novo, extra2Manual: extra2Novo, deposito: dep }
}

/** Minutos de folga que uma "Compensação" levanta do banco: horas normais − efetivo (nunca negativo). */
export function minutosFolgaCompensacao(r: Pick<TimeRecord, 'horasNormaisDia' | 'efetivoCalculado'>): number {
  return Math.max(0, r.horasNormaisDia - r.efetivoCalculado)
}

// ── Resumo mensal (a folha de processamento) ─────────────────────────────────────
export interface ContaDias {
  min: number
  dias: number        // dias contados (meio dia de férias conta 0.5)
  datas: Array<{ data: string; min: number; diaCompleto: boolean }>
}
export interface ResumoTrabalhador {
  emp: Employee
  ferias: ContaDias
  justPaga: ContaDias
  justNaoPaga: ContaDias
  injustificada: ContaDias
  formacao: ContaDias
  extra1: number
  extra2: number
  banco: ResumoPeriodoBanco
}

const contaVazia = (): ContaDias => ({ min: 0, dias: 0, datas: [] })
const somar = (c: ContaDias, min: number, data: string, diaCompleto: boolean, peso = 1): ContaDias =>
  ({ min: c.min + min, dias: c.dias + peso, datas: [...c.datas, { data, min, diaCompleto }] })

export interface OpcoesResumo {
  inicio: string                 // início do período (inclusive)
  fim: string                    // fim do período (inclusive)
  batchId?: number | null        // se houver "lotes", restringe a um
  empresa?: string | 'all'       // filtro de empresa
  feriados: Feriados
}

/**
 * Resumo por trabalhador ATIVO no período. Regras (de ResumoMensalPage):
 *  - Férias contam sempre (até em feriado/folga/fim de semana): dia completo = horasNormaisDia,
 *    meio dia = metade e conta 0.5.
 *  - Faltas só em dias úteis, na classificação efetiva: justificada paga / não paga / injustificada
 *    / formação. Valor = faltaManualMin ?? faltaCalculada. "Dia completo" = falta ≥ horasNormaisDia.
 *    (Atraso, serviço externo, comercial, compensação e D.H. Extra não têm coluna.)
 *  - Extras só em dias úteis, via extraEfetivo (manual ?? calculado).
 *  - Banco: saldo inicial + entradas − saídas = saldo final no período.
 */
export function resumoMensal(
  registos: TimeRecord[],
  trabalhadores: Employee[],
  movimentos: BancoMovimento[],
  o: OpcoesResumo,
): ResumoTrabalhador[] {
  const feriados = comoSet(o.feriados)
  const porId = new Map(trabalhadores.filter(e => e.id != null).map(e => [e.id as number, e]))
  const porTrabalhador = new Map<number, TimeRecord[]>()

  for (const r of registos) {
    if (o.batchId != null && r.batchId !== o.batchId) continue
    if (r.data < o.inicio || r.data > o.fim) continue
    const emp = porId.get(r.employeeId)
    if (!emp || !emp.ativo) continue
    if (o.empresa && o.empresa !== 'all' && emp.empresa !== o.empresa) continue
    if (!porTrabalhador.has(r.employeeId)) porTrabalhador.set(r.employeeId, [])
    porTrabalhador.get(r.employeeId)!.push(r)
  }

  const saida: ResumoTrabalhador[] = []
  for (const [empId, lista] of porTrabalhador) {
    const emp = porId.get(empId)!
    const s: ResumoTrabalhador = {
      emp, ferias: contaVazia(), justPaga: contaVazia(), justNaoPaga: contaVazia(),
      injustificada: contaVazia(), formacao: contaVazia(), extra1: 0, extra2: 0,
      banco: resumoPeriodo(movimentos.filter(m => m.employeeId === empId), o.inicio, o.fim),
    }
    for (const r of lista) {
      const naoUtil = ehDiaNaoUtil(r, feriados)
      const c = classificacaoEfetiva(r, emp, feriados)
      if (c === ClassificacaoFalta.Ferias) {
        const min = r.feriasMeioDia ? Math.round(r.horasNormaisDia / 2) : r.horasNormaisDia
        s.ferias = somar(s.ferias, min, r.data, !r.feriasMeioDia, r.feriasMeioDia ? 0.5 : 1)
      } else if (!naoUtil && c !== ClassificacaoFalta.NaoAplicavel) {
        const falta = r.faltaManualMin ?? r.faltaCalculada
        const completo = falta >= r.horasNormaisDia
        if (c === ClassificacaoFalta.JustificadaPaga) s.justPaga = somar(s.justPaga, falta, r.data, completo)
        else if (c === ClassificacaoFalta.JustificadaNaoPaga) s.justNaoPaga = somar(s.justNaoPaga, falta, r.data, completo)
        else if (c === ClassificacaoFalta.Injustificada) s.injustificada = somar(s.injustificada, falta, r.data, completo)
        else if (c === ClassificacaoFalta.Formacao) s.formacao = somar(s.formacao, falta, r.data, completo)
      }
      if (!naoUtil) {
        const e = extraEfetivo(r)
        s.extra1 += e.extra1
        s.extra2 += e.extra2
      }
    }
    saida.push(s)
  }
  return saida.sort((a, b) => a.emp.nome.localeCompare(b.emp.nome, 'pt'))
}

// ── Abrir dias (dias em branco para um trabalhador) ──────────────────────────────
const UM_DIA_MS = 24 * 60 * 60 * 1000

/** Todas as datas ISO de `inicio` a `fim`, inclusive (em UTC, sem depender do horário de verão). */
export function listarDias(inicio: string, fim: string): string[] {
  const dias: string[] = []
  const [y1, m1, d1] = inicio.split('-').map(Number)
  const [y2, m2, d2] = fim.split('-').map(Number)
  const fimMs = Date.UTC(y2, m2 - 1, d2)
  for (let t = Date.UTC(y1, m1 - 1, d1); t <= fimMs; t += UM_DIA_MS) dias.push(new Date(t).toISOString().slice(0, 10))
  return dias
}

/** Que dias abrir: salta os que o trabalhador já tem e, opcionalmente, sábados/domingos. */
export function planearAbertura(
  datasExistentes: Set<string>, inicio: string, fim: string, ignorarSabados: boolean, ignorarDomingos: boolean,
) {
  const aAbrir: string[] = []
  let jaExistiam = 0, fimDeSemanaIgnorado = 0
  for (const data of listarDias(inicio, fim)) {
    if (datasExistentes.has(data)) { jaExistiam++; continue }
    const dow = new Date(data + 'T00:00:00').getDay() // 0 = domingo, 6 = sábado
    if ((ignorarSabados && dow === 6) || (ignorarDomingos && dow === 0)) { fimDeSemanaIgnorado++; continue }
    aAbrir.push(data)
  }
  return { aAbrir, jaExistiam, fimDeSemanaIgnorado }
}

/** Dia em branco (sem picagens) com o horário do trabalhador; fica "por rever" e marcado manual. */
export function criarDiaEmBranco(emp: Employee, data: string, batchId = 0): Omit<TimeRecord, 'id'> {
  const vazio = { E1: '', S1: '', E2: '', S2: '', E3: '', S3: '', E4: '', S4: '' }
  const schedule = scheduleFromEmployee(emp)
  const calc = calcularDia(vazio, schedule, 0)
  return {
    batchId, employeeId: emp.id as number, data, diaSemana: diaSemanaFromDate(data),
    tipoOriginal: '', tipoRH: null, ...vazio,
    ausenciaImportada: 0, faltaImportada: 0, efetivoImportado: 0, extraImportado: 0, justificacaoOriginal: '',
    ...calc,
    horasNormaisDia: schedule.horasNormaisDia, horarioEntradaPrevisto: schedule.horarioEntradaPrevisto,
    horarioSaidaPrevisto: schedule.horarioSaidaPrevisto, duracaoAlmocoPrevistaMin: schedule.duracaoAlmocoPrevistaMin,
    limiarExtraMin: schedule.limiarExtraMin,
    estado: 'por_rever', isEdited: true, hasConflict: false, requerJustificacao: calc.trabalhouMenosDe8h,
    validadoRH: false, observacoesRH: 'Dia aberto manualmente (sem picagens)', rawData: JSON.stringify({ manual: true }), manual: true,
  } as Omit<TimeRecord, 'id'>
}
