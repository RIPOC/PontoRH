import { useState, useCallback } from 'react'
import { parseFile, type ParseResult } from '../parsing/fileParser'
import { calcularDia } from '../calc/timeCalc'
import { batchRepo } from '../db/repositories/batchRepo'
import { employeeRepo } from '../db/repositories/employeeRepo'
import { timeRecordRepo } from '../db/repositories/timeRecordRepo'
import { alertRepo } from '../db/repositories/alertRepo'
import type { Employee, TimeRecord, Alert, ImportBatch } from '../types/entities'
import {
  Empresa, EstadoRegisto, TipoAlerta,
  DEFAULT_COMPANY_MAXLAC, DEFAULT_COMPANY_ALUMITERMICA,
} from '../types/entities'
import { useAppStore } from '../store/appStore'
import { associarPorNome } from '../utils/nameMatch'
import type { NormalizedRow } from '../parsing/normalizer'

// A quem pertence um trabalhador do ficheiro que não traz número de funcionário.
// employeeId = trabalhador existente; null = criar um trabalhador novo.
export interface Associacao {
  employeeId: number | null
  origem: 'exato' | 'sugestao' | 'manual' | 'novo'
}

export interface TrabalhadorSemNumero {
  chave: string            // nome tal como vem no ficheiro (é por ele que se identifica)
  nome: string
  dias: number             // linhas no ficheiro
  diasComPicagens: number  // linhas com pelo menos uma picagem
}

/** Trabalhadores do ficheiro sem número — só se podem ligar a alguém pelo nome. */
export function listarSemNumero(rows: NormalizedRow[]): TrabalhadorSemNumero[] {
  const por = new Map<string, TrabalhadorSemNumero>()
  for (const r of rows) {
    if (r.numero.trim()) continue
    const chave = r.nome
    let t = por.get(chave)
    if (!t) { t = { chave, nome: r.nome, dias: 0, diasComPicagens: 0 }; por.set(chave, t) }
    t.dias++
    if (r.E1 || r.S1) t.diasComPicagens++
  }
  return [...por.values()]
}

/** Trabalhadores existentes escolhidos para mais de um nome do ficheiro (as picagens misturavam-se). */
export function employeesRepetidos(associacoes: Record<string, Associacao>): Set<number> {
  const vistos = new Set<number>()
  const repetidos = new Set<number>()
  for (const a of Object.values(associacoes)) {
    if (a.employeeId == null) continue
    if (vistos.has(a.employeeId)) repetidos.add(a.employeeId)
    vistos.add(a.employeeId)
  }
  return repetidos
}

export interface ImportState {
  step: 'idle' | 'preview' | 'importing' | 'done' | 'error'
  parseResult: ParseResult | null
  file: File | null
  empresa: Empresa
  periodoInicio: string
  periodoFim: string
  progress: number
  message: string
  error: string | null
  batchId: number | null
  trabalhadoresExistentes: Employee[]
  associacoes: Record<string, Associacao>   // por nome do ficheiro, só para os sem número
}

const INITIAL: ImportState = {
  step: 'idle',
  parseResult: null,
  file: null,
  empresa: Empresa.Desconhecida,
  periodoInicio: '',
  periodoFim: '',
  progress: 0,
  message: '',
  error: null,
  batchId: null,
  trabalhadoresExistentes: [],
  associacoes: {},
}

export function useImport() {
  const [state, setState] = useState<ImportState>(INITIAL)
  const { companies } = useAppStore()

  const reset = useCallback(() => setState(INITIAL), [])

  const loadFile = useCallback(async (file: File, sheetIndex = 0) => {
    setState(s => ({ ...s, step: 'preview', file, message: 'A analisar ficheiro…', error: null }))
    try {
      const result = await parseFile(file, sheetIndex)

      // Auto-detect period from data
      const dates = result.rows.map(r => r.data).filter(Boolean).sort()
      const periodoInicio = dates[0] ?? ''
      const periodoFim = dates[dates.length - 1] ?? ''

      // Trabalhadores sem número: propõe a quem pertence cada nome (a pessoa confirma
      // ou corrige na pré-visualização antes de importar).
      const existentes = await employeeRepo.getAll()
      const associacoes: Record<string, Associacao> = {}
      for (const t of listarSemNumero(result.rows)) {
        const m = associarPorNome(t.nome, existentes)
        associacoes[t.chave] = m && m.employee.id != null
          ? { employeeId: m.employee.id, origem: m.confianca }
          : { employeeId: null, origem: 'novo' }
      }

      setState(s => ({
        ...s,
        parseResult: result,
        periodoInicio,
        periodoFim,
        trabalhadoresExistentes: existentes,
        associacoes,
        message: '',
      }))
    } catch (e) {
      setState(s => ({
        ...s,
        step: 'error',
        error: e instanceof Error ? e.message : 'Erro desconhecido ao ler ficheiro',
      }))
    }
  }, [])

  const setEmpresa = useCallback((e: Empresa) => setState(s => ({ ...s, empresa: e })), [])
  const setPeriodo = useCallback((inicio: string, fim: string) =>
    setState(s => ({ ...s, periodoInicio: inicio, periodoFim: fim })), [])

  // Escolher a quem pertence um nome do ficheiro (null = criar trabalhador novo)
  const setAssociacao = useCallback((chave: string, employeeId: number | null) =>
    setState(s => ({
      ...s,
      associacoes: {
        ...s.associacoes,
        [chave]: { employeeId, origem: employeeId == null ? 'novo' : 'manual' },
      },
    })), [])

  const confirm = useCallback(async () => {
    const { file, parseResult, empresa, periodoInicio, periodoFim } = state
    if (!file || !parseResult) return

    setState(s => ({ ...s, step: 'importing', progress: 0, message: 'A importar…' }))

    try {
      // Dois nomes do ficheiro no mesmo trabalhador misturariam as picagens das duas
      // pessoas. Recusa-se antes de gravar seja o que for (nem o lote chega a ser criado).
      if (employeesRepetidos(state.associacoes).size > 0) {
        throw new Error('Há dois nomes do ficheiro associados ao mesmo trabalhador. Corrija a associação antes de importar.')
      }

      // Get company config for calc defaults
      const companyConfig =
        empresa === Empresa.MaxLac
          ? companies.find(c => c.nome === Empresa.MaxLac) ?? DEFAULT_COMPANY_MAXLAC
          : empresa === Empresa.Alumitermica
          ? companies.find(c => c.nome === Empresa.Alumitermica) ?? DEFAULT_COMPANY_ALUMITERMICA
          : { ...DEFAULT_COMPANY_MAXLAC, nome: Empresa.Desconhecida }

      // 1. Create batch
      const batch: Omit<ImportBatch, 'id'> = {
        empresa,
        periodoInicio,
        periodoFim,
        nomeFicheiro: file.name,
        dataImportacao: new Date().toISOString(),
        totalRegistos: parseResult.rows.length,
        totalTrabalhadores: new Set(parseResult.rows.map(r => r.numero || r.nome)).size,
        totalConflitos: parseResult.conflitos.length,
        totalDuplicadosRemovidos: parseResult.duplicadosRemovidos,
      }
      const batchId = await batchRepo.add(batch)

      setState(s => ({ ...s, progress: 10, message: 'Lote criado. A processar trabalhadores…' }))

      // 2. Upsert employees
      const now = new Date().toISOString()
      const employeeIds = new Map<string, number>()
      const uniqueWorkers = new Map<string, { numero: string; nome: string; departamento: string }>()

      for (const row of parseResult.rows) {
        const key = row.numero || row.nome
        if (!uniqueWorkers.has(key)) {
          uniqueWorkers.set(key, { numero: row.numero, nome: row.nome, departamento: row.departamento })
        }
      }

      let wi = 0
      for (const [key, w] of uniqueWorkers) {
        const emp: Omit<Employee, 'id'> = {
          numero: w.numero,
          nome: w.nome,
          empresa,
          departamento: w.departamento,
          ativo: true,
          horarioPorConfigurar: empresa === Empresa.Desconhecida,
          horasNormaisDia: companyConfig.horasNormaisDia,
          horarioEntradaPrevisto: companyConfig.horarioEntradaPadrao,
          horarioSaidaPrevisto: companyConfig.horarioSaidaPadrao,
          duracaoAlmocoPrevistaMin: companyConfig.duracaoAlmocoPadraoMin,
          horarioInicioAlmocoPrevisto: companyConfig.horarioInicioAlmocoPadrao,
          horarioFimAlmocoPrevisto: companyConfig.horarioFimAlmocoPadrao,
          toleranciaEntradaMin: companyConfig.toleranciaEntradaMin,
          toleranciaRegressoAlmocoMin: companyConfig.toleranciaRegressoAlmocoMin,
          pausaManhaPermitidaMin: companyConfig.pausaManhaPermitidaMin,
          limiarExtraMin: companyConfig.limiarExtraMin,
          primeiraVezVisto: now,
          ultimaAtualizacao: now,
        }
        let id: number
        if (w.numero.trim()) {
          id = await employeeRepo.upsertByNumero(emp)
        } else {
          // Sem número: liga ao trabalhador escolhido na pré-visualização, ou cria um novo.
          // Nunca se altera o nome nem o horário de um trabalhador já existente.
          const escolhido = state.associacoes[key]?.employeeId
          const existente = escolhido != null ? await employeeRepo.getById(escolhido) : undefined
          if (existente?.id != null) {
            if (existente.empresa === Empresa.Desconhecida && empresa !== Empresa.Desconhecida) {
              await employeeRepo.update(existente.id, { empresa })
            }
            id = existente.id
          } else {
            id = await employeeRepo.add(emp)
          }
        }
        employeeIds.set(key, id)
        wi++
        setState(s => ({ ...s, progress: 10 + Math.round((wi / uniqueWorkers.size) * 30) }))
      }

      setState(s => ({ ...s, progress: 40, message: 'A calcular registos de picagem…' }))

      // 3. Build conflict set
      const conflictKeys = new Set(
        parseResult.conflitos.map(c => `${c.numero || c.nome}|${c.data}`)
      )

      // 4. Create TimeRecords
      const records: Omit<TimeRecord, 'id'>[] = []
      const alertsToCreate: Omit<Alert, 'id'>[] = []

      for (const row of parseResult.rows) {
        const workerKey = row.numero || row.nome
        const employeeId = employeeIds.get(workerKey)
        if (!employeeId) continue

        const isConflict = conflictKeys.has(`${workerKey}|${row.data}`)

        // Get employee for schedule
        const emp = await employeeRepo.getById(employeeId)
        const schedule = emp
          ? {
              horasNormaisDia: emp.horasNormaisDia,
              horarioEntradaPrevisto: emp.horarioEntradaPrevisto,
              horarioSaidaPrevisto: emp.horarioSaidaPrevisto,
              duracaoAlmocoPrevistaMin: emp.duracaoAlmocoPrevistaMin,
              horarioInicioAlmocoPrevisto: emp.horarioInicioAlmocoPrevisto,
              horarioFimAlmocoPrevisto: emp.horarioFimAlmocoPrevisto,
              toleranciaEntradaMin: emp.toleranciaEntradaMin,
              toleranciaRegressoAlmocoMin: emp.toleranciaRegressoAlmocoMin,
              pausaManhaPermitidaMin: emp.pausaManhaPermitidaMin,
              limiarExtraMin: emp.limiarExtraMin,
            }
          : {
              horasNormaisDia: companyConfig.horasNormaisDia,
              horarioEntradaPrevisto: companyConfig.horarioEntradaPadrao,
              horarioSaidaPrevisto: companyConfig.horarioSaidaPadrao,
              duracaoAlmocoPrevistaMin: companyConfig.duracaoAlmocoPadraoMin,
              horarioInicioAlmocoPrevisto: companyConfig.horarioInicioAlmocoPadrao,
              horarioFimAlmocoPrevisto: companyConfig.horarioFimAlmocoPadrao,
              toleranciaEntradaMin: companyConfig.toleranciaEntradaMin,
              toleranciaRegressoAlmocoMin: companyConfig.toleranciaRegressoAlmocoMin,
              pausaManhaPermitidaMin: companyConfig.pausaManhaPermitidaMin,
              limiarExtraMin: companyConfig.limiarExtraMin,
            }

        const calc = calcularDia(
          { E1: row.E1, S1: row.S1, E2: row.E2, S2: row.S2, E3: row.E3, S3: row.S3, E4: row.E4, S4: row.S4 },
          schedule,
          row.efetivoImportado,
        )

        const estado = isConflict
          ? EstadoRegisto.Conflito
          : EstadoRegisto.PorRever

        const record: Omit<TimeRecord, 'id'> = {
          batchId,
          employeeId,
          data: row.data,
          diaSemana: row.diaSemana,
          tipoOriginal: row.tipoOriginal,
          tipoRH: null,
          E1: row.E1, S1: row.S1,
          E2: row.E2, S2: row.S2,
          E3: row.E3, S3: row.S3,
          E4: row.E4, S4: row.S4,
          ausenciaImportada: row.ausenciaImportada,
          faltaImportada: row.faltaImportada,
          efetivoImportado: row.efetivoImportado,
          extraImportado: row.extraImportado,
          justificacaoOriginal: row.justificacaoOriginal,
          ...calc,
          horasNormaisDia: schedule.horasNormaisDia,
          horarioEntradaPrevisto: schedule.horarioEntradaPrevisto,
          horarioSaidaPrevisto: schedule.horarioSaidaPrevisto,
          duracaoAlmocoPrevistaMin: schedule.duracaoAlmocoPrevistaMin,
          limiarExtraMin: schedule.limiarExtraMin,
          estado,
          isEdited: false,
          hasConflict: isConflict,
          requerJustificacao: calc.trabalhouMenosDe8h,
          validadoRH: false,
          observacoesRH: '',
          rawData: row.rawData,
        }

        records.push(record)

        // Queue alerts
        if (isConflict) {
          alertsToCreate.push({
            tipo: TipoAlerta.Conflito,
            employeeId,
            batchId,
            descricao: `Conflito: ${row.nome} — ${row.data}`,
            data: row.data,
            severity: 'error',
            resolvido: false,
            dataHora: now,
          })
        }
        if (calc.divergenciaEfetivo) {
          alertsToCreate.push({
            tipo: TipoAlerta.DivergenciaEfetivo,
            employeeId,
            batchId,
            descricao: `Divergência efetivo: ${row.nome} — ${row.data}`,
            data: row.data,
            severity: 'warning',
            resolvido: false,
            dataHora: now,
          })
        }
        if (calc.alertaMenosHoras && !isConflict) {
          alertsToCreate.push({
            tipo: TipoAlerta.MenosDe8h,
            employeeId,
            batchId,
            descricao: `Menos de 8h: ${row.nome} — ${row.data}`,
            data: row.data,
            severity: 'warning',
            resolvido: false,
            dataHora: now,
          })
        }
        if (calc.picagemIncompleta) {
          alertsToCreate.push({
            tipo: TipoAlerta.PicagemImpar,
            employeeId,
            batchId,
            descricao: `Picagem incompleta (falta uma entrada ou saída): ${row.nome} — ${row.data}`,
            data: row.data,
            severity: 'warning',
            resolvido: false,
            dataHora: now,
          })
        }
      }

      setState(s => ({ ...s, progress: 70, message: 'A guardar registos…' }))

      await timeRecordRepo.bulkAdd(records)
      await alertRepo.bulkAdd(alertsToCreate)

      // Alerts for employees without empresa
      if (empresa === Empresa.Desconhecida) {
        await alertRepo.add({
          tipo: TipoAlerta.SemEmpresa,
          batchId,
          descricao: 'Lote importado sem empresa definida. Classifique os trabalhadores.',
          severity: 'warning',
          resolvido: false,
          dataHora: now,
        })
      }

      setState(s => ({
        ...s,
        step: 'done',
        progress: 100,
        message: `Importação concluída: ${records.length} registos, ${alertsToCreate.length} alertas.`,
        batchId,
      }))
    } catch (e) {
      setState(s => ({
        ...s,
        step: 'error',
        error: e instanceof Error ? e.message : 'Erro ao importar',
      }))
    }
  }, [state, companies])

  return { state, loadFile, setEmpresa, setPeriodo, setAssociacao, confirm, reset }
}
