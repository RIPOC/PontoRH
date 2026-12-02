import { useMemo } from 'react'
import { Badge } from '../ui/Badge'
import { AlertTriangle } from 'lucide-react'
import type { Employee } from '../../types/entities'
import type { Associacao, TrabalhadorSemNumero } from '../../hooks/useImport'

interface Props {
  trabalhadores: TrabalhadorSemNumero[]
  associacoes: Record<string, Associacao>
  employees: Employee[]
  repetidos: Set<number>
  onChange: (chave: string, employeeId: number | null) => void
}

const ESTADO: Record<Associacao['origem'], { label: string; variant: 'green' | 'yellow' | 'blue' | 'gray' }> = {
  exato:    { label: 'Associado',          variant: 'green' },
  sugestao: { label: 'Sugestão — confirme', variant: 'yellow' },
  novo:     { label: 'Trabalhador novo',    variant: 'blue' },
  manual:   { label: 'Escolhido por si',    variant: 'gray' },
}

// Este ficheiro não traz o número de funcionário, por isso as picagens só se
// podem ligar a um trabalhador pelo nome. Mostra a quem vai cada nome, para
// confirmar ou corrigir ANTES de importar — ligar à pessoa errada mistura picagens.
export function AssociacaoTrabalhadores({ trabalhadores, associacoes, employees, repetidos, onChange }: Props) {
  const ordenados = useMemo(
    () => [...employees].filter(e => e.id != null).sort((a, b) => a.nome.localeCompare(b.nome, 'pt')),
    [employees],
  )
  const porId = useMemo(() => new Map(employees.map(e => [e.id, e])), [employees])

  const contagem = { associado: 0, sugestao: 0, novo: 0 }
  for (const t of trabalhadores) {
    const o = associacoes[t.chave]?.origem
    if (o === 'sugestao') contagem.sugestao++
    else if (o === 'novo' || associacoes[t.chave]?.employeeId == null) contagem.novo++
    else contagem.associado++
  }

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-gray-700">Trabalhadores sem número no ficheiro</h3>
        <p className="text-xs text-gray-500 mt-0.5">
          Este ficheiro não traz o número de funcionário, por isso cada nome é ligado a um trabalhador
          pelo nome. Confirme a quem pertence cada um antes de importar.
        </p>
        <p className="text-xs text-gray-500 mt-1">
          <strong>{contagem.associado}</strong> associado(s)
          {' · '}<strong className={contagem.sugestao > 0 ? 'text-yellow-700' : ''}>{contagem.sugestao}</strong> sugestão(ões) a confirmar
          {' · '}<strong>{contagem.novo}</strong> trabalhador(es) novo(s)
        </p>
      </div>

      {repetidos.size > 0 && (
        <div className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          Há dois nomes do ficheiro associados ao mesmo trabalhador (a vermelho). Escolha trabalhadores
          diferentes, ou "Criar trabalhador novo", para poder importar.
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Nome no ficheiro</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Dias c/ picagens</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Trabalhador</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {trabalhadores.map(t => {
              const a = associacoes[t.chave] ?? { employeeId: null, origem: 'novo' as const }
              const repetido = a.employeeId != null && repetidos.has(a.employeeId)
              const estado = ESTADO[a.origem]
              const escolhido = a.employeeId != null ? porId.get(a.employeeId) : undefined
              return (
                <tr key={t.chave} className={repetido ? 'bg-red-50' : undefined}>
                  <td className="px-3 py-2 font-medium text-gray-800 whitespace-nowrap">{t.nome}</td>
                  <td className="px-3 py-2 font-mono text-xs text-gray-600">{t.diasComPicagens} / {t.dias}</td>
                  <td className="px-3 py-2">
                    <select
                      value={a.employeeId ?? 'novo'}
                      onChange={e => onChange(t.chave, e.target.value === 'novo' ? null : Number(e.target.value))}
                      className={`w-full min-w-[320px] text-sm border rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                        repetido ? 'border-red-400' : 'border-gray-300'
                      }`}
                    >
                      <option value="novo">➕ Criar trabalhador novo</option>
                      {ordenados.map(e => (
                        <option key={e.id} value={e.id}>
                          {e.nome}{e.numero ? ` (${e.numero})` : ''}{e.ativo ? '' : ' — inativo'}
                        </option>
                      ))}
                    </select>
                    {escolhido && !escolhido.ativo && (
                      <p className="text-xs text-orange-600 mt-0.5">Este trabalhador está inativo — as picagens não aparecem nas Picagens até o ativar.</p>
                    )}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <Badge variant={repetido ? 'red' : estado.variant} size="sm">
                      {repetido ? 'Repetido' : estado.label}
                    </Badge>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
