import { useParams, Link } from 'react-router-dom'
import { useLiveQuery } from '../db/localData'
import { db } from '../db/database'
import { calcularTotais, extraEfetivo } from '../calc/timeCalc'
import { minutesToHHMM, formatDatePT } from '../utils/timeUtils'
import { StatCard } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Empresa, EstadoRegisto } from '../types/enums'
import type { TimeRecord } from '../types/entities'
import { ArrowLeft, Clock, TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react'
import { clsx } from 'clsx'
import { useMemo } from 'react'

const ESTADO_CONFIG: Record<EstadoRegisto, { label: string; badge: 'green' | 'yellow' | 'red' | 'gray' }> = {
  [EstadoRegisto.Validado]: { label: 'Validado', badge: 'green' },
  [EstadoRegisto.PorRever]: { label: 'Por rever', badge: 'yellow' },
  [EstadoRegisto.Conflito]: { label: 'Conflito', badge: 'red' },
  [EstadoRegisto.Excluido]: { label: 'Excluído', badge: 'gray' },
}

export function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>()
  const empId = parseInt(id ?? '0')

  const employee = useLiveQuery(() => db.employees.get(empId), [empId])
  const records = useLiveQuery<TimeRecord[]>(
    () => db.timeRecords.where('employeeId').equals(empId).sortBy('data'),
    [empId],
  )

  const totais = useMemo(() => {
    if (!records) return null
    return calcularTotais(records)
  }, [records])

  if (!employee) {
    return (
      <div className="py-16 text-center text-gray-400">
        <p>Trabalhador não encontrado.</p>
        <Link to="/trabalhadores"><Button variant="secondary" size="sm" className="mt-4">← Voltar</Button></Link>
      </div>
    )
  }

  const getRowClass = (r: TimeRecord) => clsx(
    'border-b border-gray-100 hover:bg-gray-50',
    r.hasConflict && 'bg-red-50 border-l-2 border-l-red-400',
    !r.hasConflict && r.trabalhouMenosDe8h && r.estado !== EstadoRegisto.Excluido && 'bg-red-50',
    r.isEdited && !r.hasConflict && 'border-l-2 border-l-yellow-400',
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start gap-4">
        <Link to="/trabalhadores">
          <Button variant="ghost" size="sm" icon={<ArrowLeft />}></Button>
        </Link>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-gray-900">{employee.nome}</h1>
            <Badge variant={employee.empresa === Empresa.MaxLac ? 'blue' : employee.empresa === Empresa.Alumitermica ? 'purple' : 'yellow'}>
              {employee.empresa}
            </Badge>
            {!employee.ativo && <Badge variant="gray">Inativo</Badge>}
            {employee.comercial && <Badge variant="purple">Comercial</Badge>}
            {employee.bancoHoras && <Badge variant="green">Banco de horas</Badge>}
          </div>
          <p className="text-gray-500 text-sm mt-1">
            Nº {employee.numero} · {employee.departamento || 'Sem departamento'} · {records?.length ?? 0} dias
          </p>
          <p className="text-xs text-gray-400 mt-0.5 font-mono">
            Horário: {employee.horarioEntradaPrevisto} – {employee.horarioSaidaPrevisto}
            {' · '}Almoço: {employee.duracaoAlmocoPrevistaMin} min
            {' · '}Limiar extra: +{employee.limiarExtraMin} min
          </p>
        </div>
      </div>

      {/* Summary cards */}
      {totais && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <StatCard label="Efetivo" value={minutesToHHMM(totais.efetivoTotal)} icon={<Clock className="w-4 h-4" />} color="blue" />
          <StatCard label="Falta" value={minutesToHHMM(totais.faltaTotal)} icon={<TrendingDown className="w-4 h-4" />} color={totais.faltaTotal > 0 ? 'red' : 'gray'} />
          <StatCard label="Extra" value={minutesToHHMM(totais.extraTotal)} icon={<TrendingUp className="w-4 h-4" />} color={totais.extraTotal > 0 ? 'green' : 'gray'} />
          <StatCard label="1ª H. Extra" value={minutesToHHMM(totais.extraPrimeiraHoraTotal)} color={totais.extraPrimeiraHoraTotal > 0 ? 'green' : 'gray'} />
          <StatCard label="Horas extra +" value={minutesToHHMM(totais.extraRestantesTotal)} color={totais.extraRestantesTotal > 0 ? 'purple' : 'gray'} />
          <StatCard label="Dias < 8h" value={totais.diasMenosDe8h} color={totais.diasMenosDe8h > 0 ? 'red' : 'gray'} />
          <StatCard label="Atrasos" value={totais.diasComAtraso} icon={<AlertTriangle className="w-4 h-4" />} color={totais.diasComAtraso > 0 ? 'yellow' : 'gray'} />
        </div>
      )}

      {/* Daily records table */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100">
          <h3 className="text-sm font-semibold text-gray-700">Detalhe diário</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {[
                  'Data', 'Dia', 'Tipo Orig.', 'E1', 'S1', 'E2', 'S2', 'E3', 'S3',
                  'Efetivo', 'Falta', 'Extra', '1ª H.', 'Atr. M.', 'Atr. Alm.', 'Pausa M.',
                  'Estado',
                ].map(h => (
                  <th key={h} className="px-2.5 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(records ?? []).length === 0 ? (
                <tr>
                  <td colSpan={17} className="px-3 py-8 text-center text-gray-400">
                    Sem registos para este trabalhador.
                  </td>
                </tr>
              ) : (records ?? []).map(r => {
                const cfg = ESTADO_CONFIG[r.estado]
                const { extra1, total: extraTotal } = extraEfetivo(r)
                return (
                  <tr key={r.id} className={getRowClass(r)}>
                    <td className="px-2.5 py-2 font-mono text-xs whitespace-nowrap">{formatDatePT(r.data)}</td>
                    <td className="px-2.5 py-2 text-xs text-gray-500">{r.diaSemana?.slice(0,3)}</td>
                    <td className="px-2.5 py-2 text-xs">
                      {r.tipoOriginal && <Badge variant="gray" size="sm">{r.tipoOriginal}</Badge>}
                    </td>
                    <td className="px-2.5 py-2 font-mono text-xs">{r.E1 || '—'}</td>
                    <td className="px-2.5 py-2 font-mono text-xs">{r.S1 || '—'}</td>
                    <td className="px-2.5 py-2 font-mono text-xs">{r.E2 || '—'}</td>
                    <td className="px-2.5 py-2 font-mono text-xs">{r.S2 || '—'}</td>
                    <td className="px-2.5 py-2 font-mono text-xs">{r.E3 || '—'}</td>
                    <td className="px-2.5 py-2 font-mono text-xs">{r.S3 || '—'}</td>
                    <td className={clsx('px-2.5 py-2 font-mono text-xs font-medium', r.trabalhouMenosDe8h ? 'text-red-600' : 'text-gray-800')}>
                      {minutesToHHMM(r.efetivoCalculado || r.efetivoImportado)}
                    </td>
                    <td className={clsx('px-2.5 py-2 font-mono text-xs', r.faltaCalculada > 0 ? 'text-red-600 font-medium' : 'text-gray-400')}>
                      {r.faltaCalculada > 0 ? minutesToHHMM(r.faltaCalculada) : '—'}
                    </td>
                    <td className={clsx('px-2.5 py-2 font-mono text-xs', extraTotal > 0 ? 'text-blue-600 font-medium' : 'text-gray-400')}>
                      {extraTotal > 0 ? minutesToHHMM(extraTotal) : '—'}
                    </td>
                    <td className={clsx('px-2.5 py-2 font-mono text-xs', extra1 > 0 ? 'text-blue-500' : 'text-gray-400')}>
                      {extra1 > 0 ? minutesToHHMM(extra1) : '—'}
                    </td>
                    <td className={clsx('px-2.5 py-2 font-mono text-xs', r.atrasoManha > 0 ? 'text-orange-600 font-medium' : 'text-gray-400')}>
                      {r.atrasoManha > 0 ? minutesToHHMM(r.atrasoManha) : '—'}
                    </td>
                    <td className={clsx('px-2.5 py-2 font-mono text-xs', r.atrasoAlmoco > 0 ? 'text-orange-600 font-medium' : 'text-gray-400')}>
                      {r.atrasoAlmoco > 0 ? minutesToHHMM(r.atrasoAlmoco) : '—'}
                    </td>
                    <td className={clsx('px-2.5 py-2 font-mono text-xs', r.excessoPausaManha > 0 ? 'text-yellow-600' : 'text-gray-400')}>
                      {r.pausaManhaReal > 0 ? minutesToHHMM(r.pausaManhaReal) : '—'}
                      {r.excessoPausaManha > 0 && <span className="text-yellow-500"> (+{minutesToHHMM(r.excessoPausaManha)})</span>}
                    </td>
                    <td className="px-2.5 py-2">
                      <Badge variant={cfg.badge} size="sm">{cfg.label}</Badge>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
