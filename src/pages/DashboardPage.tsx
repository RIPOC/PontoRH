import { useMemo } from 'react'
import { useLiveQuery } from '../db/localData'
import { Link } from 'react-router-dom'
import { db } from '../db/database'
import { calcularTotais } from '../calc/timeCalc'
import { minutesToHHMM, formatDatePT } from '../utils/timeUtils'
import { StatCard } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Empresa } from '../types/enums'
import type { Employee, TimeRecord } from '../types/entities'
import { Clock, Users, AlertTriangle, Upload, TrendingUp, TrendingDown } from 'lucide-react'
import { clsx } from 'clsx'

export function DashboardPage() {
  const allRecords = useLiveQuery(() => db.timeRecords.toArray(), [])
  const employees = useLiveQuery(() => db.employees.where('ativo').equals(1).toArray(), [])
  const batches = useLiveQuery(() => db.batches.orderBy('dataImportacao').reverse().limit(5).toArray(), [])
  const alertCount = useLiveQuery(() => db.alerts.where('resolvido').equals(0).count(), [])

  const employeeMap = useMemo(() => {
    const m = new Map<number, Employee>()
    employees?.forEach(e => { if (e.id) m.set(e.id, e) })
    return m
  }, [employees])

  const totais = useMemo(() => {
    if (!allRecords) return null
    return calcularTotais(allRecords)
  }, [allRecords])

  const resumoPorTrabalhador = useMemo(() => {
    if (!allRecords || !employees) return []
    const grouped = new Map<number, TimeRecord[]>()
    for (const r of allRecords) {
      if (!grouped.has(r.employeeId)) grouped.set(r.employeeId, [])
      grouped.get(r.employeeId)!.push(r)
    }
    return Array.from(grouped.entries())
      .map(([empId, records]) => {
        const emp = employeeMap.get(empId)
        if (!emp) return null
        const t = calcularTotais(records)
        return { emp, records, totais: t }
      })
      .filter(Boolean)
      .sort((a, b) => (a!.emp.nome > b!.emp.nome ? 1 : -1)) as Array<{
        emp: Employee
        records: TimeRecord[]
        totais: ReturnType<typeof calcularTotais>
      }>
  }, [allRecords, employees, employeeMap])

  const hasData = (allRecords?.length ?? 0) > 0

  if (!hasData) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="w-20 h-20 bg-blue-50 rounded-2xl flex items-center justify-center mb-5">
          <Clock className="w-10 h-10 text-blue-400" />
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">Bem-vindo ao PontoRH</h2>
        <p className="text-gray-500 max-w-sm mb-6">
          Comece por importar um ficheiro de picagens para processar o período mensal de salários.
        </p>
        <Link to="/importar">
          <Button variant="primary" size="lg" icon={<Upload />}>
            Importar Ficheiro
          </Button>
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-500 text-sm mt-0.5">
            {allRecords?.length ?? 0} registos · {employees?.length ?? 0} trabalhadores
          </p>
        </div>
        <Link to="/importar">
          <Button variant="secondary" size="sm" icon={<Upload />}>Importar</Button>
        </Link>
      </div>

      {/* Stat cards */}
      {totais && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <StatCard
            label="Horas efetivas"
            value={minutesToHHMM(totais.efetivoTotal)}
            icon={<Clock className="w-4 h-4" />}
            color="blue"
          />
          <StatCard
            label="Horas em falta"
            value={minutesToHHMM(totais.faltaTotal)}
            icon={<TrendingDown className="w-4 h-4" />}
            color={totais.faltaTotal > 0 ? 'red' : 'gray'}
          />
          <StatCard
            label="Horas extra"
            value={minutesToHHMM(totais.extraTotal)}
            sub={totais.extraRestantesTotal > 0 ? `+${minutesToHHMM(totais.extraRestantesTotal)} acima 1ª h` : undefined}
            icon={<TrendingUp className="w-4 h-4" />}
            color={totais.extraTotal > 0 ? 'green' : 'gray'}
          />
          <StatCard
            label="Dias < 8h"
            value={totais.diasMenosDe8h}
            icon={<AlertTriangle className="w-4 h-4" />}
            color={totais.diasMenosDe8h > 0 ? 'red' : 'gray'}
          />
          <StatCard
            label="Alertas ativos"
            value={alertCount ?? 0}
            icon={<AlertTriangle className="w-4 h-4" />}
            color={alertCount && alertCount > 0 ? 'yellow' : 'gray'}
          />
          <StatCard
            label="Trabalhadores"
            value={employees?.length ?? 0}
            icon={<Users className="w-4 h-4" />}
            color="purple"
          />
        </div>
      )}

      {/* Lotes recentes */}
      {batches && batches.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm">
          <div className="px-4 py-3 border-b border-gray-100">
            <h3 className="text-sm font-semibold text-gray-700">Últimas importações</h3>
          </div>
          <div className="divide-y divide-gray-50">
            {batches.map(b => (
              <div key={b.id} className="flex items-center gap-4 px-4 py-3 hover:bg-gray-50">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{b.nomeFicheiro}</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {b.empresa} · {formatDatePT(b.periodoInicio)} a {formatDatePT(b.periodoFim)}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs text-gray-500">{b.totalRegistos} registos</span>
                  {b.totalConflitos > 0 && (
                    <Badge variant="red" size="sm">{b.totalConflitos} conflitos</Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Resumo por trabalhador */}
      {resumoPorTrabalhador.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-700">Resumo por Trabalhador</h3>
            <Link to="/picagens" className="text-xs text-blue-600 hover:underline">Ver tudo →</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  {['Empresa', 'Nº', 'Nome', 'Depto', 'Efetivo', 'Falta', 'Extra', '1ª H. Extra', 'Dias <8h', 'Alertas'].map(h => (
                    <th key={h} className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {resumoPorTrabalhador.map(({ emp, totais: t }) => (
                  <tr key={emp.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2">
                      <Badge
                        variant={emp.empresa === Empresa.MaxLac ? 'blue' : emp.empresa === Empresa.Alumitermica ? 'purple' : 'gray'}
                        size="sm"
                      >
                        {emp.empresa === Empresa.MaxLac ? 'ML' : emp.empresa === Empresa.Alumitermica ? 'AT' : '?'}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 font-mono text-xs text-gray-500">{emp.numero}</td>
                    <td className="px-3 py-2 font-medium text-gray-900 whitespace-nowrap">
                      <Link to={`/trabalhadores/${emp.id}`} className="hover:text-blue-600">{emp.nome}</Link>
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-500">{emp.departamento}</td>
                    <td className="px-3 py-2 font-mono text-xs font-medium">{minutesToHHMM(t.efetivoTotal)}</td>
                    <td className={clsx('px-3 py-2 font-mono text-xs', t.faltaTotal > 0 ? 'text-red-600 font-medium' : 'text-gray-400')}>
                      {t.faltaTotal > 0 ? minutesToHHMM(t.faltaTotal) : '—'}
                    </td>
                    <td className={clsx('px-3 py-2 font-mono text-xs', t.extraTotal > 0 ? 'text-blue-600 font-medium' : 'text-gray-400')}>
                      {t.extraTotal > 0 ? minutesToHHMM(t.extraTotal) : '—'}
                    </td>
                    <td className={clsx('px-3 py-2 font-mono text-xs', t.extraPrimeiraHoraTotal > 0 ? 'text-blue-500' : 'text-gray-400')}>
                      {t.extraPrimeiraHoraTotal > 0 ? minutesToHHMM(t.extraPrimeiraHoraTotal) : '—'}
                    </td>
                    <td className={clsx('px-3 py-2 text-xs text-center', t.diasMenosDe8h > 0 ? 'text-red-600 font-medium' : 'text-gray-400')}>
                      {t.diasMenosDe8h || '—'}
                    </td>
                    <td className="px-3 py-2">
                      {(t.diasComConflito > 0 || t.diasComAtraso > 0) && (
                        <div className="flex gap-1">
                          {t.diasComConflito > 0 && <Badge variant="red" size="sm">{t.diasComConflito}</Badge>}
                          {t.diasComAtraso > 0 && <Badge variant="orange" size="sm">{t.diasComAtraso}</Badge>}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
