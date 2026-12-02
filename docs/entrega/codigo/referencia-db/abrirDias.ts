// Abrir dias à mão: cria linhas de picagem em branco para um trabalhador num lote.
//
// Serve para quando o relógio de ponto não registou nada (avaria, por exemplo) e
// o trabalhador ficou sem nenhuma linha no ficheiro importado — sem linhas não há
// onde classificar férias, faltas, nem escrever horas. Os dias criados ficam como
// qualquer outro (classificáveis, com picagens editáveis, entram nos totais) e são
// assinalados como "manual".
import { db } from './database'
import { calcularDia, scheduleFromEmployee } from '../calc/timeCalc'
import { diaSemanaFromDate } from '../utils/timeUtils'
import { EstadoRegisto } from '../types/enums'
import type { Employee, ImportBatch, TimeRecord } from '../types/entities'

const SLOTS_VAZIOS = { E1: '', S1: '', E2: '', S2: '', E3: '', S3: '', E4: '', S4: '' }
const UM_DIA_MS = 24 * 60 * 60 * 1000

export interface PlanoAbertura {
  aAbrir: string[]            // datas ISO que vão ser criadas
  jaExistiam: number          // dias do intervalo em que o trabalhador já tinha registo
  fimDeSemanaIgnorado: number // sábados/domingos deixados de fora a pedido
}

/** Todas as datas ISO de `inicio` a `fim`, inclusive. Em UTC para não depender de horário de verão. */
export function listarDias(inicio: string, fim: string): string[] {
  const dias: string[] = []
  const [y1, m1, d1] = inicio.split('-').map(Number)
  const [y2, m2, d2] = fim.split('-').map(Number)
  const fimMs = Date.UTC(y2, m2 - 1, d2)
  for (let t = Date.UTC(y1, m1 - 1, d1); t <= fimMs; t += UM_DIA_MS) {
    dias.push(new Date(t).toISOString().slice(0, 10))
  }
  return dias
}

/**
 * Decide que dias se abrem. Usada tanto na pré-visualização do diálogo como na
 * gravação, para que o número mostrado seja sempre o que realmente se cria.
 * `datasExistentes`: datas em que o trabalhador já tem registo, em qualquer lote —
 * não se duplica um dia que já existe.
 */
export function planearAbertura(
  datasExistentes: Set<string>,
  inicio: string,
  fim: string,
  ignorarSabados: boolean,
  ignorarDomingos: boolean,
): PlanoAbertura {
  const aAbrir: string[] = []
  let jaExistiam = 0
  let fimDeSemanaIgnorado = 0
  for (const data of listarDias(inicio, fim)) {
    if (datasExistentes.has(data)) { jaExistiam++; continue }
    const diaDaSemana = new Date(data + 'T00:00:00').getDay() // 0 = domingo, 6 = sábado
    if ((ignorarSabados && diaDaSemana === 6) || (ignorarDomingos && diaDaSemana === 0)) {
      fimDeSemanaIgnorado++
      continue
    }
    aAbrir.push(data)
  }
  return { aAbrir, jaExistiam, fimDeSemanaIgnorado }
}

export interface AbrirDiasParams {
  employee: Employee
  batch: ImportBatch
  inicio: string
  fim: string
  ignorarSabados: boolean
  ignorarDomingos: boolean
}

export interface ResultadoAbertura extends PlanoAbertura {
  criados: number
}

export async function abrirDias(p: AbrirDiasParams): Promise<ResultadoAbertura> {
  const { employee, batch } = p
  if (employee.id == null || batch.id == null) throw new Error('Trabalhador ou lote inválido.')
  if (!p.inicio || !p.fim) throw new Error('Indique as datas inicial e final.')
  if (p.inicio > p.fim) throw new Error('A data inicial é posterior à data final.')
  if ((batch.periodoInicio && p.inicio < batch.periodoInicio) || (batch.periodoFim && p.fim > batch.periodoFim)) {
    throw new Error('As datas têm de estar dentro do período do lote.')
  }

  const doTrabalhador = await db.timeRecords.where('employeeId').equals(employee.id).toArray()
  const plano = planearAbertura(
    new Set(doTrabalhador.map(r => r.data)),
    p.inicio, p.fim, p.ignorarSabados, p.ignorarDomingos,
  )
  if (plano.aAbrir.length === 0) return { ...plano, criados: 0 }

  // Mesmo cálculo que numa importação, com o horário da ficha do trabalhador e sem
  // picagens: um dia útil fica com a falta do dia inteiro até ser classificado ou
  // preenchido; fins de semana, folgas e feriados contam como dia sem trabalho.
  const schedule = scheduleFromEmployee(employee)
  const calc = calcularDia(SLOTS_VAZIOS, schedule, 0)

  const registos: Omit<TimeRecord, 'id'>[] = plano.aAbrir.map(data => ({
    batchId: batch.id!,
    employeeId: employee.id!,
    data,
    diaSemana: diaSemanaFromDate(data),
    tipoOriginal: '',
    tipoRH: null,
    ...SLOTS_VAZIOS,
    ausenciaImportada: 0,
    faltaImportada: 0,
    efetivoImportado: 0,
    extraImportado: 0,
    justificacaoOriginal: '',
    ...calc,
    horasNormaisDia: schedule.horasNormaisDia,
    horarioEntradaPrevisto: schedule.horarioEntradaPrevisto,
    horarioSaidaPrevisto: schedule.horarioSaidaPrevisto,
    duracaoAlmocoPrevistaMin: schedule.duracaoAlmocoPrevistaMin,
    limiarExtraMin: schedule.limiarExtraMin,
    estado: EstadoRegisto.PorRever,
    isEdited: true,
    hasConflict: false,
    requerJustificacao: calc.trabalhouMenosDe8h,
    validadoRH: false,
    observacoesRH: 'Dia aberto manualmente (sem picagens importadas)',
    rawData: JSON.stringify({ manual: true }),
    manual: true,
  }))

  // Uma só gravação para todos os dias (ver bulkAdd), não uma por registo.
  await db.timeRecords.bulkAdd(registos as TimeRecord[])

  // Mantém as contagens do lote coerentes com o que lá está agora.
  const jaTinhaRegistosNoLote = doTrabalhador.some(r => r.batchId === batch.id)
  const loteAtual = await db.batches.get(batch.id)
  if (loteAtual) {
    await db.batches.update(batch.id, {
      totalRegistos: loteAtual.totalRegistos + registos.length,
      totalTrabalhadores: loteAtual.totalTrabalhadores + (jaTinhaRegistosNoLote ? 0 : 1),
    })
  }

  return { ...plano, criados: registos.length }
}
