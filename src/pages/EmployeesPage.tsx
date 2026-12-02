import { useState } from 'react'
import { useLiveQuery } from '../db/localData'
import { Link } from 'react-router-dom'
import { db } from '../db/database'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { EmployeeModal } from '../components/employees/EmployeeModal'
import { Empresa } from '../types/enums'
import type { Employee } from '../types/entities'
import { Search, Pencil, Copy, UserPlus } from 'lucide-react'
import { useEmployees } from '../hooks/useEmployees'

type FilterAtivo = 'all' | 'ativo' | 'inativo'

// Rascunho de um trabalhador novo (sem id). O formulário completa o horário com
// o da empresa escolhida e só grava quando se carrega em "Criar trabalhador".
function novoTrabalhador(): Employee {
  const agora = new Date().toISOString()
  return {
    numero: '',
    nome: '',
    empresa: Empresa.MaxLac,
    departamento: '',
    ativo: true,
    comercial: false,
    bancoHoras: false,
    horarioPorConfigurar: false,
    horasNormaisDia: 480,
    horarioEntradaPrevisto: '08:00',
    horarioSaidaPrevisto: '17:00',
    duracaoAlmocoPrevistaMin: 60,
    horarioInicioAlmocoPrevisto: '12:00',
    horarioFimAlmocoPrevisto: '13:00',
    toleranciaEntradaMin: 5,
    toleranciaRegressoAlmocoMin: 5,
    pausaManhaPermitidaMin: 15,
    limiarExtraMin: 15,
    observacoes: '',
    primeiraVezVisto: agora.slice(0, 10),
    ultimaAtualizacao: agora,
  }
}

export function EmployeesPage() {
  const [search, setSearch] = useState('')
  const [filterEmpresa, setFilterEmpresa] = useState('all')
  const [filterAtivo, setFilterAtivo] = useState<FilterAtivo>('all')
  const [filterHorario, setFilterHorario] = useState(false)
  const [editEmployee, setEditEmployee] = useState<Employee | null>(null)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [copySource, setCopySource] = useState<number | null>(null)

  const { copySchedule, saving } = useEmployees()
  const employees = useLiveQuery(() => db.employees.orderBy('nome').toArray(), [])

  const filtered = (employees ?? []).filter(e => {
    if (filterEmpresa !== 'all' && e.empresa !== filterEmpresa) return false
    if (filterAtivo === 'ativo' && !e.ativo) return false
    if (filterAtivo === 'inativo' && e.ativo) return false
    if (filterHorario && !e.horarioPorConfigurar) return false
    if (search) {
      const q = search.toLowerCase()
      if (!e.nome.toLowerCase().includes(q) && !e.numero.toLowerCase().includes(q)) return false
    }
    return true
  })

  const semEmpresa = filtered.filter(e => e.empresa === Empresa.Desconhecida)

  function toggleSelect(id: number) {
    setSelected(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  async function handleCopySchedule() {
    if (!copySource || selected.size === 0) return
    const targetIds = [...selected].filter(id => id !== copySource)
    if (targetIds.length > 0) {
      await copySchedule(copySource, targetIds)
    }
    setSelected(new Set())
    setCopySource(null)
  }

  const empresaBadge = (emp: Empresa) =>
    emp === Empresa.MaxLac ? 'blue' : emp === Empresa.Alumitermica ? 'purple' : 'yellow'

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Trabalhadores</h1>
          <p className="text-gray-500 text-sm mt-0.5">{filtered.length} trabalhadores</p>
        </div>
        <Button
          variant="primary"
          icon={<UserPlus className="w-4 h-4" />}
          onClick={() => setEditEmployee(novoTrabalhador())}
        >
          Novo trabalhador
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Pesquisar nome ou número…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          value={filterEmpresa}
          onChange={e => setFilterEmpresa(e.target.value)}
          className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="all">Todas as empresas</option>
          <option value={Empresa.MaxLac}>MaxLac</option>
          <option value={Empresa.Alumitermica}>Alumitérmica</option>
          <option value={Empresa.Desconhecida}>Por classificar</option>
        </select>
        <select
          value={filterAtivo}
          onChange={e => setFilterAtivo(e.target.value as FilterAtivo)}
          className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="all">Ativos e inativos</option>
          <option value="ativo">Apenas ativos</option>
          <option value="inativo">Apenas inativos</option>
        </select>
        <button
          onClick={() => setFilterHorario(v => !v)}
          className={`px-3 py-1.5 text-sm rounded-lg border transition-colors ${
            filterHorario
              ? 'bg-orange-100 border-orange-300 text-orange-700'
              : 'border-gray-300 text-gray-600 hover:bg-gray-50'
          }`}
        >
          Horário por configurar
        </button>
      </div>

      {/* Sem empresa */}
      {semEmpresa.length > 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
          <p className="text-sm font-medium text-yellow-800 mb-3">
            {semEmpresa.length} trabalhador(es) sem empresa atribuída — clique para classificar ou editar
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {semEmpresa.map(e => (
              <div key={e.id} className="flex items-center gap-3 bg-white rounded-lg p-3 border border-yellow-200">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{e.nome}</p>
                  <p className="text-xs text-gray-400">{e.numero}</p>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => e.id && db.employees.update(e.id, { empresa: Empresa.MaxLac })}
                    className="px-2 py-1 text-xs font-medium rounded border border-blue-300 text-blue-700 hover:bg-blue-50"
                  >ML</button>
                  <button
                    onClick={() => e.id && db.employees.update(e.id, { empresa: Empresa.Alumitermica })}
                    className="px-2 py-1 text-xs font-medium rounded border border-purple-300 text-purple-700 hover:bg-purple-50"
                  >AT</button>
                  <button
                    onClick={() => setEditEmployee(e)}
                    className="px-2 py-1 text-xs font-medium rounded border border-gray-300 text-gray-600 hover:bg-gray-50"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Copiar horário toolbar */}
      {selected.size > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex items-center gap-4">
          <p className="text-sm text-blue-700 flex-1">
            {selected.size} trabalhador(es) seleccionado(s).
            {copySource
              ? ` A copiar horário de "${employees?.find(e => e.id === copySource)?.nome ?? '?'}".`
              : ' Seleccione a fonte do horário abaixo ou cancele.'}
          </p>
          {copySource && (
            <Button
              size="sm"
              variant="primary"
              icon={<Copy className="w-3.5 h-3.5" />}
              loading={saving}
              onClick={handleCopySchedule}
            >
              Copiar horário
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => { setSelected(new Set()); setCopySource(null) }}>
            Cancelar
          </Button>
        </div>
      )}

      {/* Employee table */}
      <Card padding={false}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-3 py-2.5 w-8" />
                {['Empresa', 'Nº', 'Nome', 'Depto.', 'Horário', 'H. Normais', 'Estado', ''].map(h => (
                  <th key={h} className="px-3 py-2.5 text-left text-xs font-medium text-gray-500 uppercase tracking-wide whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-10 text-center text-gray-400">
                    Sem trabalhadores encontrados.
                  </td>
                </tr>
              ) : filtered.map(e => {
                const isSelected = e.id != null && selected.has(e.id)
                return (
                  <tr
                    key={e.id}
                    className={`hover:bg-gray-50 ${isSelected ? 'bg-blue-50' : ''}`}
                  >
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => e.id && toggleSelect(e.id)}
                        className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant={empresaBadge(e.empresa)}>{e.empresa}</Badge>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-gray-500">{e.numero}</td>
                    <td className="px-3 py-2.5 font-medium text-gray-900 whitespace-nowrap">
                      <Link to={`/trabalhadores/${e.id}`} className="hover:text-blue-600">{e.nome}</Link>
                    </td>
                    <td className="px-3 py-2.5 text-gray-500 text-xs">{e.departamento || '—'}</td>
                    <td className="px-3 py-2.5 font-mono text-xs">
                      {e.horarioPorConfigurar
                        ? <span className="text-orange-500">Por configurar</span>
                        : <span className="text-gray-600">{e.horarioEntradaPrevisto} – {e.horarioSaidaPrevisto}</span>}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs">
                      {`${Math.floor(e.horasNormaisDia / 60)}h${String(e.horasNormaisDia % 60).padStart(2, '0')}`}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant={e.ativo ? 'green' : 'gray'} size="sm">
                        {e.ativo ? 'Ativo' : 'Inativo'}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1">
                        <Button
                          size="xs"
                          variant="ghost"
                          icon={<Pencil className="w-3 h-3" />}
                          onClick={() => setEditEmployee(e)}
                        >
                          Editar
                        </Button>
                        {selected.size > 0 && !copySource && isSelected && (
                          <Button
                            size="xs"
                            variant="ghost"
                            icon={<Copy className="w-3 h-3" />}
                            onClick={() => e.id && setCopySource(e.id)}
                            title="Usar o horário deste trabalhador como fonte"
                          >
                            Fonte
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <EmployeeModal
        employee={editEmployee}
        open={editEmployee !== null}
        onClose={() => setEditEmployee(null)}
      />
    </div>
  )
}
