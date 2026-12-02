import { useState, useEffect } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { ScheduleForm } from '../employees/ScheduleForm'
import type { ScheduleValues } from '../employees/ScheduleForm'
import { db } from '../../db/database'
import { useEmployees } from '../../hooks/useEmployees'
import type { Company } from '../../types/entities'

interface Props {
  company: Company | null
  open: boolean
  onClose: () => void
}

function toSchedule(c: Company): ScheduleValues {
  return {
    horasNormaisDia: c.horasNormaisDia,
    horarioEntrada: c.horarioEntradaPadrao,
    horarioSaida: c.horarioSaidaPadrao,
    duracaoAlmocoMin: c.duracaoAlmocoPadraoMin,
    horarioInicioAlmoco: c.horarioInicioAlmocoPadrao ?? '',
    horarioFimAlmoco: c.horarioFimAlmocoPadrao ?? '',
    toleranciaEntradaMin: c.toleranciaEntradaMin,
    toleranciaRegressoAlmocoMin: c.toleranciaRegressoAlmocoMin,
    pausaManhaPermitidaMin: c.pausaManhaPermitidaMin,
    limiarExtraMin: c.limiarExtraMin,
  }
}

export function CompanyModal({ company, open, onClose }: Props) {
  const { applyCompanyDefaults, saving } = useEmployees()
  const [schedule, setSchedule] = useState<ScheduleValues>({
    horasNormaisDia: 480,
    horarioEntrada: '08:00',
    horarioSaida: '17:00',
    duracaoAlmocoMin: 60,
    horarioInicioAlmoco: '12:00',
    horarioFimAlmoco: '13:00',
    toleranciaEntradaMin: 5,
    toleranciaRegressoAlmocoMin: 5,
    pausaManhaPermitidaMin: 15,
    limiarExtraMin: 15,
  })
  const [applyAll, setApplyAll] = useState(false)
  const [workerCount, setWorkerCount] = useState(0)

  useEffect(() => {
    if (!company || !open) return
    setSchedule(toSchedule(company))
    setApplyAll(false)
    db.employees.where('empresa').equals(company.nome).count().then(setWorkerCount)
  }, [company, open])

  async function handleSave() {
    if (!company?.id) return

    const updated: Partial<Company> = {
      horasNormaisDia: schedule.horasNormaisDia,
      horarioEntradaPadrao: schedule.horarioEntrada,
      horarioSaidaPadrao: schedule.horarioSaida,
      duracaoAlmocoPadraoMin: schedule.duracaoAlmocoMin,
      horarioInicioAlmocoPadrao: schedule.horarioInicioAlmoco || undefined,
      horarioFimAlmocoPadrao: schedule.horarioFimAlmoco || undefined,
      toleranciaEntradaMin: schedule.toleranciaEntradaMin,
      toleranciaRegressoAlmocoMin: schedule.toleranciaRegressoAlmocoMin,
      pausaManhaPermitidaMin: schedule.pausaManhaPermitidaMin,
      limiarExtraMin: schedule.limiarExtraMin,
    }
    await db.companies.update(company.id, updated)

    if (applyAll) {
      const workers = await db.employees.where('empresa').equals(company.nome).toArray()
      const ids = workers.map(w => w.id).filter(Boolean) as number[]
      if (ids.length > 0) {
        await applyCompanyDefaults(ids)
      }
    }
    onClose()
  }

  if (!company) return null

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${company.nome} — Horário padrão`}
      size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button variant="primary" loading={saving} onClick={handleSave}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-gray-500">
          Estes valores são aplicados a novos trabalhadores importados. Trabalhadores existentes
          mantêm o seu horário individual, salvo se seleccionar a opção abaixo.
        </p>

        <ScheduleForm
          values={schedule}
          onChange={patch => setSchedule(v => ({ ...v, ...patch }))}
        />

        <div className="border-t border-gray-100 pt-4">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={applyAll}
              onChange={e => setApplyAll(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <div>
              <p className="text-sm font-medium text-gray-700">
                Aplicar a todos os trabalhadores desta empresa
              </p>
              <p className="text-xs text-gray-400 mt-0.5">
                Actualiza o horário de {workerCount} trabalhador(es) e recalcula os respectivos registos.
              </p>
            </div>
          </label>
        </div>
      </div>
    </Modal>
  )
}
