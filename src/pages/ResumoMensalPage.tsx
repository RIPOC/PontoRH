import { useState, useMemo, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from '../db/localData'
import { ChevronLeft, Printer } from 'lucide-react'
import { db } from '../db/database'
import { useAppStore } from '../store/appStore'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { ClassificacaoFalta, Empresa } from '../types/enums'
import { minutesToHHMM, minutesToSignedHHMM, formatDatePT } from '../utils/timeUtils'
import { extraEfetivo } from '../calc/timeCalc'
import { resumoPeriodo, type ResumoPeriodoBanco } from '../calc/bancoHoras'
import type { TimeRecord, Employee, BancoMovimento } from '../types/entities'

// ─── helpers ──────────────────────────────────────────────────────────────────

function hm(min: number): string {
  return min > 0 ? minutesToHHMM(min) : '—'
}

// Formata dias de férias usando o contador real (não dividir por 480).
// Suporta meios dias (ex. 2.5d), que contam 0.5 cada.
function feriasFmt(dias: number, minExtra: number): string {
  if (dias === 0) return '—'
  const d = Number.isInteger(dias) ? `${dias}` : dias.toFixed(1)
  if (minExtra === 0) return `${d}d`
  return `${d}d +${minutesToHHMM(minExtra)}`
}

// Primeiro e último nome
function shortName(full: string): string {
  const parts = full.trim().split(/\s+/)
  if (parts.length <= 2) return full
  return `${parts[0]} ${parts[parts.length - 1]}`
}

// Extrai o dia do mês de "YYYY-MM-DD"
function dayOfMonth(isoDate: string): number {
  return parseInt(isoDate.slice(8), 10)
}

// ─── types ────────────────────────────────────────────────────────────────────

// min = minutos totais, dias = nº de registos.
// datas = um dia por registo: dia completo (faltou o dia todo) mostra-se só
// pelo número do dia, como sempre; dia parcial mostra a data completa e as
// horas em falta desse dia, porque aí o número muda de dia para dia e a data
// simples ficava ambígua quando o período atravessa meses (ex: "31, 3").
interface CS { min: number; dias: number; datas: Array<{ data: string; min: number; diaCompleto: boolean }> }

interface EmpSummary {
  emp:           Employee
  ferias:        CS
  justPaga:      CS
  justNaoPaga:   CS
  injustificada: CS
  formacao:      CS
  extra1:        number
  extra2:        number
  banco:         ResumoPeriodoBanco
}

function emptyCS(): CS { return { min: 0, dias: 0, datas: [] } }

// Conta sempre o dia (mesmo faltaCalculada = 0, ex: formação em sala).
// diaCompleto: o dia falta na totalidade (min >= horas normais desse dia).
function addCS(cs: CS, min: number, data: string, diaCompleto: boolean, peso = 1): CS {
  return { min: cs.min + min, dias: cs.dias + peso, datas: [...cs.datas, { data, min, diaCompleto }] }
}

// Dia completo → só o número do dia, como sempre ("31"). Dia parcial → data
// completa com as horas desse dia ("31/07/2026 (04:00)"), porque aí o valor
// varia de dia para dia e a data simples ficava ambígua entre meses.
function formatDayList(datas: Array<{ data: string; min: number; diaCompleto: boolean }>): string {
  return datas
    .map(d => d.diaCompleto ? String(dayOfMonth(d.data)) : `${formatDatePT(d.data)} (${minutesToHHMM(d.min)})`)
    .join(', ')
}

// ─── component ────────────────────────────────────────────────────────────────

export function ResumoMensalPage() {
  const [empresa, setEmpresa] = useState<string>('all')
  // Lote de análise selecionado (id do lote importado, em string)
  const [loteSel, setLoteSel] = useState<string>('')

  const { settings } = useAppStore()
  const feriadosSet = useMemo(() => new Set(settings.feriados), [settings.feriados])

  const allRecords = useLiveQuery(() => db.timeRecords.orderBy('data').toArray(), [])
  const employees  = useLiveQuery(() => db.employees.toArray(), [])
  const batches    = useLiveQuery(() => db.batches.orderBy('periodoInicio').reverse().toArray(), [])
  const movimentos = useLiveQuery(() => db.bancoMovimentos.toArray(), [])

  // Lotes importados, cada um com rótulo próprio (mais recente primeiro).
  // Dois lotes com o mesmo período são distinguidos pelo ficheiro/importação.
  const lotes = useMemo(() => {
    const validos = (batches ?? [])
      .filter(b => b.id != null && b.periodoInicio && b.periodoFim)
      .sort((a, b) =>
        b.periodoInicio.localeCompare(a.periodoInicio) ||
        (b.dataImportacao ?? '').localeCompare(a.dataImportacao ?? ''))

    // Quantos lotes partilham o mesmo período (para decidir se é preciso distinguir)
    const contaPeriodo = new Map<string, number>()
    validos.forEach(b => {
      const k = `${b.periodoInicio}|${b.periodoFim}`
      contaPeriodo.set(k, (contaPeriodo.get(k) ?? 0) + 1)
    })

    return validos.map(b => {
      const empresaNome = b.empresa === Empresa.MaxLac ? 'MaxLac' : 'Alumitérmica'
      const periodo = `${formatDatePT(b.periodoInicio)} — ${formatDatePT(b.periodoFim)}`
      const duplicado = (contaPeriodo.get(`${b.periodoInicio}|${b.periodoFim}`) ?? 0) > 1
      const label = duplicado
        ? `${periodo} · ${empresaNome} · ${b.nomeFicheiro}`
        : `${periodo} · ${empresaNome}`
      return { id: b.id!, inicio: b.periodoInicio, fim: b.periodoFim, label }
    })
  }, [batches])

  // Seleciona automaticamente o lote mais recente assim que os lotes carregam
  useEffect(() => {
    if (!loteSel && lotes.length > 0) {
      setLoteSel(String(lotes[0].id))
    }
  }, [lotes, loteSel])

  const { inicio, fim, batchId } = useMemo(() => {
    const id = Number(loteSel)
    const lote = lotes.find(l => l.id === id)
    return { inicio: lote?.inicio ?? '', fim: lote?.fim ?? '', batchId: lote ? id : null }
  }, [loteSel, lotes])

  const employeeMap = useMemo(() => {
    const map = new Map<number, Employee>()
    employees?.forEach(e => { if (e.id) map.set(e.id, e) })
    return map
  }, [employees])

  const summaries = useMemo((): EmpSummary[] => {
    if (!allRecords || !employees || !inicio || !fim) return []

    function isNonWork(r: TimeRecord): boolean {
      const d = r.diaSemana?.toLowerCase()
      const t = r.tipoOriginal?.toLowerCase()
      return d === 'sábado' || d === 'sabado' || d === 'domingo'
        || t === 'folga' || t === 'feriado'
        || feriadosSet.has(r.data)
    }

    const filtered = allRecords.filter(r => {
      if (batchId != null && r.batchId !== batchId) return false
      if (r.data < inicio || r.data > fim) return false
      const emp = r.employeeId ? employeeMap.get(r.employeeId) : null
      if (!emp || !emp.ativo) return false
      if (empresa !== 'all' && emp.empresa !== empresa) return false
      return true
    })

    const byEmp = new Map<number, { emp: Employee; records: TimeRecord[] }>()
    for (const r of filtered) {
      if (!r.employeeId) continue
      const emp = employeeMap.get(r.employeeId)
      if (!emp?.id) continue
      if (!byEmp.has(emp.id)) byEmp.set(emp.id, { emp, records: [] })
      byEmp.get(emp.id)!.records.push(r)
    }

    const result: EmpSummary[] = []
    for (const { emp, records } of byEmp.values()) {
      const movsEmp = (movimentos ?? []).filter((m: BancoMovimento) => m.employeeId === emp.id)
      const s: EmpSummary = {
        emp,
        ferias: emptyCS(), justPaga: emptyCS(), justNaoPaga: emptyCS(),
        injustificada: emptyCS(), formacao: emptyCS(),
        extra1: 0, extra2: 0,
        banco: resumoPeriodo(movsEmp, inicio, fim),
      }
      for (const r of records) {
        const nonWork = isNonWork(r)
        // Férias: classificação explícita OU tipo (RH/original) do ficheiro importado
        const isFeriasRecord = r.classificacaoFalta != null
          ? r.classificacaoFalta === ClassificacaoFalta.Ferias
          : (r.tipoRH?.toLowerCase() === 'férias' || r.tipoOriginal?.toLowerCase() === 'férias')
        // Classificação efetiva. Sem classificação manual, em dia útil:
        // Comercial (funcionário) > Injustificada (falta real). Comercial não conta como falta.
        let effectiveClassif: ClassificacaoFalta
        if (isFeriasRecord) {
          effectiveClassif = ClassificacaoFalta.Ferias
        } else if (r.classificacaoFalta != null) {
          effectiveClassif = r.classificacaoFalta
        } else if (nonWork) {
          effectiveClassif = ClassificacaoFalta.NaoAplicavel
        } else if (emp.comercial) {
          effectiveClassif = ClassificacaoFalta.Comercial
        } else if (r.faltaCalculada > 0) {
          effectiveClassif = ClassificacaoFalta.Injustificada
        } else {
          effectiveClassif = ClassificacaoFalta.NaoAplicavel
        }

        // Férias conta sempre, mesmo que o dia seja feriado/folga/fim-de-semana
        if (effectiveClassif === ClassificacaoFalta.Ferias) {
          // Dia completo, ou meio dia quando marcado como tal (conta 0.5 e metade das horas)
          const feriasMin = r.feriasMeioDia ? Math.round(r.horasNormaisDia / 2) : r.horasNormaisDia
          s.ferias = addCS(s.ferias, feriasMin, r.data, !r.feriasMeioDia, r.feriasMeioDia ? 0.5 : 1)
        } else if (!nonWork && effectiveClassif !== ClassificacaoFalta.NaoAplicavel) {
          const falta = r.faltaManualMin ?? r.faltaCalculada
          const diaCompleto = falta >= r.horasNormaisDia
          switch (effectiveClassif) {
            case ClassificacaoFalta.JustificadaPaga:    s.justPaga      = addCS(s.justPaga, falta, r.data, diaCompleto);      break
            case ClassificacaoFalta.JustificadaNaoPaga: s.justNaoPaga   = addCS(s.justNaoPaga, falta, r.data, diaCompleto);   break
            case ClassificacaoFalta.Injustificada:      s.injustificada = addCS(s.injustificada, falta, r.data, diaCompleto); break
            case ClassificacaoFalta.Formacao:           s.formacao      = addCS(s.formacao, falta, r.data, diaCompleto);      break
          }
        }

        // Horas extra: só dias úteis
        if (!nonWork) {
          const { extra1, extra2 } = extraEfetivo(r)
          s.extra1 += extra1
          s.extra2 += extra2
        }
      }
      result.push(s)
    }

    return result.sort((a, b) => a.emp.nome.localeCompare(b.emp.nome, 'pt'))
  }, [allRecords, employees, employeeMap, empresa, inicio, fim, batchId, feriadosSet, movimentos])

  // Só mostra as colunas do banco se houver algum movimento no período
  const temBanco = useMemo(
    () => summaries.some(s => s.banco.entradas > 0 || s.banco.saidas > 0 || s.banco.saldoFinal !== 0),
    [summaries],
  )

  const mesLabel = useMemo(() => {
    if (!inicio || !fim) return '—'
    return `${formatDatePT(inicio)} a ${formatDatePT(fim)}`
  }, [inicio, fim])

  const empresaLabel = empresa === 'all' ? 'Todas as empresas'
    : empresa === Empresa.MaxLac ? 'MaxLac' : 'Alumitérmica'

  // ─── cell helpers ──────────────────────────────────────────────────────────

  function FaltaCell({ cs, color, className = '' }: { cs: CS; color: string; className?: string }) {
    if (cs.dias === 0) {
      return <td className={`px-2 py-2 text-center text-gray-300 text-xs ${className}`}>—</td>
    }
    return (
      <td className={`px-2 py-2 text-center text-xs ${color} ${className}`}>
        <span className="font-mono font-semibold">{cs.dias}d</span>
        {cs.min > 0 && (
          <span className="text-gray-400 font-normal ml-1">({minutesToHHMM(cs.min)})</span>
        )}
        {cs.datas.length > 0 && (
          <span className="day-list text-gray-400 font-normal ml-1">({formatDayList(cs.datas)})</span>
        )}
      </td>
    )
  }

  function NumCell({ min, color }: { min: number; color: string }) {
    return (
      <td className={`px-2 py-2 text-center font-mono text-xs whitespace-nowrap ${min > 0 ? color + ' font-semibold' : 'text-gray-300'}`}>
        {hm(min)}
      </td>
    )
  }

  // ─── render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-5">
      {/* Print CSS */}
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 8mm; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }

          #resumo-print { font-size: 8pt; font-family: Arial, sans-serif; }
          #resumo-print table { width: 100%; border-collapse: collapse; table-layout: fixed; }

          /* Nome menor, férias e faltas mais largas */
          #resumo-print col.col-nome   { width: 13%; }
          #resumo-print col.col-ferias { width: 16%; }
          #resumo-print col.col-falta  { width: 14%; }
          #resumo-print col.col-formac { width: 12%; }
          #resumo-print col.col-extra  { width: 9%;  }

          #resumo-print th,
          #resumo-print td {
            border: 0.3pt solid #d1d5db;
            padding: 2.5pt 3pt;
            text-align: center;
            vertical-align: top;
          }
          #resumo-print th:first-child,
          #resumo-print td:first-child { text-align: left; }

          #resumo-print thead tr:first-child th { font-size: 7.5pt; font-weight: 700; padding: 3pt 3pt; }
          #resumo-print thead tr:nth-child(2) th { font-size: 7pt; color: #374151; }

          #resumo-print .day-list {
            font-size: 6pt !important;
            color: #6b7280 !important;
            word-break: break-word;
          }
          #resumo-print tbody tr:nth-child(even) { background-color: #f3f4f6 !important; }
          #resumo-print tbody tr:nth-child(odd)  { background-color: #ffffff !important; }
        }
      `}</style>

      {/* Header — hidden on print */}
      <div className="flex items-start justify-between print:hidden">
        <div>
          <Link to="/listagens" className="text-xs text-blue-600 hover:underline flex items-center gap-1 mb-1">
            <ChevronLeft className="w-3 h-3" /> Listagens
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">Resumo Mensal</h1>
          <p className="text-gray-500 text-sm mt-0.5">Férias, faltas, formação e extras por trabalhador</p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={<Printer className="w-4 h-4" />}
          onClick={() => window.print()}
        >
          Imprimir / PDF
        </Button>
      </div>

      {/* Filters — hidden on print */}
      <Card className="print:hidden">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Empresa</label>
            <select
              value={empresa}
              onChange={e => setEmpresa(e.target.value)}
              className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">Todas as empresas</option>
              <option value={Empresa.MaxLac}>MaxLac</option>
              <option value={Empresa.Alumitermica}>Alumitérmica</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Lote de análise</label>
            <select
              value={loteSel}
              onChange={e => setLoteSel(e.target.value)}
              className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {lotes.length === 0 && <option value="">Sem lotes importados</option>}
              {lotes.map(l => (
                <option key={l.id} value={String(l.id)}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-gray-400 pb-1.5">
            {summaries.length} trabalhador{summaries.length !== 1 ? 'es' : ''}
          </p>
        </div>
      </Card>

      {/* Print-only header */}
      <div className="hidden print:block">
        <h2 className="text-base font-bold text-gray-900">Resumo Mensal — {empresaLabel}</h2>
        <p className="text-xs text-gray-600 capitalize mb-2">{mesLabel} · {summaries.length} trabalhadores</p>
      </div>

      {/* Report table */}
      <Card padding={false}>
        <div id="resumo-print" className="overflow-x-auto">
          <table className="w-full text-xs">
            <colgroup>
              <col className="col-nome" />
              <col className="col-ferias" />
              <col className="col-falta" />
              <col className="col-falta" />
              <col className="col-falta" />
              <col className="col-formac" />
              <col className="col-extra" />
              <col className="col-extra" />
              {temBanco && (
                <>
                  <col className="col-extra" />
                  <col className="col-extra" />
                  <col className="col-extra" />
                </>
              )}
            </colgroup>

            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th rowSpan={2} className="px-3 py-2 text-left text-xs font-semibold text-gray-700 border-r border-gray-200 min-w-[120px] align-bottom">
                  Nome
                </th>
                <th colSpan={1} className="px-2 py-1.5 text-center text-xs font-semibold text-green-700 border-r border-b border-gray-200 bg-green-50">
                  Férias
                </th>
                <th colSpan={3} className="px-2 py-1.5 text-center text-xs font-semibold text-red-700 border-r border-b border-gray-200 bg-red-50">
                  Faltas
                </th>
                <th colSpan={1} className="px-2 py-1.5 text-center text-xs font-semibold text-purple-700 border-r border-b border-gray-200 bg-purple-50">
                  Formação
                </th>
                <th colSpan={2} className={`px-2 py-1.5 text-center text-xs font-semibold text-blue-700 border-b border-gray-200 bg-blue-50 ${temBanco ? 'border-r' : ''}`}>
                  Horas Extra
                </th>
                {temBanco && (
                  <th colSpan={3} className="px-2 py-1.5 text-center text-xs font-semibold text-emerald-700 border-b border-gray-200 bg-emerald-50">
                    Banco de Horas
                  </th>
                )}
              </tr>
              <tr className="bg-gray-50 border-b-2 border-gray-200 text-gray-500">
                <th className="px-2 py-1.5 text-center font-medium whitespace-nowrap border-r border-gray-200 bg-green-50/60">Dias gozados</th>
                <th className="px-2 py-1.5 text-center font-medium whitespace-nowrap bg-red-50/40">Just. Paga</th>
                <th className="px-2 py-1.5 text-center font-medium whitespace-nowrap bg-red-50/40">Just. N.Paga</th>
                <th className="px-2 py-1.5 text-center font-medium whitespace-nowrap border-r border-gray-200 bg-red-50/40">Injustificada</th>
                <th className="px-2 py-1.5 text-center font-medium whitespace-nowrap border-r border-gray-200 bg-purple-50/40">Horas</th>
                <th className="px-2 py-1.5 text-center font-medium whitespace-nowrap bg-blue-50/40">Extra 1</th>
                <th className={`px-2 py-1.5 text-center font-medium whitespace-nowrap bg-blue-50/40 ${temBanco ? 'border-r border-gray-200' : ''}`}>Extra 2</th>
                {temBanco && (
                  <>
                    <th className="px-2 py-1.5 text-center font-medium whitespace-nowrap bg-emerald-50/40">Entradas</th>
                    <th className="px-2 py-1.5 text-center font-medium whitespace-nowrap bg-emerald-50/40">Saídas</th>
                    <th className="px-2 py-1.5 text-center font-medium whitespace-nowrap bg-emerald-50/40">Saldo</th>
                  </>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {summaries.length === 0 ? (
                <tr>
                  <td colSpan={temBanco ? 11 : 8} className="px-4 py-12 text-center text-gray-400">
                    Sem dados para os filtros seleccionados.
                  </td>
                </tr>
              ) : summaries.map((s, i) => (
                <tr key={s.emp.id} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50/60'}>
                  {/* Nome */}
                  <td className="px-2 py-2 border-r border-gray-100 whitespace-nowrap">
                    <span className="font-semibold text-gray-900">{shortName(s.emp.nome)}</span>
                    <span className="ml-1 text-gray-400 text-xs">{s.emp.numero}</span>
                  </td>
                  {/* Férias — minExtra = minutos além de dias completos de 480 min */}
                  <td className="px-2 py-2 text-center border-r border-gray-100 text-green-700">
                    {s.ferias.dias > 0 ? (
                      <>
                        <span className="font-mono font-semibold">
                          {feriasFmt(s.ferias.dias, Math.max(0, s.ferias.min - s.ferias.dias * 480))}
                        </span>
                        {s.ferias.datas.length > 0 && (
                          <span className="day-list text-gray-400 font-normal ml-1">({formatDayList(s.ferias.datas)})</span>
                        )}
                      </>
                    ) : <span className="text-gray-300">—</span>}
                  </td>
                  {/* Faltas */}
                  <FaltaCell cs={s.justPaga}      color="text-red-600" />
                  <FaltaCell cs={s.justNaoPaga}   color="text-red-600" />
                  <FaltaCell cs={s.injustificada} color="text-red-700"    className="border-r border-gray-100" />
                  {/* Formação */}
                  <FaltaCell cs={s.formacao}      color="text-purple-700" className="border-r border-gray-100" />
                  {/* Extras */}
                  <NumCell min={s.extra1} color="text-blue-700" />
                  <NumCell min={s.extra2} color="text-blue-800" />
                  {/* Banco de horas */}
                  {temBanco && (
                    <>
                      <td className={`px-2 py-2 text-center font-mono text-xs whitespace-nowrap ${s.banco.entradas > 0 ? 'text-green-700 font-semibold' : 'text-gray-300'}`}>
                        {s.banco.entradas > 0 ? `+${minutesToHHMM(s.banco.entradas)}` : '—'}
                      </td>
                      <td className={`px-2 py-2 text-center font-mono text-xs whitespace-nowrap ${s.banco.saidas > 0 ? 'text-blue-700 font-semibold' : 'text-gray-300'}`}>
                        {s.banco.saidas > 0 ? `−${minutesToHHMM(s.banco.saidas)}` : '—'}
                      </td>
                      <td className={`px-2 py-2 text-center font-mono text-xs whitespace-nowrap font-semibold ${s.banco.saldoFinal < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                        {minutesToSignedHHMM(s.banco.saldoFinal)}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
