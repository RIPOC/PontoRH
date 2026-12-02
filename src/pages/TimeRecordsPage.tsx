import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useLiveQuery } from '../db/localData'
import { db } from '../db/database'
import { minutesToHHMM, minutesToSignedHHMM, formatDatePT, parseHHMM } from '../utils/timeUtils'
import { extraEfetivo, calcularDia, scheduleFromEmployee } from '../calc/timeCalc'
import { bancoRepo } from '../db/repositories/bancoRepo'
import { saldoTotal } from '../calc/bancoHoras'
import { TipoMovimentoBanco } from '../types/enums'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Empresa, EstadoRegisto, ClassificacaoFalta } from '../types/enums'
import type { TimeRecord, Employee, ImportBatch } from '../types/entities'
import type { ResultadoAbertura } from '../db/abrirDias'
import { OpenDaysModal } from '../components/records/OpenDaysModal'
import { useAppStore } from '../store/appStore'
import { Search, AlertTriangle, CalendarPlus, X } from 'lucide-react'
import { clsx } from 'clsx'

// Célula editável de um tempo em minutos (falta, extra 1ª hora, extra +1h).
// Clicar → input HH:MM; escrever 00:00 ignora esse valor; deixar vazio limpa o
// override e volta ao calculado. `colorClass` controla a cor quando > 0, para
// cada coluna manter a sua identidade visual (falta a vermelho, extra a verde/azul).
function EditableMinutosCell({ minutos, editable, isManual, colorClass, title, onSave }: {
  minutos: number
  editable: boolean
  isManual: boolean
  colorClass: string
  title: string
  onSave: (m: number | undefined) => void
}) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')

  if (!editable) {
    return <span className="font-mono text-xs text-gray-400">{minutos > 0 ? minutesToHHMM(minutos) : '—'}</span>
  }

  if (editing) {
    const commit = () => {
      const t = text.trim()
      onSave(t === '' ? undefined : parseHHMM(t))
      setEditing(false)
    }
    return (
      <input
        autoFocus
        value={text}
        onChange={e => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={e => {
          if (e.key === 'Enter') commit()
          if (e.key === 'Escape') setEditing(false)
        }}
        onClick={e => e.stopPropagation()}
        placeholder="HH:MM"
        className="w-16 text-xs font-mono border border-blue-300 rounded px-1 py-0.5 focus:outline-none focus:ring-1 focus:ring-blue-400"
      />
    )
  }

  return (
    <button
      onClick={e => { e.stopPropagation(); setText(minutos > 0 ? minutesToHHMM(minutos) : ''); setEditing(true) }}
      title={title}
      className={clsx(
        'font-mono text-xs rounded px-1 py-0.5 border border-transparent hover:bg-blue-50 hover:border-blue-200',
        minutos > 0 ? colorClass : 'text-gray-400',
        isManual && 'underline decoration-dotted decoration-blue-400',
      )}
    >
      {minutos > 0 ? minutesToHHMM(minutos) : '—'}
    </button>
  )
}

// Normaliza uma hora de picagem escrita à mão para "HH:MM".
// '' = limpar a picagem; null = valor inválido (ignorar, não gravar).
function normalizePunch(text: string): string | null {
  const t = text.trim()
  if (t === '') return ''
  const mins = parseHHMM(t)
  if (mins <= 0 || mins >= 24 * 60) return null
  return minutesToHHMM(mins)
}

// Célula editável de uma hora de picagem (E1…S4). Clicar → input HH:MM;
// Enter/sair grava e recalcula o dia; vazio limpa essa picagem.
function PicagemEditCell({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')

  if (editing) {
    const commit = () => {
      const norm = normalizePunch(text)
      if (norm !== null && norm !== value) onSave(norm)
      setEditing(false)
    }
    return (
      <input
        autoFocus
        value={text}
        onChange={e => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={e => {
          if (e.key === 'Enter') commit()
          if (e.key === 'Escape') setEditing(false)
        }}
        onClick={e => e.stopPropagation()}
        placeholder="HH:MM"
        className="w-12 text-xs font-mono border border-blue-300 rounded px-1 py-0.5 focus:outline-none focus:ring-1 focus:ring-blue-400"
      />
    )
  }

  return (
    <button
      onClick={e => { e.stopPropagation(); setText(value); setEditing(true) }}
      title="Clicar para editar a hora de picagem"
      className={clsx(
        'font-mono text-xs rounded px-1 py-0.5 border border-transparent hover:bg-blue-50 hover:border-blue-200 min-w-[2.5rem]',
        value ? 'text-gray-700' : 'text-gray-300',
      )}
    >
      {value || '—'}
    </button>
  )
}

// Célula da coluna "Banco": guardar (parte do) extra de um dia no banco de horas.
// Sem depósito → "→ Banco" abre um input pré-preenchido com o total (editável para
// depositar só parte). Com depósito → mostra o valor guardado e permite repor.
function BancoDepositCell({ total, deposited, onDepositar, onRepor }: {
  total: number
  deposited: number
  onDepositar: (min: number) => void
  onRepor: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')

  if (deposited > 0) {
    return (
      <button
        onClick={onRepor}
        title="Repor: devolve estas horas a extra pago e remove o depósito do banco"
        className="text-xs rounded px-1.5 py-0.5 border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 whitespace-nowrap"
      >
        {minutesToHHMM(deposited)} no banco ↩
      </button>
    )
  }

  if (total <= 0) return <span className="text-gray-300 text-xs">—</span>

  if (editing) {
    const commit = () => {
      const t = text.trim()
      const min = t === '' ? total : Math.min(parseHHMM(t), total)
      if (min > 0) onDepositar(min)
      setEditing(false)
    }
    return (
      <input
        autoFocus
        value={text}
        onChange={e => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={e => {
          if (e.key === 'Enter') commit()
          if (e.key === 'Escape') setEditing(false)
        }}
        onClick={e => e.stopPropagation()}
        placeholder="HH:MM"
        title={`Quanto guardar no banco (máx. ${minutesToHHMM(total)})`}
        className="w-16 text-xs font-mono border border-emerald-300 rounded px-1 py-0.5 focus:outline-none focus:ring-1 focus:ring-emerald-400"
      />
    )
  }

  return (
    <button
      onClick={e => { e.stopPropagation(); setText(minutesToHHMM(total)); setEditing(true) }}
      title={`Guardar extra deste dia no banco (até ${minutesToHHMM(total)}; podes guardar só parte)`}
      className="text-xs rounded px-1.5 py-0.5 border border-gray-300 text-gray-600 hover:border-emerald-300 hover:text-emerald-700 hover:bg-emerald-50 whitespace-nowrap"
    >
      → Banco
    </button>
  )
}

const ESTADO_CONFIG: Record<EstadoRegisto, { label: string; badge: 'green' | 'yellow' | 'red' | 'gray' }> = {
  [EstadoRegisto.Validado]:  { label: 'Validado',   badge: 'green' },
  [EstadoRegisto.PorRever]:  { label: 'Por rever',  badge: 'yellow' },
  [EstadoRegisto.Conflito]:  { label: 'Conflito',   badge: 'red' },
  [EstadoRegisto.Excluido]:  { label: 'Excluído',   badge: 'gray' },
}

const CLASSIF_OPTIONS: { value: ClassificacaoFalta; label: string }[] = [
  { value: ClassificacaoFalta.NaoAplicavel,       label: 'Ignorar' },
  { value: ClassificacaoFalta.JustificadaNaoPaga, label: 'Just. Não Paga' },
  { value: ClassificacaoFalta.JustificadaPaga,    label: 'Just. Paga' },
  { value: ClassificacaoFalta.Injustificada,      label: 'Injustificada' },
  { value: ClassificacaoFalta.Atraso,             label: 'Atraso' },
  { value: ClassificacaoFalta.Ferias,             label: 'Férias' },
  { value: ClassificacaoFalta.Formacao,           label: 'Formação' },
  { value: ClassificacaoFalta.ServicoExterno,     label: 'Serv. Externo' },
  { value: ClassificacaoFalta.Comercial,          label: 'Comercial' },
  { value: ClassificacaoFalta.Compensacao,        label: 'Compensação (banco)' },
  { value: ClassificacaoFalta.DHExtra,            label: 'D.H. Extra' },
]

// 480 min = 1 dia de trabalho normal
function formatFeriasDias(totalMin: number): string {
  if (totalMin === 0) return '0:00'
  const dias = Math.floor(totalMin / 480)
  const restMin = totalMin % 480
  if (dias === 0) return minutesToHHMM(restMin)
  if (restMin === 0) return `${dias} dia${dias !== 1 ? 's' : ''}`
  return `${dias} dia${dias !== 1 ? 's' : ''} + ${minutesToHHMM(restMin)}`
}

const DASH_ITEMS: { key: ClassificacaoFalta; label: string; border: string; bg: string; text: string; isFerias?: boolean }[] = [
  { key: ClassificacaoFalta.JustificadaPaga,    label: 'Just. Paga',     border: 'border-blue-200',   bg: 'bg-blue-50',   text: 'text-blue-800' },
  { key: ClassificacaoFalta.JustificadaNaoPaga, label: 'Just. Não Paga', border: 'border-amber-200',  bg: 'bg-amber-50',  text: 'text-amber-800' },
  { key: ClassificacaoFalta.Injustificada,      label: 'Injustificada',  border: 'border-red-200',    bg: 'bg-red-50',    text: 'text-red-800' },
  { key: ClassificacaoFalta.Formacao,           label: 'Formação',       border: 'border-purple-200', bg: 'bg-purple-50', text: 'text-purple-800' },
  { key: ClassificacaoFalta.Ferias,             label: 'Férias',         border: 'border-green-200',  bg: 'bg-green-50',  text: 'text-green-800', isFerias: true },
  { key: ClassificacaoFalta.ServicoExterno,     label: 'Serv. Externo',  border: 'border-teal-200',   bg: 'bg-teal-50',   text: 'text-teal-800' },
  { key: ClassificacaoFalta.Comercial,          label: 'Comercial',      border: 'border-indigo-200', bg: 'bg-indigo-50',  text: 'text-indigo-800' },
  { key: ClassificacaoFalta.Compensacao,        label: 'Compensação',    border: 'border-emerald-200', bg: 'bg-emerald-50', text: 'text-emerald-800' },
  { key: ClassificacaoFalta.NaoAplicavel,       label: 'Ignorar',        border: 'border-gray-200',   bg: 'bg-gray-50',    text: 'text-gray-600' },
  { key: ClassificacaoFalta.DHExtra,            label: 'D.H. Extra',     border: 'border-orange-200', bg: 'bg-orange-50',  text: 'text-orange-800' },
]


export function TimeRecordsPage() {
  const [search, setSearch] = useState('')
  const [filterEmpresa, setFilterEmpresa] = useState<string>('all')
  const [filterEstado, setFilterEstado] = useState<string>('all')
  const [filterBatch, setFilterBatch] = useState<string>('all')
  const [filterTrabalhador, setFilterTrabalhador] = useState<string>('all')
  const [ignorarSabados, setIgnorarSabados] = useState(false)
  const [ignorarDomingos, setIgnorarDomingos] = useState(false)
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [abrirDiasAberto, setAbrirDiasAberto] = useState(false)
  const [avisoAbertura, setAvisoAbertura] = useState('')
  const PAGE_SIZE = 50

  const { settings } = useAppStore()

  const batches    = useLiveQuery(() => db.batches.orderBy('dataImportacao').reverse().toArray(), [])
  const employees  = useLiveQuery(() => db.employees.toArray(), [])
  const allRecords = useLiveQuery<TimeRecord[]>(() => db.timeRecords.orderBy('data').toArray(), [])
  const movimentos = useLiveQuery(() => db.bancoMovimentos.toArray(), [])

  // Minutos já depositados no banco por dia de picagem (0/ausente = nada depositado).
  // Mapa em vez de Set para poder mostrar o valor e suportar depósitos parciais.
  const depositoPorRecord = useMemo(() => {
    const m = new Map<number, number>()
    movimentos?.forEach(mov => {
      if (mov.tipo === TipoMovimentoBanco.Deposito && mov.recordId != null) {
        m.set(mov.recordId, (m.get(mov.recordId) ?? 0) + mov.minutos)
      }
    })
    return m
  }, [movimentos])

  // Saldo do banco do trabalhador selecionado (só quando se filtra por um)
  const saldoTrabalhador = useMemo(() => {
    if (filterTrabalhador === 'all' || !movimentos) return null
    const id = parseInt(filterTrabalhador)
    return saldoTotal(movimentos.filter(m => m.employeeId === id))
  }, [filterTrabalhador, movimentos])

  // Set of holiday ISO dates from Settings > Feriados
  const feriadosSet = useMemo(() => new Set(settings.feriados), [settings.feriados])

  // A day is non-working if it's a weekend, folga, feriado by import type,
  // OR if its date matches a manually-marked holiday in settings
  const isNonWorkDay = useCallback((r: TimeRecord): boolean => {
    const d = r.diaSemana?.toLowerCase()
    const t = r.tipoOriginal?.toLowerCase()
    return d === 'sábado' || d === 'sabado' || d === 'domingo'
      || t === 'folga' || t === 'feriado'
      || feriadosSet.has(r.data)
  }, [feriadosSet])

  const employeeMap = useMemo(() => {
    const m = new Map<number, Employee>()
    employees?.forEach(e => { if (e.id) m.set(e.id, e) })
    return m
  }, [employees])

  // Dia considerado férias: classificação explícita OU tipo (RH/original) do ficheiro importado
  const isFerias = useCallback((r: TimeRecord): boolean => {
    if (r.classificacaoFalta != null) return r.classificacaoFalta === ClassificacaoFalta.Ferias
    return r.tipoRH?.toLowerCase() === 'férias'
      || r.tipoOriginal?.toLowerCase() === 'férias'
  }, [])

  // Funcionário marcado como comercial (serviço externo) na ficha
  const isComercial = useCallback((r: TimeRecord): boolean => {
    const emp = r.employeeId ? employeeMap.get(r.employeeId) : null
    return !!emp?.comercial
  }, [employeeMap])

  // Classificação efetiva: manual (se existir) ou por defeito.
  // Defeito em dia útil: Férias (por tipo) > Comercial (funcionário) > Injustificada (falta real).
  const effectiveClassif = useCallback((r: TimeRecord): ClassificacaoFalta => {
    if (r.classificacaoFalta != null) return r.classificacaoFalta
    if (isFerias(r)) return ClassificacaoFalta.Ferias
    if (isNonWorkDay(r)) return ClassificacaoFalta.NaoAplicavel
    if (isComercial(r)) return ClassificacaoFalta.Comercial
    if (r.faltaCalculada > 0) return ClassificacaoFalta.Injustificada
    return ClassificacaoFalta.NaoAplicavel
  }, [isFerias, isNonWorkDay, isComercial])

  // Classificações cuja falta é sempre 0 (não editável)
  const isZeroFalta = useCallback((c: ClassificacaoFalta): boolean =>
    c === ClassificacaoFalta.NaoAplicavel
    || c === ClassificacaoFalta.Ferias
    || c === ClassificacaoFalta.Comercial
    || c === ClassificacaoFalta.DHExtra
    || c === ClassificacaoFalta.Compensacao   // pago pelo banco de horas, não é falta
  , [])

  // Minutos de falta para a coluna/totais — usa o valor manual se existir, senão o calculado.
  // Férias, Comercial, D.H.Extra, Ignorar e dias não-úteis mostram 0.
  const faltaDisplay = useCallback((r: TimeRecord): number => {
    if (isNonWorkDay(r)) return 0
    if (isZeroFalta(effectiveClassif(r))) return 0
    return r.faltaManualMin ?? r.faltaCalculada
  }, [isNonWorkDay, effectiveClassif, isZeroFalta])

  // Minutos para o dashboard por classificação — Férias usa horasNormaisDia (dia completo)
  const minsForDashboard = useCallback((r: TimeRecord): number => {
    if (isNonWorkDay(r)) return 0
    const c = effectiveClassif(r)
    if (c === ClassificacaoFalta.NaoAplicavel) return 0
    if (c === ClassificacaoFalta.Comercial) return 0
    if (c === ClassificacaoFalta.Ferias) return r.feriasMeioDia ? Math.round(r.horasNormaisDia / 2) : r.horasNormaisDia
    // Compensação: mostra o tempo de folga pago pelo banco (as horas levantadas)
    if (c === ClassificacaoFalta.Compensacao) return Math.max(0, r.horasNormaisDia - r.efetivoCalculado)
    return r.faltaManualMin ?? r.faltaCalculada
  }, [isNonWorkDay, effectiveClassif])

  // Employees visible in the trabalhador dropdown — active only, respects empresa filter
  const trabalhadorOptions = useMemo(() => {
    if (!employees) return []
    return employees
      .filter(e => e.ativo && (filterEmpresa === 'all' || e.empresa === filterEmpresa))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt'))
  }, [employees, filterEmpresa])

  // Reset trabalhador when empresa changes. Excepto quando fomos nós a mudar a
  // empresa (ao mostrar os dias que acabámos de abrir): aí o trabalhador escolhido
  // tem de se manter.
  const manterTrabalhador = useRef(false)
  useEffect(() => {
    if (manterTrabalhador.current) { manterTrabalhador.current = false; return }
    setFilterTrabalhador('all')
  }, [filterEmpresa])

  const filtered = useMemo(() => {
    if (!allRecords) return []
    return allRecords.filter(r => {
      const emp = r.employeeId ? employeeMap.get(r.employeeId) : null
      if (!emp || !emp.ativo) return false
      if (filterEmpresa !== 'all' && emp.empresa !== filterEmpresa) return false
      if (filterTrabalhador !== 'all' && String(emp.id) !== filterTrabalhador) return false
      if (filterEstado !== 'all' && r.estado !== filterEstado) return false
      if (filterBatch !== 'all' && r.batchId !== parseInt(filterBatch)) return false
      const dia = r.diaSemana?.toLowerCase()
      if (ignorarSabados  && (dia === 'sábado'  || dia === 'sabado'))  return false
      if (ignorarDomingos && dia === 'domingo') return false
      if (search) {
        const q = search.toLowerCase()
        if (
          !emp.nome.toLowerCase().includes(q) &&
          !emp.numero.toLowerCase().includes(q) &&
          !r.data.includes(q)
        ) return false
      }
      return true
    })
  }, [allRecords, employeeMap, search, filterEmpresa, filterTrabalhador, filterEstado, filterBatch, ignorarSabados, ignorarDomingos])

  // Totals — D.H.Extra desconta da soma de extra do período (pode resultar em negativo)
  const totals = useMemo(() => {
    const base = filtered.reduce((acc, r) => {
      const isDHE = !isNonWorkDay(r) && r.classificacaoFalta === ClassificacaoFalta.DHExtra
      const { extra1, extra2 } = extraEfetivo(r)
      return {
        falta:        acc.falta        + faltaDisplay(r), // 0 para Férias e DHExtra
        dhExtraFalta: acc.dhExtraFalta + (isDHE ? (r.faltaManualMin ?? r.faltaCalculada) : 0),
        extra1:       acc.extra1       + extra1,
        extra2:       acc.extra2       + extra2,
      }
    }, { falta: 0, dhExtraFalta: 0, extra1: 0, extra2: 0 })

    // Desconta o total de D.H.Extra do Extra2 (pode ficar negativo); Extra1 não é tocado
    const extra2Net = base.extra2 - base.dhExtraFalta

    return {
      falta:  base.falta,
      extra1: base.extra1,
      extra2: extra2Net,
      dhExtraFalta: base.dhExtraFalta,
    }
  }, [filtered, faltaDisplay, isNonWorkDay])

  // Dashboard breakdown by classification + atrasoTotal
  const dashboard = useMemo(() => {
    const byClassif: Partial<Record<ClassificacaoFalta, number>> = {}
    let atrasos = 0
    for (const r of filtered) {
      const classif = effectiveClassif(r)
      byClassif[classif] = (byClassif[classif] ?? 0) + minsForDashboard(r)
      atrasos += r.atrasoTotal
    }
    return { byClassif, atrasos }
  }, [filtered, minsForDashboard, effectiveClassif])

  const pageRecords = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  const totalPages  = Math.ceil(filtered.length / PAGE_SIZE)

  useEffect(() => { setPage(0); setSelected(new Set()) }, [search, filterEmpresa, filterTrabalhador, filterEstado, filterBatch])

  const updateClassificacao = useCallback(async (r: TimeRecord, value: ClassificacaoFalta) => {
    if (!r.id) return
    await db.timeRecords.update(r.id, { classificacaoFalta: value })
    // Compensação ⇒ cria/atualiza o levantamento do banco ligado a este dia
    // (horas de folga = tempo em falta do dia). Mudar para outra coisa remove-o.
    const minutosFolga = Math.max(0, r.horasNormaisDia - r.efetivoCalculado)
    await bancoRepo.sincronizarLevantamentoCompensacao(
      r, value === ClassificacaoFalta.Compensacao ? minutosFolga : 0,
    )
  }, [])

  // Guarda horas extra de um dia no banco (deixando de as pagar), ou repõe.
  // `depositoMin` pode ser só parte do extra do dia; o resto continua a ser pago.
  // Desconta primeiro do extra além da 1ª hora (extra2) e só depois do extra1.
  const depositarExtra = useCallback(async (r: TimeRecord, extra1: number, extra2: number, depositoMin: number) => {
    if (!r.id) return
    const total = extra1 + extra2
    const dep = Math.max(0, Math.min(depositoMin, total))
    if (dep <= 0) return
    const novoExtra2 = Math.max(0, extra2 - dep)
    const restante = dep - (extra2 - novoExtra2)
    const novoExtra1 = Math.max(0, extra1 - restante)
    await db.timeRecords.update(r.id, { extra1ManualMin: novoExtra1, extra2ManualMin: novoExtra2, isEdited: true })
    await bancoRepo.sincronizarDepositoPicagem(r, dep)
  }, [])

  const reporExtra = useCallback(async (r: TimeRecord) => {
    if (!r.id) return
    await bancoRepo.sincronizarDepositoPicagem(r, 0) // remove o depósito
    await db.timeRecords.update(r.id, { extra1ManualMin: undefined, extra2ManualMin: undefined, isEdited: true })
  }, [])

  // Guarda o tempo de falta manual (minutos); undefined limpa o override e volta ao calculado
  const updateFaltaManual = useCallback(async (recordId: number, minutos: number | undefined) => {
    await db.timeRecords.update(recordId, { faltaManualMin: minutos, isEdited: true })
  }, [])

  // Alterna férias de dia completo ↔ meio dia (conta metade das horas normais)
  const toggleFeriasMeioDia = useCallback(async (r: TimeRecord) => {
    if (!r.id) return
    await db.timeRecords.update(r.id, { feriasMeioDia: !r.feriasMeioDia })
  }, [])

  // Edita uma hora de picagem (E1…S4) e recalcula o dia todo (efetivo, falta,
  // extra, atrasos, almoço…) com o mesmo horário da ficha do trabalhador — tal
  // como na importação. Mantém as classificações e os overrides manuais de
  // falta/extra, que continuam a sobrepor-se ao recalculado até serem limpos.
  const updatePicagem = useCallback(async (
    r: TimeRecord, campo: 'E1' | 'S1' | 'E2' | 'S2' | 'E3' | 'S3' | 'E4' | 'S4', value: string,
  ) => {
    if (!r.id) return
    const emp = r.employeeId ? employeeMap.get(r.employeeId) : null
    const slots = {
      E1: r.E1, S1: r.S1, E2: r.E2, S2: r.S2, E3: r.E3, S3: r.S3, E4: r.E4, S4: r.S4,
      [campo]: value,
    }
    // Horário: da ficha do trabalhador se existir; senão dos campos guardados no
    // próprio registo, completados com os valores por defeito das tolerâncias.
    const schedule = emp ? scheduleFromEmployee(emp) : {
      horasNormaisDia: r.horasNormaisDia,
      horarioEntradaPrevisto: r.horarioEntradaPrevisto,
      horarioSaidaPrevisto: r.horarioSaidaPrevisto,
      duracaoAlmocoPrevistaMin: r.duracaoAlmocoPrevistaMin,
      toleranciaEntradaMin: 5,
      toleranciaRegressoAlmocoMin: 5,
      pausaManhaPermitidaMin: 15,
      limiarExtraMin: r.limiarExtraMin,
    }
    const calc = calcularDia(slots, schedule, r.efetivoImportado)
    await db.timeRecords.update(r.id, { [campo]: value, ...calc, isEdited: true })
  }, [employeeMap])

  // Guarda a 1ª hora ou o extra +1h manual (minutos); 0 ignora essa hora extra,
  // undefined limpa o override e volta ao calculado.
  const updateExtraManual = useCallback(async (
    recordId: number, campo: 'extra1' | 'extra2', minutos: number | undefined,
  ) => {
    const field = campo === 'extra1' ? 'extra1ManualMin' : 'extra2ManualMin'
    await db.timeRecords.update(recordId, { [field]: minutos, isEdited: true })
  }, [])

  // Alterna Estado entre "Validado" e "Por rever" ao clicar no badge da linha.
  // Conflito/Excluído também podem ser marcados como validados — é a forma de
  // dizer "já vi este registo e está bem assim".
  const toggleEstado = useCallback(async (r: TimeRecord) => {
    if (!r.id) return
    const novoEstado = r.estado === EstadoRegisto.Validado ? EstadoRegisto.PorRever : EstadoRegisto.Validado
    await db.timeRecords.update(r.id, { estado: novoEstado })
  }, [])

  // Seleção para acções em bloco — feita sobre `filtered` (todos os registos
  // que passam os filtros actuais), não só a página visível, para reveres um
  // lote inteiro de uma vez sem ter de percorrer páginas.
  const selectableIds = useMemo(
    () => filtered.map(r => r.id).filter((id): id is number => id != null),
    [filtered],
  )
  const allSelected = selectableIds.length > 0 && selectableIds.every(id => selected.has(id))

  const toggleSelect = useCallback((id: number) => {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const toggleSelectAll = useCallback(() => {
    setSelected(prev => {
      const allJaSelecionados = selectableIds.length > 0 && selectableIds.every(id => prev.has(id))
      return allJaSelecionados ? new Set() : new Set(selectableIds)
    })
  }, [selectableIds])

  const marcarSelecionados = useCallback(async (estado: EstadoRegisto) => {
    const alteracoes = [...selected].map(id => ({ id, changes: { estado } }))
    await db.timeRecords.bulkUpdate(alteracoes)
    setSelected(new Set())
  }, [selected])

  // Aplica uma classificação de falta a todos os selecionados de uma vez —
  // útil para marcar Férias (ou outra) em vários dias seguidos sem ser linha a linha.
  const classificarSelecionados = useCallback(async (classificacaoFalta: ClassificacaoFalta) => {
    const alteracoes = [...selected].map(id => ({ id, changes: { classificacaoFalta } }))
    await db.timeRecords.bulkUpdate(alteracoes)
    setSelected(new Set())
  }, [selected])

  // Depois de abrir dias, mostra logo esses dias (trabalhador + lote) para os poder
  // classificar sem os ter de procurar. Limpa a pesquisa e o filtro de estado, que
  // podiam escondê-los; os filtros de sábado/domingo são escolha do utilizador e ficam.
  const aoAbrirDias = useCallback((emp: Employee, lote: ImportBatch, res: ResultadoAbertura) => {
    setAbrirDiasAberto(false)
    if (filterEmpresa !== 'all') {
      manterTrabalhador.current = true
      setFilterEmpresa('all')
    }
    setSearch('')
    setFilterEstado('all')
    setFilterBatch(String(lote.id))
    setFilterTrabalhador(String(emp.id))
    setAvisoAbertura(
      `${res.criados} dia(s) aberto(s) para ${emp.nome}.` +
      (res.jaExistiam > 0 ? ` ${res.jaExistiam} já existiam e não foram alterados.` : ''),
    )
  }, [filterEmpresa])

  const getRowClass = (r: TimeRecord) => {
    let bg = ''
    if (r.hasConflict) {
      bg = 'bg-red-50'
    } else if (r.trabalhouMenosDe8h && r.estado !== EstadoRegisto.Excluido) {
      bg = 'bg-red-50'
    } else if (r.extraCalculado > 0) {
      bg = 'bg-green-50'
    } else if (isNonWorkDay(r)) {
      bg = 'bg-gray-100'
    } else if (r.estado === EstadoRegisto.Validado) {
      bg = 'bg-green-50/30'
    }

    return clsx(
      'border-b border-gray-100 hover:bg-gray-50 transition-colors',
      bg,
      r.hasConflict && 'border-l-2 border-l-red-400',
      r.isEdited && !r.hasConflict && 'border-l-2 border-l-yellow-400',
      r.picagemIncompleta && !r.hasConflict && !r.isEdited && 'border-l-2 border-l-orange-400',
    )
  }

  if (!allRecords) {
    return <div className="text-center py-20 text-gray-400">A carregar…</div>
  }

  const HEADERS = [
    'Emp', 'Nº', 'Nome', 'Data', 'Dia', 'Tipo',
    'E1', 'S1', 'E2', 'S2', 'E3', 'S3', 'E4', 'S4',
    'Pausa', 'Almoço', 'Efetivo', 'Falta', 'Class. Falta', 'Extra 1', 'Extra 2', 'Banco', 'Atraso', 'Estado',
  ]

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Picagens</h1>
          <p className="text-gray-500 text-sm mt-0.5">
            {filtered.length} registos
            {saldoTrabalhador != null && (
              <> · Banco de horas: <span className={clsx('font-mono font-semibold', saldoTrabalhador < 0 ? 'text-red-600' : 'text-emerald-600')}>{minutesToSignedHHMM(saldoTrabalhador)}</span></>
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {selected.size > 0 && (
            <div className="flex items-center gap-3 bg-blue-50 border border-blue-200 rounded-lg px-3 py-1.5">
              <span className="text-sm text-blue-800 font-medium">{selected.size} selecionado(s)</span>
              <select
                defaultValue=""
                onChange={e => {
                  if (e.target.value) classificarSelecionados(e.target.value as ClassificacaoFalta)
                  e.target.value = ''
                }}
                className="text-xs border border-blue-300 rounded-lg px-2 py-1 bg-white text-blue-800 focus:outline-none focus:ring-1 focus:ring-blue-400"
              >
                <option value="" disabled>Classificar como…</option>
                {CLASSIF_OPTIONS.map(o => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
              <Button size="xs" variant="success" onClick={() => marcarSelecionados(EstadoRegisto.Validado)}>
                Marcar como validados
              </Button>
              <Button size="xs" variant="warning" onClick={() => marcarSelecionados(EstadoRegisto.PorRever)}>
                Marcar como por rever
              </Button>
              <button
                onClick={() => setSelected(new Set())}
                className="text-xs text-blue-700 hover:text-blue-900 underline"
              >
                Limpar seleção
              </button>
            </div>
          )}
          <Button
            variant="secondary"
            icon={<CalendarPlus className="w-4 h-4" />}
            onClick={() => setAbrirDiasAberto(true)}
            title="Criar dias em branco para um trabalhador (ex.: quando o relógio não registou nada)"
          >
            Abrir dias
          </Button>
        </div>
      </div>

      {avisoAbertura && (
        <div className="flex items-center justify-between gap-3 text-sm text-green-800 bg-green-50 border border-green-200 rounded-lg px-4 py-2.5">
          <span>{avisoAbertura}</span>
          <button
            onClick={() => setAvisoAbertura('')}
            className="p-0.5 text-green-700 hover:text-green-900 rounded"
            title="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <OpenDaysModal
        open={abrirDiasAberto}
        onClose={() => setAbrirDiasAberto(false)}
        employees={employees ?? []}
        batches={batches ?? []}
        allRecords={allRecords}
        initialEmployeeId={filterTrabalhador !== 'all' ? parseInt(filterTrabalhador) : undefined}
        initialBatchId={filterBatch !== 'all' ? parseInt(filterBatch) : undefined}
        onDone={aoAbrirDias}
      />

      {/* Filters */}
      <Card padding={false}>
        <div className="flex flex-wrap gap-3 p-4 border-b border-gray-100">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Pesquisar nome, número, data…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <select
            value={filterTrabalhador}
            onChange={e => setFilterTrabalhador(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[180px]"
          >
            <option value="all">Todos os trabalhadores</option>
            {trabalhadorOptions.map(e => (
              <option key={e.id} value={String(e.id)}>{e.nome}</option>
            ))}
          </select>

          <select
            value={filterBatch}
            onChange={e => setFilterBatch(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">Todos os lotes</option>
            {batches?.map(b => (
              <option key={b.id} value={b.id}>
                {b.empresa} · {formatDatePT(b.periodoInicio)} — {formatDatePT(b.periodoFim)}
              </option>
            ))}
          </select>

          <select
            value={filterEmpresa}
            onChange={e => setFilterEmpresa(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">Todas as empresas</option>
            <option value={Empresa.MaxLac}>MaxLac</option>
            <option value={Empresa.Alumitermica}>Alumitérmica</option>
            <option value={Empresa.Desconhecida}>Desconhecida</option>
          </select>

          <select
            value={filterEstado}
            onChange={e => setFilterEstado(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">Todos os estados</option>
            {Object.entries(ESTADO_CONFIG).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>

          {/* Checkboxes sábado / domingo */}
          <div className="flex items-center gap-4 pl-1">
            <label className="flex items-center gap-1.5 cursor-pointer select-none text-sm text-gray-600 hover:text-gray-900">
              <input
                type="checkbox"
                checked={ignorarSabados}
                onChange={e => setIgnorarSabados(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-blue-600"
              />
              Ignorar sáb.
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer select-none text-sm text-gray-600 hover:text-gray-900">
              <input
                type="checkbox"
                checked={ignorarDomingos}
                onChange={e => setIgnorarDomingos(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-blue-600"
              />
              Ignorar dom.
            </label>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200 sticky top-0">
              <tr>
                <th className="px-2 py-2.5 w-8">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    title="Selecionar todos os registos filtrados"
                    className="w-3.5 h-3.5 rounded accent-blue-600"
                  />
                </th>
                {HEADERS.map(h => (
                  <th key={h} className="px-2 py-2.5 text-left text-xs font-medium text-gray-500 uppercase tracking-wide whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {pageRecords.length === 0 ? (
                <tr>
                  <td colSpan={HEADERS.length + 1} className="px-3 py-10 text-center text-gray-400">
                    {allRecords.length === 0
                      ? 'Sem picagens importadas. Importe um ficheiro para começar.'
                      : 'Sem registos com os filtros seleccionados.'}
                  </td>
                </tr>
              ) : pageRecords.map(r => {
                const emp = r.employeeId ? employeeMap.get(r.employeeId) : null
                const cfg = ESTADO_CONFIG[r.estado]
                const faltaMin = faltaDisplay(r)
                // Classificação efetiva (manual ou por defeito: Férias / Comercial / Injustificada)
                const classif = effectiveClassif(r)
                const { extra1, extra2 } = extraEfetivo(r)

                return (
                  <tr key={r.id} className={getRowClass(r)}>
                    {/* Seleção */}
                    <td className="px-2 py-1.5">
                      {r.id != null && (
                        <input
                          type="checkbox"
                          checked={selected.has(r.id)}
                          onChange={() => r.id != null && toggleSelect(r.id)}
                          className="w-3.5 h-3.5 rounded accent-blue-600"
                        />
                      )}
                    </td>
                    {/* Empresa */}
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      <Badge
                        variant={emp?.empresa === Empresa.MaxLac ? 'blue' : emp?.empresa === Empresa.Alumitermica ? 'purple' : 'gray'}
                        size="sm"
                      >
                        {emp?.empresa === Empresa.MaxLac ? 'ML' : emp?.empresa === Empresa.Alumitermica ? 'AT' : '?'}
                      </Badge>
                    </td>
                    {/* Nº */}
                    <td className="px-2 py-1.5 font-mono text-xs text-gray-500">{emp?.numero}</td>
                    {/* Nome */}
                    <td className="px-2 py-1.5 font-medium text-gray-900 whitespace-nowrap max-w-[140px] truncate">{emp?.nome}</td>
                    {/* Data */}
                    <td className="px-2 py-1.5 font-mono text-xs whitespace-nowrap">{formatDatePT(r.data)}</td>
                    {/* Dia */}
                    <td className="px-2 py-1.5 text-xs text-gray-500">{r.diaSemana?.slice(0, 3)}</td>
                    {/* Tipo */}
                    <td className="px-2 py-1.5">
                      <div className="flex items-center gap-1">
                        {r.picagemIncompleta && (
                          <span
                            title="Picagem incompleta (número ímpar de registos) — falta uma entrada ou saída. Efetivo e Almoço deste dia podem não estar corretos."
                            className="shrink-0"
                          >
                            <AlertTriangle className="w-3.5 h-3.5 text-orange-500" />
                          </span>
                        )}
                        {feriadosSet.has(r.data)
                          ? <Badge variant="yellow" size="sm">Feriado</Badge>
                          : r.tipoRH
                          ? <Badge variant="blue" size="sm">{r.tipoRH}</Badge>
                          : r.tipoOriginal
                          ? <Badge variant="gray" size="sm">{r.tipoOriginal}</Badge>
                          : r.manual
                          ? <span title="Dia aberto manualmente, sem picagens importadas"><Badge variant="purple" size="sm">Manual</Badge></span>
                          : null}
                      </div>
                    </td>
                    {/* E1–S4 — editáveis; alterar recalcula o dia todo */}
                    {(['E1','S1','E2','S2','E3','S3','E4','S4'] as const).map(f => (
                      <td key={f} className="px-2 py-1.5">
                        <PicagemEditCell
                          value={r[f] || ''}
                          onSave={v => updatePicagem(r, f, v)}
                        />
                      </td>
                    ))}
                    {/* Pausa manhã — quanto pararam e se excede o permitido */}
                    <td
                      className={clsx(
                        'px-2 py-1.5 font-mono text-xs whitespace-nowrap',
                        r.excessoPausaManha > 0 ? 'text-orange-600 font-medium'
                          : r.pausaManhaReal > 0 ? 'text-gray-600'
                          : 'text-gray-400',
                      )}
                      title={
                        r.pausaManhaReal > 0
                          ? r.excessoPausaManha > 0
                            ? `Pausa de ${r.pausaManhaReal} min — ${r.excessoPausaManha} min acima do permitido`
                            : `Pausa de ${r.pausaManhaReal} min — dentro do permitido`
                          : 'Sem pausa registada de manhã'
                      }
                    >
                      {r.pausaManhaReal > 0
                        ? `${r.pausaManhaReal}m${r.excessoPausaManha > 0 ? ` +${r.excessoPausaManha}` : ''}`
                        : '—'}
                    </td>
                    {/* Almoço — tempo usado, só para controlo do utilizador.
                        Não desconta o efetivo em lado nenhum: o efetivo já exclui
                        todo o tempo parado por construção (só soma picagens pareadas). */}
                    <td
                      className={clsx(
                        'px-2 py-1.5 font-mono text-xs whitespace-nowrap font-medium',
                        r.almocoReal === 0
                          ? 'text-gray-400'
                          : r.almocoReal < r.duracaoAlmocoPrevistaMin
                          ? 'text-green-700'
                          : r.almocoReal > r.duracaoAlmocoPrevistaMin
                          ? 'text-red-600'
                          : 'text-gray-600',
                      )}
                      title={
                        r.almocoReal > 0
                          ? `Almoço de ${minutesToHHMM(r.almocoReal)} — previsto ${minutesToHHMM(r.duracaoAlmocoPrevistaMin)}` +
                            (r.almocoReal < r.duracaoAlmocoPrevistaMin
                              ? ` (usou menos ${r.duracaoAlmocoPrevistaMin - r.almocoReal} min)`
                              : r.almocoReal > r.duracaoAlmocoPrevistaMin
                              ? ` (usou mais ${r.almocoReal - r.duracaoAlmocoPrevistaMin} min)`
                              : ' (exacto)')
                          : 'Sem almoço detectado nas picagens'
                      }
                    >
                      {r.almocoReal > 0 ? minutesToHHMM(r.almocoReal) : '—'}
                    </td>
                    {/* Efetivo */}
                    <td className={clsx('px-2 py-1.5 font-mono text-xs font-medium', r.trabalhouMenosDe8h ? 'text-red-600' : 'text-gray-700')}>
                      {minutesToHHMM(r.efetivoCalculado || r.efetivoImportado)}
                    </td>
                    {/* Falta — editável quando a classificação tem tempo de falta */}
                    <td className="px-2 py-1.5">
                      {isNonWorkDay(r)
                        ? <span className="font-mono text-xs text-gray-400">00:00</span>
                        : <EditableMinutosCell
                            minutos={faltaMin}
                            editable={!isZeroFalta(classif)}
                            isManual={r.faltaManualMin != null}
                            colorClass="text-red-600 font-medium"
                            title="Clicar para editar o tempo de falta"
                            onSave={m => r.id && updateFaltaManual(r.id, m)}
                          />}
                    </td>
                    {/* Class. Falta */}
                    <td className="px-2 py-1.5">
                      {(feriadosSet.has(r.data) || r.tipoOriginal?.toLowerCase() === 'feriado')
                        ? <Badge variant="yellow" size="sm">Feriado</Badge>
                        : r.tipoOriginal?.toLowerCase() === 'folga'
                        ? <Badge variant="gray" size="sm">Folga</Badge>
                        : (() => { const d = r.diaSemana?.toLowerCase(); return d === 'sábado' || d === 'sabado' })()
                        ? <Badge variant="gray" size="sm">Sábado</Badge>
                        : r.diaSemana?.toLowerCase() === 'domingo'
                        ? <Badge variant="gray" size="sm">Domingo</Badge>
                        : (
                        <div className="flex items-center gap-1">
                          <select
                            value={classif}
                            onChange={e => updateClassificacao(r, e.target.value as ClassificacaoFalta)}
                            onClick={e => e.stopPropagation()}
                            className={clsx(
                              'text-xs rounded px-1 py-0.5 border focus:outline-none focus:ring-1 focus:ring-blue-400 max-w-[120px]',
                              classif === ClassificacaoFalta.NaoAplicavel
                                ? 'border-gray-200 bg-transparent text-gray-400'
                                : 'border-blue-300 bg-blue-50 text-blue-800 font-medium',
                            )}
                          >
                            {CLASSIF_OPTIONS.map(o => (
                              <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                          </select>
                          {classif === ClassificacaoFalta.Ferias && (
                            <button
                              onClick={e => { e.stopPropagation(); toggleFeriasMeioDia(r) }}
                              title={r.feriasMeioDia ? 'Férias de meio dia — clicar para dia completo' : 'Férias de dia completo — clicar para meio dia'}
                              className={clsx(
                                'text-xs rounded px-1 py-0.5 border whitespace-nowrap',
                                r.feriasMeioDia
                                  ? 'border-green-400 bg-green-100 text-green-800 font-semibold'
                                  : 'border-gray-200 text-gray-400 hover:border-green-300 hover:text-green-600',
                              )}
                            >
                              ½ dia
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    {/* Extra 1 (primeiros 60 min) — editável; 00:00 ignora esta hora extra */}
                    <td className="px-2 py-1.5">
                      <EditableMinutosCell
                        minutos={extra1}
                        editable={true}
                        isManual={r.extra1ManualMin != null}
                        colorClass="text-green-700 font-medium"
                        title="Clicar para editar ou ignorar a 1ª hora extra (00:00 = ignorar)"
                        onSave={m => r.id && updateExtraManual(r.id, 'extra1', m)}
                      />
                    </td>
                    {/* Extra 2 (acima de 60 min) — editável; 00:00 ignora esta hora extra */}
                    <td className="px-2 py-1.5">
                      <EditableMinutosCell
                        minutos={extra2}
                        editable={true}
                        isManual={r.extra2ManualMin != null}
                        colorClass="text-blue-700 font-medium"
                        title="Clicar para editar ou ignorar o extra além da 1ª hora (00:00 = ignorar)"
                        onSave={m => r.id && updateExtraManual(r.id, 'extra2', m)}
                      />
                    </td>
                    {/* Banco — guardar (parte das) horas extra deste dia no banco (ou repor) */}
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      {!emp?.bancoHoras ? (
                        <span className="text-gray-300 text-xs">—</span>
                      ) : (
                        <BancoDepositCell
                          total={extra1 + extra2}
                          deposited={r.id != null ? (depositoPorRecord.get(r.id) ?? 0) : 0}
                          onDepositar={min => depositarExtra(r, extra1, extra2, min)}
                          onRepor={() => reporExtra(r)}
                        />
                      )}
                    </td>
                    {/* Atraso */}
                    <td className={clsx('px-2 py-1.5 font-mono text-xs', r.atrasoTotal > 0 ? 'text-orange-600 font-medium' : 'text-gray-400')}>
                      {r.atrasoTotal > 0 ? minutesToHHMM(r.atrasoTotal) : '—'}
                    </td>
                    {/* Estado — clicar alterna Validado ↔ Por rever */}
                    <td className="px-2 py-1.5">
                      <button
                        onClick={() => toggleEstado(r)}
                        title="Clicar para marcar como validado / por rever"
                        className="cursor-pointer"
                      >
                        <Badge variant={cfg.badge} size="sm">{cfg.label}</Badge>
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>

            {/* Totals footer — always visible, sums ALL filtered records */}
            {filtered.length > 0 && (
              <tfoot>
                <tr className="bg-gray-100 border-t-2 border-gray-300 font-semibold text-xs">
                  {/* Label spans: seleção + Emp Nº Nome Data Dia Tipo E1 S1 E2 S2 E3 S3 E4 S4 Pausa Almoço Efetivo = 18 cols */}
                  <td colSpan={18} className="px-3 py-2 text-right text-gray-600">
                    Totais — {filtered.length} registos
                  </td>
                  {/* Falta */}
                  <td className="px-2 py-2 font-mono text-red-700">
                    {minutesToHHMM(totals.falta)}
                  </td>
                  {/* Class. Falta */}
                  <td className="px-2 py-2" />
                  {/* Extra 1 — negativo quando D.H.Extra excede o disponível */}
                  <td className={`px-2 py-2 font-mono ${totals.extra1 < 0 ? 'text-red-700' : 'text-green-700'}`}>
                    {totals.extra1 < 0 ? `-${minutesToHHMM(-totals.extra1)}` : minutesToHHMM(totals.extra1)}
                  </td>
                  {/* Extra 2 — negativo quando D.H.Extra excede o disponível */}
                  <td className={`px-2 py-2 font-mono ${totals.extra2 < 0 ? 'text-red-700' : 'text-blue-700'}`}>
                    {totals.extra2 < 0 ? `-${minutesToHHMM(-totals.extra2)}` : minutesToHHMM(totals.extra2)}
                  </td>
                  {/* Banco + Atraso + Estado — empty */}
                  <td colSpan={3} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100">
            <p className="text-xs text-gray-500">
              A mostrar {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, filtered.length)} de {filtered.length}
            </p>
            <div className="flex gap-1">
              <Button size="xs" variant="secondary" onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0}>
                ←
              </Button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                const p = Math.max(0, Math.min(page - 2, totalPages - 5)) + i
                return (
                  <Button key={p} size="xs" variant={p === page ? 'primary' : 'secondary'} onClick={() => setPage(p)}>
                    {p + 1}
                  </Button>
                )
              })}
              <Button size="xs" variant="secondary" onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))} disabled={page === totalPages - 1}>
                →
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Dashboard de faltas por classificação */}
      {filtered.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">
            Resumo — {filtered.length} registos filtrados
          </h2>
          {/* 10 cards → 2 linhas × 5 colunas */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {DASH_ITEMS.map(item => {
              const mins = dashboard.byClassif[item.key] ?? 0
              const hasValue = mins > 0
              return (
                <div
                  key={item.key}
                  className={`rounded-xl p-3 border transition-colors ${
                    hasValue
                      ? `${item.border} ${item.bg}`
                      : 'border-gray-200 bg-white'
                  }`}
                >
                  <p className="text-xs font-medium text-gray-400 mb-1 truncate">{item.label}</p>
                  <p className={`text-base font-bold ${hasValue ? item.text : 'text-gray-300'}`}>
                    {item.isFerias ? formatFeriasDias(mins) : minutesToHHMM(mins)}
                  </p>
                  {item.isFerias && mins >= 480 && (
                    <p className="text-xs text-gray-400 mt-0.5">{minutesToHHMM(mins)} total</p>
                  )}
                </div>
              )
            })}

            {/* Atrasos */}
            {(() => {
              const hasValue = dashboard.atrasos > 0
              return (
                <div className={`rounded-xl p-3 border transition-colors ${hasValue ? 'border-orange-200 bg-orange-50' : 'border-gray-200 bg-white'}`}>
                  <p className="text-xs font-medium text-gray-400 mb-1">Atrasos</p>
                  <p className={`text-base font-bold ${hasValue ? 'text-orange-700' : 'text-gray-300'}`}>
                    {minutesToHHMM(dashboard.atrasos)}
                  </p>
                </div>
              )
            })()}

            {/* Extra 1 */}
            {(() => {
              const hasValue = totals.extra1 > 0
              return (
                <div className={`rounded-xl p-3 border transition-colors ${hasValue ? 'border-green-200 bg-green-50' : 'border-gray-200 bg-white'}`}>
                  <p className="text-xs font-medium text-gray-400 mb-1">Extra 1</p>
                  <p className={`text-base font-bold ${hasValue ? 'text-green-700' : 'text-gray-300'}`}>
                    {minutesToHHMM(totals.extra1)}
                  </p>
                </div>
              )
            })()}

            {/* Extra 2 */}
            {(() => {
              const hasValue = totals.extra2 > 0
              return (
                <div className={`rounded-xl p-3 border transition-colors ${hasValue ? 'border-blue-200 bg-blue-50' : 'border-gray-200 bg-white'}`}>
                  <p className="text-xs font-medium text-gray-400 mb-1">Extra 2</p>
                  <p className={`text-base font-bold ${hasValue ? 'text-blue-700' : 'text-gray-300'}`}>
                    {minutesToHHMM(totals.extra2)}
                  </p>
                </div>
              )
            })()}
          </div>
        </div>
      )}
    </div>
  )
}
