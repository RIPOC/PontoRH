import { useState, useEffect, useMemo } from 'react'
import { useLiveQuery } from '../db/localData'
import { db } from '../db/database'
import { bancoRepo } from '../db/repositories/bancoRepo'
import { useAppStore } from '../store/appStore'
import {
  contributo, saldoTotal, hojeISO, addMeses,
  minutosACaducar, minutosCaducados,
  maxAcrescimoDiario, maxAcrescimoSemanal, maxAcrescimoAnual,
} from '../calc/bancoHoras'
import { minutesToHHMM, minutesToSignedHHMM, formatDatePT, parseHHMM } from '../utils/timeUtils'
import { TipoMovimentoBanco, Empresa } from '../types/enums'
import type { Employee, BancoMovimento } from '../types/entities'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { PiggyBank, Plus, Minus, Scale, Trash2, AlertTriangle, Clock } from 'lucide-react'

type FormTipo = 'deposito' | 'levantamento' | 'acerto'

const TIPO_LABEL: Record<BancoMovimento['tipo'], string> = {
  [TipoMovimentoBanco.Deposito]: 'Depósito',
  [TipoMovimentoBanco.Levantamento]: 'Levantamento',
  [TipoMovimentoBanco.Acerto]: 'Acerto',
}

export function BancoHorasPage() {
  const { settings } = useAppStore()
  const employees = useLiveQuery(() => db.employees.toArray(), [])
  const movimentos = useLiveQuery<BancoMovimento[]>(() => db.bancoMovimentos.toArray(), [])

  const [empresaSel, setEmpresaSel] = useState<string>('all')
  const [empSel, setEmpSel] = useState<string>('')

  // Trabalhadores ativos (filtrados por empresa), com os de banco de horas primeiro
  const opcoes = useMemo(() => {
    if (!employees) return [] as Employee[]
    return employees
      .filter(e => e.ativo && (empresaSel === 'all' || e.empresa === empresaSel))
      .sort((a, b) => {
        if (!!b.bancoHoras !== !!a.bancoHoras) return b.bancoHoras ? 1 : -1
        return a.nome.localeCompare(b.nome, 'pt')
      })
  }, [employees, empresaSel])

  // Pré-selecionar o primeiro; reselecionar se a seleção atual sair da lista filtrada
  useEffect(() => {
    if (opcoes.length === 0) { if (empSel) setEmpSel(''); return }
    if (!empSel || !opcoes.some(e => String(e.id) === empSel)) {
      setEmpSel(String(opcoes[0].id))
    }
  }, [opcoes, empSel])

  const empId = empSel ? parseInt(empSel) : null
  const emp = empId ? opcoes.find(e => e.id === empId) : null

  // Movimentos do trabalhador selecionado, por ordem cronológica
  const movs = useMemo(() => {
    if (!movimentos || !empId) return [] as BancoMovimento[]
    return movimentos
      .filter(m => m.employeeId === empId)
      .sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : (a.id ?? 0) - (b.id ?? 0)))
  }, [movimentos, empId])

  const saldo = saldoTotal(movs)
  const hoje = hojeISO()
  const aCaducar = minutosACaducar(movs, hoje, 30)
  const caducado = minutosCaducados(movs, hoje)

  // Avisos de limites legais
  const maxDia = maxAcrescimoDiario(movs)
  const maxSem = maxAcrescimoSemanal(movs)
  const maxAno = maxAcrescimoAnual(movs)
  const avisos: string[] = []
  if (saldo < 0) avisos.push(`Saldo negativo (${minutesToSignedHHMM(saldo)}): o trabalhador usou mais horas do que tinha.`)
  if (settings.bancoTetoDiarioMin && maxDia > settings.bancoTetoDiarioMin)
    avisos.push(`Acréscimo num dia (${minutesToHHMM(maxDia)}) acima do teto de ${minutesToHHMM(settings.bancoTetoDiarioMin)}.`)
  if (settings.bancoTetoSemanalMin && maxSem > settings.bancoTetoSemanalMin)
    avisos.push(`Acréscimo numa semana (${minutesToHHMM(maxSem)}) acima do teto de ${minutesToHHMM(settings.bancoTetoSemanalMin)}.`)
  if (settings.bancoTetoAnualMin && maxAno > settings.bancoTetoAnualMin)
    avisos.push(`Acréscimo num ano (${minutesToHHMM(maxAno)}) acima do teto de ${minutesToHHMM(settings.bancoTetoAnualMin)}.`)

  // Totais globais (não por lotes): tudo o que entrou e tudo o que saiu do banco
  const totalEntradas = movs.reduce((s, m) => { const c = contributo(m); return c > 0 ? s + c : s }, 0)
  const totalSaidas = movs.reduce((s, m) => { const c = contributo(m); return c < 0 ? s - c : s }, 0)

  // Saldo corrido por movimento (ordem cronológica), para mostrar na tabela
  const comSaldo = useMemo(() => {
    let acc = 0
    return movs.map(m => { acc += contributo(m); return { m, saldo: acc } })
  }, [movs])
  const linhas = [...comSaldo].reverse() // mostrar o mais recente em cima

  // ── Formulário de novo movimento ──────────────────────────────────────────
  const [formTipo, setFormTipo] = useState<FormTipo | null>(null)
  const [fData, setFData] = useState(hoje)
  const [fTempo, setFTempo] = useState('')
  const [fDescricao, setFDescricao] = useState('')
  const [fSinal, setFSinal] = useState<'+' | '-'>('+') // só para acerto
  const [fValidade, setFValidade] = useState('')

  function abrirForm(tipo: FormTipo) {
    setFormTipo(tipo)
    setFData(hoje)
    setFTempo('')
    setFDescricao('')
    setFSinal('+')
    setFValidade(
      tipo === 'deposito' && settings.bancoValidadeMeses > 0
        ? addMeses(hoje, settings.bancoValidadeMeses)
        : '',
    )
  }

  async function gravarMovimento() {
    if (!empId || !formTipo) return
    const min = parseHHMM(fTempo)
    if (min <= 0) return
    const tipo = formTipo === 'deposito'
      ? TipoMovimentoBanco.Deposito
      : formTipo === 'levantamento'
      ? TipoMovimentoBanco.Levantamento
      : TipoMovimentoBanco.Acerto
    const minutos = formTipo === 'acerto' && fSinal === '-' ? -min : min
    await bancoRepo.criar({
      employeeId: empId,
      data: fData,
      tipo,
      minutos,
      origem: 'manual',
      descricao: fDescricao.trim() || undefined,
      validadeAte: formTipo === 'deposito' && fValidade ? fValidade : undefined,
    })
    setFormTipo(null)
  }

  async function apagar(m: BancoMovimento) {
    if (!m.id) return
    if (!confirm(`Apagar este movimento de ${minutesToHHMM(m.minutos)}?`)) return
    await bancoRepo.anular(m.id)
  }

  const saldoInsuficiente =
    formTipo === 'levantamento' && parseHHMM(fTempo) > 0 && parseHHMM(fTempo) > saldo

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <PiggyBank className="w-6 h-6 text-emerald-600" />
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Banco de Horas</h1>
          <p className="text-gray-500 text-sm mt-0.5">Depósitos, levantamentos e saldo por trabalhador</p>
        </div>
      </div>

      {/* Seletores */}
      <Card padding={false}>
        <div className="flex flex-wrap gap-3 p-4">
          <select
            value={empresaSel}
            onChange={e => setEmpresaSel(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">Todas as empresas</option>
            <option value={Empresa.MaxLac}>MaxLac</option>
            <option value={Empresa.Alumitermica}>Alumitérmica</option>
          </select>

          <select
            value={empSel}
            onChange={e => setEmpSel(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[220px]"
          >
            {opcoes.length === 0 && <option value="">Sem trabalhadores</option>}
            {opcoes.map(e => (
              <option key={e.id} value={String(e.id)}>
                {e.nome}{e.bancoHoras ? '  ·  banco' : ''}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {emp && (
        <>
          {/* Cartões de saldo — totais globais (não por lotes) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className={`rounded-xl p-4 border ${saldo < 0 ? 'border-red-200 bg-red-50' : 'border-emerald-200 bg-emerald-50'}`}>
              <p className="text-xs font-medium text-gray-500 mb-1">Saldo atual</p>
              <p className={`text-2xl font-bold ${saldo < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                {minutesToSignedHHMM(saldo)}
              </p>
            </div>
            <div className="rounded-xl p-4 border border-gray-200 bg-white">
              <p className="text-xs font-medium text-gray-500 mb-1">Total depositado</p>
              <p className="text-2xl font-bold text-green-700">+{minutesToHHMM(totalEntradas)}</p>
            </div>
            <div className="rounded-xl p-4 border border-gray-200 bg-white">
              <p className="text-xs font-medium text-gray-500 mb-1">Total levantado</p>
              <p className="text-2xl font-bold text-blue-700">−{minutesToHHMM(totalSaidas)}</p>
            </div>
          </div>

          {/* Avisos */}
          {(avisos.length > 0 || aCaducar > 0 || caducado > 0) && (
            <div className="space-y-2">
              {avisos.map((a, i) => (
                <div key={i} className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{a}</span>
                </div>
              ))}
              {aCaducar > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-800">
                  <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{minutesToHHMM(aCaducar)} a caducar nos próximos 30 dias — gozar antes do prazo.</span>
                </div>
              )}
              {caducado > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{minutesToHHMM(caducado)} já caducaram (depósitos cuja validade passou).</span>
                </div>
              )}
            </div>
          )}

          {/* Ações */}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="success" icon={<Plus className="w-3.5 h-3.5" />} onClick={() => abrirForm('deposito')}>
              Depositar
            </Button>
            <Button size="sm" variant="primary" icon={<Minus className="w-3.5 h-3.5" />} onClick={() => abrirForm('levantamento')}>
              Levantar
            </Button>
            <Button size="sm" variant="secondary" icon={<Scale className="w-3.5 h-3.5" />} onClick={() => abrirForm('acerto')}>
              Acerto
            </Button>
          </div>

          {/* Formulário inline */}
          {formTipo && (
            <Card>
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-gray-800">
                  {formTipo === 'deposito' ? 'Depositar horas' : formTipo === 'levantamento' ? 'Levantar horas' : 'Acerto de saldo'}
                </h3>
                <div className="flex flex-wrap gap-3 items-end">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Data</label>
                    <input type="date" value={fData} onChange={e => setFData(e.target.value)}
                      className="text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  {formTipo === 'acerto' && (
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Sinal</label>
                      <select value={fSinal} onChange={e => setFSinal(e.target.value as '+' | '-')}
                        className="text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500">
                        <option value="+">+ adicionar</option>
                        <option value="-">− retirar</option>
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Tempo (HH:MM)</label>
                    <input value={fTempo} onChange={e => setFTempo(e.target.value)} placeholder="01:30"
                      className="w-24 text-sm font-mono border border-gray-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  {formTipo === 'deposito' && (
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Validade (opcional)</label>
                      <input type="date" value={fValidade} onChange={e => setFValidade(e.target.value)}
                        className="text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                  )}
                  <div className="flex-1 min-w-[160px]">
                    <label className="block text-xs font-medium text-gray-600 mb-1">Descrição (opcional)</label>
                    <input value={fDescricao} onChange={e => setFDescricao(e.target.value)} placeholder="pedido do trabalhador…"
                      className="w-full text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                </div>
                {saldoInsuficiente && (
                  <p className="text-xs text-amber-700 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Saldo insuficiente: tem {minutesToSignedHHMM(saldo)} e vai levantar {minutesToHHMM(parseHHMM(fTempo))}. Fica negativo.
                  </p>
                )}
                <div className="flex gap-2">
                  <Button size="sm" variant="primary" onClick={gravarMovimento} disabled={parseHHMM(fTempo) <= 0}>
                    Gravar
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setFormTipo(null)}>Cancelar</Button>
                </div>
              </div>
            </Card>
          )}

          {/* Tabela de movimentos */}
          <Card padding={false}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    {['Data', 'Tipo', 'Horas', 'Saldo', 'Origem', 'Descrição', ''].map(h => (
                      <th key={h} className="px-3 py-2.5 text-left text-xs font-medium text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {linhas.length === 0 ? (
                    <tr><td colSpan={7} className="px-3 py-10 text-center text-gray-400">Sem movimentos. Usa "Depositar" para começar.</td></tr>
                  ) : linhas.map(({ m, saldo: s }) => {
                    const c = contributo(m)
                    return (
                      <tr key={m.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">{formatDatePT(m.data)}</td>
                        <td className="px-3 py-2">
                          <Badge variant={m.tipo === TipoMovimentoBanco.Deposito ? 'green' : m.tipo === TipoMovimentoBanco.Levantamento ? 'blue' : 'gray'} size="sm">
                            {TIPO_LABEL[m.tipo]}
                          </Badge>
                        </td>
                        <td className={`px-3 py-2 font-mono font-medium ${c < 0 ? 'text-blue-700' : 'text-green-700'}`}>
                          {c < 0 ? '−' : '+'}{minutesToHHMM(Math.abs(c))}
                        </td>
                        <td className={`px-3 py-2 font-mono ${s < 0 ? 'text-red-700' : 'text-gray-700'}`}>
                          {minutesToSignedHHMM(s)}
                        </td>
                        <td className="px-3 py-2 text-xs text-gray-500">
                          {m.origem === 'picagem-extra' ? 'Picagem (extra)'
                            : m.origem === 'compensacao' ? 'Folga/compensação'
                            : m.origem === 'dh-extra' ? 'D.H. Extra' : 'Manual'}
                          {m.recordId ? ' · ligado a picagem' : ''}
                        </td>
                        <td className="px-3 py-2 text-xs text-gray-600 max-w-[220px] truncate">
                          {m.descricao || '—'}
                          {m.validadeAte ? <span className="text-gray-400"> · validade {formatDatePT(m.validadeAte)}</span> : null}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button onClick={() => apagar(m)} title="Apagar movimento" className="text-gray-400 hover:text-red-600">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {!emp.bancoHoras && (
            <p className="text-xs text-gray-400">
              Nota: este trabalhador não está marcado como "Usa banco de horas" na ficha. Podes registar
              movimentos à mesma, mas ativa a opção na ficha para ele aparecer destacado.
            </p>
          )}
        </>
      )}
    </div>
  )
}
