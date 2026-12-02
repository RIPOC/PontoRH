import { useState, useEffect } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { ScheduleForm } from './ScheduleForm'
import type { ScheduleValues } from './ScheduleForm'
import { useEmployees } from '../../hooks/useEmployees'
import { db } from '../../db/database'
import { useLiveQuery } from '../../db/localData'
import { employeeRepo } from '../../db/repositories/employeeRepo'
import type { Employee } from '../../types/entities'
import { Empresa } from '../../types/enums'
import { RotateCcw, Trash2 } from 'lucide-react'

interface Props {
  employee: Employee | null
  open: boolean
  onClose: () => void
}

function toScheduleValues(e: Employee): ScheduleValues {
  return {
    horasNormaisDia: e.horasNormaisDia,
    horarioEntrada: e.horarioEntradaPrevisto,
    horarioSaida: e.horarioSaidaPrevisto,
    duracaoAlmocoMin: e.duracaoAlmocoPrevistaMin,
    horarioInicioAlmoco: e.horarioInicioAlmocoPrevisto ?? '',
    horarioFimAlmoco: e.horarioFimAlmocoPrevisto ?? '',
    toleranciaEntradaMin: e.toleranciaEntradaMin,
    toleranciaRegressoAlmocoMin: e.toleranciaRegressoAlmocoMin,
    pausaManhaPermitidaMin: e.pausaManhaPermitidaMin,
    limiarExtraMin: e.limiarExtraMin,
  }
}

function fromScheduleValues(s: ScheduleValues): Partial<Employee> {
  return {
    horasNormaisDia: s.horasNormaisDia,
    horarioEntradaPrevisto: s.horarioEntrada,
    horarioSaidaPrevisto: s.horarioSaida,
    duracaoAlmocoPrevistaMin: s.duracaoAlmocoMin,
    horarioInicioAlmocoPrevisto: s.horarioInicioAlmoco || undefined,
    horarioFimAlmocoPrevisto: s.horarioFimAlmoco || undefined,
    toleranciaEntradaMin: s.toleranciaEntradaMin,
    toleranciaRegressoAlmocoMin: s.toleranciaRegressoAlmocoMin,
    pausaManhaPermitidaMin: s.pausaManhaPermitidaMin,
    limiarExtraMin: s.limiarExtraMin,
    horarioPorConfigurar: false,
  }
}

type Tab = 'dados' | 'horario'

export function EmployeeModal({ employee, open, onClose }: Props) {
  const { save, create, saving } = useEmployees()
  const [tab, setTab] = useState<Tab>('dados')
  const [error, setError] = useState<string | null>(null)
  // Num trabalhador novo, o horário parte do da empresa e acompanha a escolha da
  // empresa — até o utilizador mexer no horário à mão; a partir daí não se volta a repor.
  const [horarioAlterado, setHorarioAlterado] = useState(false)
  // Sem id = trabalhador novo (rascunho vindo da página); com id = a editar
  const isNew = !!employee && employee.id == null

  // Só se pode eliminar um trabalhador sem picagens (ex.: criado por engano, depois
  // de eliminar o lote que lhe deu origem). Com picagens, não aparece o botão.
  const employeeId = employee?.id
  const nRegistos = useLiveQuery<number>(
    () => (employeeId != null ? db.timeRecords.where('employeeId').equals(employeeId).count() : Promise.resolve(-1)),
    [employeeId],
  )
  const podeEliminar = !isNew && employeeId != null && nRegistos === 0
  const [confirmarEliminar, setConfirmarEliminar] = useState(false)

  async function handleEliminar() {
    if (employeeId == null) return
    const r = await employeeRepo.deleteIfUnused(employeeId)
    if (r.ok) { onClose() } else { setError(r.motivo); setConfirmarEliminar(false) }
  }

  const [nome, setNome] = useState('')
  const [numero, setNumero] = useState('')
  const [empresa, setEmpresa] = useState<Empresa>(Empresa.MaxLac)
  const [departamento, setDepartamento] = useState('')
  const [ativo, setAtivo] = useState(true)
  const [comercial, setComercial] = useState(false)
  const [bancoHoras, setBancoHoras] = useState(false)
  const [observacoes, setObservacoes] = useState('')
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

  useEffect(() => {
    if (!employee || !open) return
    setNome(employee.nome)
    setNumero(employee.numero)
    setEmpresa(employee.empresa)
    setDepartamento(employee.departamento)
    setAtivo(employee.ativo)
    setComercial(employee.comercial ?? false)
    setBancoHoras(employee.bancoHoras ?? false)
    setObservacoes(employee.observacoes ?? '')
    setSchedule(toScheduleValues(employee))
    setTab('dados')
    setError(null)
    setConfirmarEliminar(false)
    setHorarioAlterado(false)
    // Trabalhador novo: começa com o horário da empresa escolhida por defeito
    if (employee.id == null) loadCompanyDefaults(employee.empresa)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee, open])

  async function loadCompanyDefaults(emp: Empresa) {
    const company = await db.companies.where('nome').equals(emp).first()
    if (!company) return
    setSchedule({
      horasNormaisDia: company.horasNormaisDia,
      horarioEntrada: company.horarioEntradaPadrao,
      horarioSaida: company.horarioSaidaPadrao,
      duracaoAlmocoMin: company.duracaoAlmocoPadraoMin,
      horarioInicioAlmoco: company.horarioInicioAlmocoPadrao ?? '',
      horarioFimAlmoco: company.horarioFimAlmocoPadrao ?? '',
      toleranciaEntradaMin: company.toleranciaEntradaMin,
      toleranciaRegressoAlmocoMin: company.toleranciaRegressoAlmocoMin,
      pausaManhaPermitidaMin: company.pausaManhaPermitidaMin,
      limiarExtraMin: company.limiarExtraMin,
    })
  }

  async function handleCreate() {
    if (!employee) return
    setError(null)
    const agora = new Date().toISOString()
    try {
      await create({
        ...employee,
        nome,
        numero,
        empresa,
        departamento,
        ativo,
        comercial,
        bancoHoras,
        observacoes,
        ...fromScheduleValues(schedule),
        // sem empresa atribuída, o horário também fica por confirmar
        horarioPorConfigurar: empresa === Empresa.Desconhecida,
        primeiraVezVisto: agora.slice(0, 10),
        ultimaAtualizacao: agora,
      })
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao criar o trabalhador.')
      setTab('dados')
    }
  }

  async function handleSave() {
    if (isNew) { await handleCreate(); return }
    if (!employee?.id) return
    const updated: Employee = {
      ...employee,
      nome,
      numero,
      empresa,
      departamento,
      ativo,
      comercial,
      bancoHoras,
      observacoes,
      ...fromScheduleValues(schedule),
    }
    await save(updated, true)
    onClose()
  }

  if (!employee) return null

  const tabs: { key: Tab; label: string }[] = [
    { key: 'dados', label: 'Dados pessoais' },
    { key: 'horario', label: 'Horário' },
  ]

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isNew ? 'Novo trabalhador' : `Editar — ${employee.nome}`}
      size="xl"
      footer={
        <>
          {podeEliminar && (confirmarEliminar ? (
            <div className="mr-auto flex items-center gap-2">
              <span className="text-xs text-red-700 font-medium">Eliminar este trabalhador?</span>
              <Button size="xs" variant="danger" onClick={handleEliminar}>Confirmar</Button>
              <Button size="xs" variant="secondary" onClick={() => setConfirmarEliminar(false)}>Não</Button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              className="mr-auto text-red-600 hover:bg-red-50"
              icon={<Trash2 className="w-4 h-4" />}
              onClick={() => setConfirmarEliminar(true)}
              title="Este trabalhador não tem nenhuma picagem, por isso pode ser eliminado"
            >
              Eliminar trabalhador
            </Button>
          ))}
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button variant="primary" loading={saving} onClick={handleSave}>
            {isNew ? 'Criar trabalhador' : 'Guardar e Recalcular'}
          </Button>
        </>
      }
    >
      {error && (
        <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2 mb-4">{error}</p>
      )}

      {/* Tabs */}
      <div className="flex border-b border-gray-200 -mx-6 px-6 mb-4">
        {tabs.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === t.key
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'dados' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Nome</label>
              <input
                type="text"
                value={nome}
                onChange={e => { setNome(e.target.value); setError(null) }}
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Número</label>
              <input
                type="text"
                value={numero}
                onChange={e => { setNumero(e.target.value); setError(null) }}
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
              {isNew && (
                <p className="text-xs text-gray-400 mt-1">
                  Use o mesmo número do relógio de ponto: as próximas importações ligam-se a este trabalhador por esse número.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Empresa</label>
              <select
                value={empresa}
                onChange={e => {
                  const nova = e.target.value as Empresa
                  setEmpresa(nova)
                  if (isNew && !horarioAlterado) loadCompanyDefaults(nova)
                }}
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value={Empresa.MaxLac}>MaxLac</option>
                <option value={Empresa.Alumitermica}>Alumitérmica</option>
                <option value={Empresa.Desconhecida}>Por classificar</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Departamento</label>
              <input
                type="text"
                value={departamento}
                onChange={e => setDepartamento(e.target.value)}
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 cursor-pointer">
              <div
                onClick={() => setAtivo(v => !v)}
                className={`relative w-10 h-5 rounded-full transition-colors ${ativo ? 'bg-blue-500' : 'bg-gray-300'}`}
              >
                <div className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${ativo ? 'translate-x-5' : ''}`} />
              </div>
              <span className="text-sm text-gray-700">{ativo ? 'Ativo' : 'Inativo'}</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <div
                onClick={() => setComercial(v => !v)}
                className={`relative w-10 h-5 rounded-full transition-colors ${comercial ? 'bg-indigo-500' : 'bg-gray-300'}`}
              >
                <div className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${comercial ? 'translate-x-5' : ''}`} />
              </div>
              <span className="text-sm text-gray-700">Comercial (serviço externo)</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <div
                onClick={() => setBancoHoras(v => !v)}
                className={`relative w-10 h-5 rounded-full transition-colors ${bancoHoras ? 'bg-emerald-500' : 'bg-gray-300'}`}
              >
                <div className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${bancoHoras ? 'translate-x-5' : ''}`} />
              </div>
              <span className="text-sm text-gray-700">Usa banco de horas</span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Observações</label>
            <textarea
              value={observacoes}
              onChange={e => setObservacoes(e.target.value)}
              rows={3}
              className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>

          {!isNew && (
            <div className="bg-gray-50 rounded-lg p-3 text-xs text-gray-400 space-y-0.5">
              <p>Primeiro visto: {employee.primeiraVezVisto}</p>
              <p>Última actualização: {new Date(employee.ultimaAtualizacao).toLocaleString('pt-PT')}</p>
            </div>
          )}
        </div>
      )}

      {tab === 'horario' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-500">
              {isNew
                ? 'Começa com o horário da empresa escolhida; pode ajustá-lo aqui.'
                : 'Alterações ao horário recalculam automaticamente todos os registos deste trabalhador.'}
            </p>
            <Button
              size="sm"
              variant="secondary"
              icon={<RotateCcw className="w-3.5 h-3.5" />}
              onClick={() => loadCompanyDefaults(empresa)}
            >
              Defaults da empresa
            </Button>
          </div>
          <ScheduleForm
            values={schedule}
            onChange={patch => { setHorarioAlterado(true); setSchedule(v => ({ ...v, ...patch })) }}
          />
        </div>
      )}
    </Modal>
  )
}
