import { useState, useCallback } from 'react'
import { db } from '../db/database'
import { employeeRepo } from '../db/repositories/employeeRepo'
import { timeRecordRepo } from '../db/repositories/timeRecordRepo'
import { calcularDia } from '../calc/timeCalc'
import type { Employee } from '../types/entities'

export function useEmployees() {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = useCallback(async (
    employee: Employee,
    recalculate = true,
  ): Promise<void> => {
    setSaving(true)
    setError(null)
    try {
      if (employee.id) {
        await employeeRepo.update(employee.id, employee)

        if (recalculate && employee.id) {
          await recalcRecords(employee)
        }
      } else {
        await employeeRepo.upsertByNumero(employee)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao guardar trabalhador')
    } finally {
      setSaving(false)
    }
  }, [])

  // Cria um trabalhador novo. Lança um erro com mensagem clara se faltar o nome
  // ou o número, ou se o número já existir: as importações ligam-se aos
  // trabalhadores pelo número, por isso dois com o mesmo número misturariam as
  // picagens de pessoas diferentes.
  const create = useCallback(async (employee: Omit<Employee, 'id'>): Promise<number> => {
    const nome = employee.nome.trim()
    const numero = employee.numero.trim()
    if (!nome) throw new Error('Indique o nome do trabalhador.')
    if (!numero) throw new Error('Indique o número do trabalhador.')
    setSaving(true)
    try {
      const existente = await employeeRepo.getByNumero(numero)
      if (existente) {
        throw new Error(`Já existe um trabalhador com o número ${numero}: ${existente.nome}.`)
      }
      return await employeeRepo.add({ ...employee, nome, numero })
    } finally {
      setSaving(false)
    }
  }, [])

  const assignEmpresa = useCallback(async (
    employeeId: number,
    empresa: Employee['empresa'],
  ): Promise<void> => {
    await employeeRepo.update(employeeId, { empresa })
  }, [])

  const copySchedule = useCallback(async (
    sourceId: number,
    targetIds: number[],
  ): Promise<void> => {
    setSaving(true)
    try {
      const source = await employeeRepo.getById(sourceId)
      if (!source) return
      const scheduleFields: Partial<Employee> = {
        horasNormaisDia: source.horasNormaisDia,
        horarioEntradaPrevisto: source.horarioEntradaPrevisto,
        horarioSaidaPrevisto: source.horarioSaidaPrevisto,
        duracaoAlmocoPrevistaMin: source.duracaoAlmocoPrevistaMin,
        horarioInicioAlmocoPrevisto: source.horarioInicioAlmocoPrevisto,
        horarioFimAlmocoPrevisto: source.horarioFimAlmocoPrevisto,
        toleranciaEntradaMin: source.toleranciaEntradaMin,
        toleranciaRegressoAlmocoMin: source.toleranciaRegressoAlmocoMin,
        pausaManhaPermitidaMin: source.pausaManhaPermitidaMin,
        limiarExtraMin: source.limiarExtraMin,
        horarioPorConfigurar: false,
      }
      await Promise.all(
        targetIds.map(async id => {
          await employeeRepo.update(id, scheduleFields)
          const emp = await employeeRepo.getById(id)
          if (emp) await recalcRecords(emp)
        }),
      )
    } finally {
      setSaving(false)
    }
  }, [])

  const applyCompanyDefaults = useCallback(async (
    employeeIds: number[],
  ): Promise<void> => {
    setSaving(true)
    try {
      await Promise.all(
        employeeIds.map(async id => {
          const emp = await employeeRepo.getById(id)
          if (!emp) return
          const company = await db.companies.where('nome').equals(emp.empresa).first()
          if (!company) return
          const updates: Partial<Employee> = {
            horasNormaisDia: company.horasNormaisDia,
            horarioEntradaPrevisto: company.horarioEntradaPadrao,
            horarioSaidaPrevisto: company.horarioSaidaPadrao,
            duracaoAlmocoPrevistaMin: company.duracaoAlmocoPadraoMin,
            horarioInicioAlmocoPrevisto: company.horarioInicioAlmocoPadrao,
            horarioFimAlmocoPrevisto: company.horarioFimAlmocoPadrao,
            toleranciaEntradaMin: company.toleranciaEntradaMin,
            toleranciaRegressoAlmocoMin: company.toleranciaRegressoAlmocoMin,
            pausaManhaPermitidaMin: company.pausaManhaPermitidaMin,
            limiarExtraMin: company.limiarExtraMin,
            horarioPorConfigurar: false,
          }
          await employeeRepo.update(id, updates)
          const updated = await employeeRepo.getById(id)
          if (updated) await recalcRecords(updated)
        }),
      )
    } finally {
      setSaving(false)
    }
  }, [])

  return { save, create, assignEmpresa, copySchedule, applyCompanyDefaults, saving, error }
}

async function recalcRecords(employee: Employee): Promise<void> {
  if (!employee.id) return
  const records = await timeRecordRepo.getByEmployee(employee.id)

  const schedule = {
    horasNormaisDia: employee.horasNormaisDia,
    horarioEntradaPrevisto: employee.horarioEntradaPrevisto,
    horarioSaidaPrevisto: employee.horarioSaidaPrevisto,
    duracaoAlmocoPrevistaMin: employee.duracaoAlmocoPrevistaMin,
    horarioInicioAlmocoPrevisto: employee.horarioInicioAlmocoPrevisto,
    horarioFimAlmocoPrevisto: employee.horarioFimAlmocoPrevisto,
    toleranciaEntradaMin: employee.toleranciaEntradaMin,
    toleranciaRegressoAlmocoMin: employee.toleranciaRegressoAlmocoMin,
    pausaManhaPermitidaMin: employee.pausaManhaPermitidaMin,
    limiarExtraMin: employee.limiarExtraMin,
  }

  // Uma única transação e uma única gravação do ficheiro, em vez de um
  // update() por registo — reescrever a base inteira a cada registo deixava
  // a operação lenta a ponto de ficar incompleta se a app fechasse a meio.
  const alteracoes = records
    .filter((record): record is typeof record & { id: number } => record.id != null)
    .map(record => {
      const calc = calcularDia(
        { E1: record.E1, S1: record.S1, E2: record.E2, S2: record.S2,
          E3: record.E3, S3: record.S3, E4: record.E4, S4: record.S4 },
        schedule,
        record.efetivoImportado,
      )
      return {
        id: record.id,
        changes: {
          ...calc,
          horasNormaisDia: schedule.horasNormaisDia,
          horarioEntradaPrevisto: schedule.horarioEntradaPrevisto,
          horarioSaidaPrevisto: schedule.horarioSaidaPrevisto,
          duracaoAlmocoPrevistaMin: schedule.duracaoAlmocoPrevistaMin,
          limiarExtraMin: schedule.limiarExtraMin,
        },
      }
    })
  await db.timeRecords.bulkUpdate(alteracoes)
}
