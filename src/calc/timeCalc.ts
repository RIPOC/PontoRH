import { parseHHMM, diffMinutes } from '../utils/timeUtils'
import type { TimeRecord, Employee } from '../types/entities'

export interface PicagemSlots {
  E1: string; S1: string
  E2: string; S2: string
  E3: string; S3: string
  E4: string; S4: string
}

export interface CalcSchedule {
  horasNormaisDia: number          // minutos
  horarioEntradaPrevisto: string   // "HH:MM"
  horarioSaidaPrevisto: string     // "HH:MM"
  duracaoAlmocoPrevistaMin: number // minutos
  horarioInicioAlmocoPrevisto?: string
  horarioFimAlmocoPrevisto?: string
  toleranciaEntradaMin: number
  toleranciaRegressoAlmocoMin: number
  pausaManhaPermitidaMin: number
  limiarExtraMin: number           // minutos após 8h normais antes de contar extra
}

interface CalcResult {
  efetivoCalculado: number
  faltaCalculada: number
  extraCalculado: number
  extraPrimeiraHora: number
  extraRestantesHoras: number
  atrasoManha: number
  atrasoAlmoco: number
  atrasoTotal: number
  pausaManhaReal: number
  excessoPausaManha: number
  almocoReal: number
  picagemIncompleta: boolean
  trabalhouMenosDe8h: boolean
  alertaAtraso: boolean
  alertaPausa: boolean
  alertaMenosHoras: boolean
  divergenciaEfetivo: boolean
}

/**
 * Calculate all time metrics for a single day.
 * Everything in minutes (integers).
 * Overtime only counts after limiarExtraMin beyond horasNormaisDia.
 */
export function calcularDia(
  slots: PicagemSlots,
  schedule: CalcSchedule,
  efetivoImportado: number,
): CalcResult {
  const { E1, S1, E2, S2, E3, S3, E4, S4 } = slots
  const {
    horasNormaisDia,
    horarioEntradaPrevisto,
    duracaoAlmocoPrevistaMin,
    horarioInicioAlmocoPrevisto,
    horarioFimAlmocoPrevisto,
    toleranciaEntradaMin,
    toleranciaRegressoAlmocoMin,
    pausaManhaPermitidaMin,
    limiarExtraMin,
  } = schedule

  // ── 0. Detectar picagem incompleta ────────────────────────────────────────

  // Número ímpar de picagens = falta uma entrada ou saída nesse dia. A última
  // picagem fica sem par e o período de trabalho a seguir a ela nunca é
  // contado — nem no efetivo, nem no almoço. Só assinala o dia; não se tenta
  // adivinhar qual picagem falta.
  const totalPicagens = [E1, S1, E2, S2, E3, S3, E4, S4].filter(Boolean).length
  const picagemIncompleta = totalPicagens % 2 === 1

  // ── 1. Calcular efetivo a partir das picagens ─────────────────────────────

  // Pares de picagens válidos
  const pairs: Array<[string, string]> = []
  const pairDefs: Array<[string, string]> = [
    [E1, S1], [E2, S2], [E3, S3], [E4, S4],
  ]
  for (const [e, s] of pairDefs) {
    if (e && s) {
      const diff = diffMinutes(e, s)
      if (diff > 0) pairs.push([e, s])
    }
  }

  // Efetivo bruto: soma de todos os períodos trabalhados (picagem a picagem).
  // A pausa da manhã ainda não entra aqui — só depois de se saber quanto foi,
  // mais abaixo, para lhe somar a parte a que o trabalhador tem direito.
  const efetivoBruto = pairs.reduce((acc, [e, s]) => acc + diffMinutes(e, s), 0)

  // ── 2. Pausa manhã ────────────────────────────────────────────────────────

  // Intervalos entre períodos de trabalho consecutivos (paragens do dia)
  const intervalos = pairs
    .slice(0, -1)
    .map(([, saida], i) => ({
      regresso: pairs[i + 1][0],
      minutos: diffMinutes(saida, pairs[i + 1][0]),
    }))
    .filter(g => g.minutos > 0)

  // A pausa da manhã é o tempo parado antes do almoço. Distinguir pausa de almoço
  // pelo relógio, e não pela duração: com 4 picagens (entrada, almoço, regresso,
  // saída) o único intervalo do dia É o almoço, mesmo quando dura menos de uma
  // hora — contá-lo como pausa da manhã inflacionava o excesso de pausa.
  const inicioAlmocoMin = horarioInicioAlmocoPrevisto ? parseHHMM(horarioInicioAlmocoPrevisto) : null

  let pausaManhaReal = 0
  if (inicioAlmocoMin !== null) {
    pausaManhaReal = intervalos
      .filter(g => parseHHMM(g.regresso) <= inicioAlmocoMin)
      .reduce((acc, g) => acc + g.minutos, 0)
  } else if (intervalos.length > 1) {
    // Sem hora de almoço definida, assume-se que o almoço é o intervalo mais longo
    const iAlmoco = intervalos.reduce(
      (melhor, g, i) => (g.minutos > intervalos[melhor].minutos ? i : melhor), 0,
    )
    pausaManhaReal = intervalos.slice(0, iAlmoco).reduce((acc, g) => acc + g.minutos, 0)
  }

  const excessoPausaManha = Math.max(0, pausaManhaReal - pausaManhaPermitidaMin)
  // Parte da pausa a que o trabalhador tem direito: conta como se estivesse a
  // trabalhar, por isso soma-se ao efetivo (e não só se desconta da falta).
  const pausaManhaCreditada = Math.min(pausaManhaReal, pausaManhaPermitidaMin)

  // Efetivo final: trabalho registado + pausa da manhã a que tem direito.
  // O almoço nunca entra aqui, para nenhum dos lados — não é somado por já não
  // fazer parte de nenhum par de picagens (a diferença entre pairs e intervalos).
  const efetivoCalculado = efetivoBruto + pausaManhaCreditada

  // Almoço real: o resto do tempo parado, depois de tirar a pausa da manhã.
  // Só para o utilizador comparar com o previsto — nunca desconta do efetivo,
  // que já exclui todo o tempo parado por não somar os intervalos entre picagens.
  const totalParado = intervalos.reduce((acc, g) => acc + g.minutos, 0)
  const almocoReal = Math.max(0, totalParado - pausaManhaReal)

  // ── 3. Atraso manhã ──────────────────────────────────────────────────────

  let atrasoManha = 0
  if (E1 && horarioEntradaPrevisto) {
    const entradaMin = parseHHMM(E1)
    const entradaPrevMin = parseHHMM(horarioEntradaPrevisto)
    const desvio = entradaMin - (entradaPrevMin + toleranciaEntradaMin)
    atrasoManha = Math.max(0, desvio)
  }

  // ── 4. Atraso regresso almoço ─────────────────────────────────────────────

  let atrasoAlmoco = 0
  if (horarioInicioAlmocoPrevisto && horarioFimAlmocoPrevisto) {
    // Detectar saída e regresso de almoço pelas picagens
    const inicioAlmocoPrev = parseHHMM(horarioInicioAlmocoPrevisto)
    const fimAlmocoPrev = parseHHMM(horarioFimAlmocoPrevisto)

    // Procurar S que caia perto da hora de almoço prevista
    const saidaAlmoco = [S1, S2, S3].find(s => {
      if (!s) return false
      const min = parseHHMM(s)
      return Math.abs(min - inicioAlmocoPrev) <= 60
    })
    const regressoAlmoco = [E2, E3, E4].find(e => {
      if (!e) return false
      const min = parseHHMM(e)
      return Math.abs(min - fimAlmocoPrev) <= 60
    })

    if (saidaAlmoco && regressoAlmoco) {
      const duracaoAlmocoReal = diffMinutes(saidaAlmoco, regressoAlmoco)
      const excesso = duracaoAlmocoReal - (duracaoAlmocoPrevistaMin + toleranciaRegressoAlmocoMin)
      atrasoAlmoco = Math.max(0, excesso)
    }
  } else if (duracaoAlmocoPrevistaMin > 0 && pairs.length >= 2) {
    // Heurística: se há pelo menos 2 períodos, o intervalo maior é o almoço
    const intervalos: number[] = []
    for (let i = 0; i < pairs.length - 1; i++) {
      const inter = diffMinutes(pairs[i][1], pairs[i + 1][0])
      if (inter > 0) intervalos.push(inter)
    }
    if (intervalos.length > 0) {
      const almoco = Math.max(...intervalos)
      const excesso = almoco - (duracaoAlmocoPrevistaMin + toleranciaRegressoAlmocoMin)
      atrasoAlmoco = Math.max(0, excesso)
    }
  }

  const atrasoTotal = atrasoManha + atrasoAlmoco

  // ── 5. Extra e falta ─────────────────────────────────────────────────────

  // Extra: tempo além do normal — só conta se ultrapassar o limiar
  const excedenteTotal = efetivoCalculado - horasNormaisDia
  let extraCalculado = 0
  if (excedenteTotal >= limiarExtraMin) {
    extraCalculado = excedenteTotal
  }

  // 1ª hora extra = primeiros 60 min de extra; restantes = acima de 60 min
  const extraPrimeiraHora = Math.min(extraCalculado, 60)
  const extraRestantesHoras = Math.max(0, extraCalculado - 60)

  // Falta: tempo em falta para as horas normais (sem contar extra).
  // O efetivo já inclui a pausa creditada, por isso a subtração é direta.
  const faltaCalculada = Math.max(0, horasNormaisDia - efetivoCalculado)

  // ── 6. Flags ──────────────────────────────────────────────────────────────

  const trabalhouMenosDe8h = efetivoCalculado < horasNormaisDia && efetivoCalculado > 0
  const alertaAtraso = atrasoManha > 0 || atrasoAlmoco > 0
  const alertaPausa = excessoPausaManha > 0
  const alertaMenosHoras = trabalhouMenosDe8h

  // Divergência entre efetivo importado e calculado (tolerância 5 min)
  const divergenciaEfetivo =
    efetivoImportado > 0 && Math.abs(efetivoImportado - efetivoCalculado) > 5

  return {
    efetivoCalculado,
    faltaCalculada,
    extraCalculado,
    extraPrimeiraHora,
    extraRestantesHoras,
    atrasoManha,
    atrasoAlmoco,
    atrasoTotal,
    pausaManhaReal,
    excessoPausaManha,
    almocoReal,
    picagemIncompleta,
    trabalhouMenosDe8h,
    alertaAtraso,
    alertaPausa,
    alertaMenosHoras,
    divergenciaEfetivo,
  }
}

/**
 * Monta o horário (CalcSchedule) a partir da ficha do trabalhador. Usado onde
 * for preciso recalcular um dia com o mesmo horário usado na importação — por
 * ex. ao editar manualmente as horas de picagem na página de Picagens.
 */
export function scheduleFromEmployee(e: Employee): CalcSchedule {
  return {
    horasNormaisDia: e.horasNormaisDia,
    horarioEntradaPrevisto: e.horarioEntradaPrevisto,
    horarioSaidaPrevisto: e.horarioSaidaPrevisto,
    duracaoAlmocoPrevistaMin: e.duracaoAlmocoPrevistaMin,
    horarioInicioAlmocoPrevisto: e.horarioInicioAlmocoPrevisto,
    horarioFimAlmocoPrevisto: e.horarioFimAlmocoPrevisto,
    toleranciaEntradaMin: e.toleranciaEntradaMin,
    toleranciaRegressoAlmocoMin: e.toleranciaRegressoAlmocoMin,
    pausaManhaPermitidaMin: e.pausaManhaPermitidaMin,
    limiarExtraMin: e.limiarExtraMin,
  }
}

/**
 * Extra efetivamente considerado num registo: usa o valor introduzido à mão
 * quando existe (incluindo 0, para ignorar essa hora extra), senão o calculado.
 * Usado em todo o lado onde se soma ou mostra horas extra, para que editar ou
 * ignorar extra numa linha das Picagens se reflita em todos os totais e exportações.
 */
export function extraEfetivo(
  r: Pick<TimeRecord, 'extra1ManualMin' | 'extra2ManualMin' | 'extraPrimeiraHora' | 'extraRestantesHoras'>,
): { extra1: number; extra2: number; total: number } {
  const extra1 = r.extra1ManualMin ?? r.extraPrimeiraHora
  const extra2 = r.extra2ManualMin ?? r.extraRestantesHoras
  return { extra1, extra2, total: extra1 + extra2 }
}

/** Aggregate calc fields across an array of TimeRecords */
export function calcularTotais(records: TimeRecord[]) {
  return records.reduce(
    (acc, r) => {
      const { extra1, extra2, total } = extraEfetivo(r)
      return {
        efetivoTotal: acc.efetivoTotal + r.efetivoCalculado,
        faltaTotal: acc.faltaTotal + r.faltaCalculada,
        extraTotal: acc.extraTotal + total,
        extraPrimeiraHoraTotal: acc.extraPrimeiraHoraTotal + extra1,
        extraRestantesTotal: acc.extraRestantesTotal + extra2,
        atrasoManhaTotal: acc.atrasoManhaTotal + r.atrasoManha,
        atrasoAlmocoTotal: acc.atrasoAlmocoTotal + r.atrasoAlmoco,
        diasMenosDe8h: acc.diasMenosDe8h + (r.trabalhouMenosDe8h ? 1 : 0),
        diasComAtraso: acc.diasComAtraso + (r.alertaAtraso ? 1 : 0),
        diasComConflito: acc.diasComConflito + (r.hasConflict ? 1 : 0),
        diasPorRever: acc.diasPorRever + (r.estado === 'por_rever' ? 1 : 0),
      }
    },
    {
      efetivoTotal: 0,
      faltaTotal: 0,
      extraTotal: 0,
      extraPrimeiraHoraTotal: 0,
      extraRestantesTotal: 0,
      atrasoManhaTotal: 0,
      atrasoAlmocoTotal: 0,
      diasMenosDe8h: 0,
      diasComAtraso: 0,
      diasComConflito: 0,
      diasPorRever: 0,
    },
  )
}
