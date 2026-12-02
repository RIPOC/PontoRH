import { useEffect, useMemo, useState } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { abrirDias, planearAbertura, type ResultadoAbertura } from '../../db/abrirDias'
import { formatDatePT } from '../../utils/timeUtils'
import type { Employee, ImportBatch, TimeRecord } from '../../types/entities'

interface OpenDaysModalProps {
  open: boolean
  onClose: () => void
  employees: Employee[]
  batches: ImportBatch[]
  allRecords: TimeRecord[]
  initialEmployeeId?: number
  initialBatchId?: number
  onDone: (employee: Employee, batch: ImportBatch, resultado: ResultadoAbertura) => void
}

const SELECT_CLASS =
  'w-full text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500'

export function OpenDaysModal({
  open, onClose, employees, batches, allRecords, initialEmployeeId, initialBatchId, onDone,
}: OpenDaysModalProps) {
  const [employeeId, setEmployeeId] = useState('')
  const [batchId, setBatchId] = useState('')
  const [inicio, setInicio] = useState('')
  const [fim, setFim] = useState('')
  const [ignorarSabados, setIgnorarSabados] = useState(false)
  const [ignorarDomingos, setIgnorarDomingos] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const batchPorId = (id: string) => batches.find(b => String(b.id) === id)

  // Ao abrir: parte dos filtros que a página já tem (se houver) e do lote mais
  // recente, com o período inteiro desse lote.
  useEffect(() => {
    if (!open) return
    const lote = batches.find(b => b.id === initialBatchId) ?? batches[0]
    setEmployeeId(initialEmployeeId != null ? String(initialEmployeeId) : '')
    setBatchId(lote?.id != null ? String(lote.id) : '')
    setInicio(lote?.periodoInicio ?? '')
    setFim(lote?.periodoFim ?? '')
    setIgnorarSabados(false)
    setIgnorarDomingos(false)
    setError(null)
    // só quando o diálogo abre — não deve repor a escolha a cada alteração da lista
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const batch = batchPorId(batchId)
  const employee = employees.find(e => String(e.id) === employeeId)

  const handleBatchChange = (id: string) => {
    setBatchId(id)
    const lote = batchPorId(id)
    setInicio(lote?.periodoInicio ?? '')
    setFim(lote?.periodoFim ?? '')
  }

  // Quantos registos cada trabalhador já tem no lote escolhido — para destacar
  // quem está sem nenhum, que é o caso típico de uso.
  const registosNoLote = useMemo(() => {
    const m = new Map<number, number>()
    for (const r of allRecords) {
      if (String(r.batchId) === batchId) m.set(r.employeeId, (m.get(r.employeeId) ?? 0) + 1)
    }
    return m
  }, [allRecords, batchId])

  const { semRegistos, comRegistos } = useMemo(() => {
    const ativos = employees
      .filter(e => e.ativo && e.id != null)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt'))
    return {
      semRegistos: ativos.filter(e => (registosNoLote.get(e.id!) ?? 0) === 0),
      comRegistos: ativos.filter(e => (registosNoLote.get(e.id!) ?? 0) > 0),
    }
  }, [employees, registosNoLote])

  const plano = useMemo(() => {
    if (!employee) return null
    const existentes = new Set(
      allRecords.filter(r => r.employeeId === employee.id).map(r => r.data),
    )
    return planearAbertura(existentes, inicio, fim, ignorarSabados, ignorarDomingos)
  }, [employee, allRecords, inicio, fim, ignorarSabados, ignorarDomingos])

  const intervaloInvalido = !!inicio && !!fim && inicio > fim
  const podeAbrir = !!employee && !!batch && !intervaloInvalido && !!plano && plano.aAbrir.length > 0

  const handleSubmit = async () => {
    if (!employee || !batch) return
    setSaving(true)
    setError(null)
    try {
      const resultado = await abrirDias({ employee, batch, inicio, fim, ignorarSabados, ignorarDomingos })
      onDone(employee, batch, resultado)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao abrir os dias.')
    } finally {
      setSaving(false)
    }
  }

  const nTrabalhador = employee ? (registosNoLote.get(employee.id!) ?? 0) : 0

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Abrir dias"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button variant="primary" onClick={handleSubmit} loading={saving} disabled={!podeAbrir}>
            {plano && plano.aAbrir.length > 0 ? `Abrir ${plano.aAbrir.length} dia(s)` : 'Abrir dias'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-gray-500">
          Cria linhas em branco, sem picagens, para os dias que escolher — para poder
          classificar férias ou faltas e preencher as horas à mão. Os dias que o
          trabalhador já tem, em qualquer lote, não são alterados nem duplicados.
        </p>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Lote</label>
          <select value={batchId} onChange={e => handleBatchChange(e.target.value)} className={SELECT_CLASS}>
            {batches.length === 0 && <option value="">Sem lotes importados</option>}
            {batches.map(b => (
              <option key={b.id} value={b.id}>
                {formatDatePT(b.periodoInicio)} — {formatDatePT(b.periodoFim)} · {b.nomeFicheiro}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Trabalhador</label>
          <select value={employeeId} onChange={e => setEmployeeId(e.target.value)} className={SELECT_CLASS}>
            <option value="">Selecione o trabalhador…</option>
            {semRegistos.length > 0 && (
              <optgroup label="Sem registos neste lote">
                {semRegistos.map(e => <option key={e.id} value={e.id}>{e.nome} ({e.numero})</option>)}
              </optgroup>
            )}
            {comRegistos.length > 0 && (
              <optgroup label="Com registos neste lote">
                {comRegistos.map(e => <option key={e.id} value={e.id}>{e.nome} ({e.numero})</option>)}
              </optgroup>
            )}
          </select>
          {employee && (
            <p className="text-xs text-gray-400 mt-1">
              {nTrabalhador === 0
                ? 'Este trabalhador não tem nenhum registo neste lote.'
                : `Este trabalhador já tem ${nTrabalhador} registo(s) neste lote.`}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">De</label>
            <input
              type="date" value={inicio} min={batch?.periodoInicio} max={batch?.periodoFim}
              onChange={e => setInicio(e.target.value)} className={SELECT_CLASS}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Até</label>
            <input
              type="date" value={fim} min={batch?.periodoInicio} max={batch?.periodoFim}
              onChange={e => setFim(e.target.value)} className={SELECT_CLASS}
            />
          </div>
        </div>

        <div className="flex items-center gap-5">
          <label className="flex items-center gap-1.5 cursor-pointer select-none text-sm text-gray-600">
            <input
              type="checkbox" checked={ignorarSabados}
              onChange={e => setIgnorarSabados(e.target.checked)}
              className="w-3.5 h-3.5 rounded accent-blue-600"
            />
            Não incluir sábados
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer select-none text-sm text-gray-600">
            <input
              type="checkbox" checked={ignorarDomingos}
              onChange={e => setIgnorarDomingos(e.target.checked)}
              className="w-3.5 h-3.5 rounded accent-blue-600"
            />
            Não incluir domingos
          </label>
        </div>

        {intervaloInvalido && (
          <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">
            A data inicial é posterior à data final.
          </p>
        )}

        {plano && !intervaloInvalido && (
          <div className="text-sm bg-blue-50 border border-blue-100 rounded-lg px-3 py-2 text-blue-900">
            {plano.aAbrir.length > 0
              ? <>Vão ser abertos <strong>{plano.aAbrir.length}</strong> dia(s).</>
              : <>Não há dias novos para abrir neste intervalo.</>}
            {(plano.jaExistiam > 0 || plano.fimDeSemanaIgnorado > 0) && (
              <span className="text-blue-700">
                {' '}({[
                  plano.jaExistiam > 0 ? `${plano.jaExistiam} já existiam` : '',
                  plano.fimDeSemanaIgnorado > 0 ? `${plano.fimDeSemanaIgnorado} de fim de semana deixados de fora` : '',
                ].filter(Boolean).join(', ')})
              </span>
            )}
            {plano.aAbrir.length === 0 && plano.jaExistiam > 0 && nTrabalhador === 0 && (
              <div className="text-blue-700 mt-1">
                Esses dias já existem noutro lote. Para os ver, escolha "Todos os lotes" nos filtros das Picagens.
              </div>
            )}
          </div>
        )}

        {error && (
          <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>
        )}
      </div>
    </Modal>
  )
}
