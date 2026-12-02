import type { ParseResult } from '../../parsing/fileParser'
import { formatDatePT } from '../../utils/timeUtils'
import { Badge } from '../ui/Badge'
import { AlertTriangle, CheckCircle, Info, HelpCircle } from 'lucide-react'

interface ImportPreviewProps {
  result: ParseResult
  periodoInicio: string
  periodoFim: string
}

export function ImportPreview({ result, periodoInicio, periodoFim }: ImportPreviewProps) {
  const {
    rows, duplicadosRemovidos, conflitos,
    avisos, rawHeaders, mappedColumns, unmappedColumns, rawPreview,
  } = result

  const uniqueWorkers = new Set(rows.map(r => r.numero || r.nome)).size
  const previewRows = rows.slice(0, 8)
  const hasRows = rows.length > 0

  return (
    <div className="space-y-4">
      {/* Resumo */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Registos importados', value: rows.length, color: hasRows ? 'text-blue-700' : 'text-red-600' },
          { label: 'Trabalhadores', value: uniqueWorkers, color: 'text-gray-700' },
          { label: 'Duplicados removidos', value: duplicadosRemovidos, color: 'text-orange-600' },
          { label: 'Conflitos', value: conflitos.length, color: conflitos.length > 0 ? 'text-red-600' : 'text-gray-400' },
        ].map(({ label, value, color }) => (
          <div key={label} className="bg-gray-50 rounded-lg p-3">
            <p className="text-xs text-gray-500">{label}</p>
            <p className={`text-xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Período detectado */}
      {periodoInicio && hasRows && (
        <div className="flex items-center gap-2 text-sm text-gray-600 bg-blue-50 rounded-lg px-3 py-2">
          <Info className="w-4 h-4 text-blue-500 shrink-0" />
          Período detectado: <strong>{formatDatePT(periodoInicio)}</strong> a <strong>{formatDatePT(periodoFim)}</strong>
        </div>
      )}

      {/* Avisos */}
      {avisos.length > 0 && (
        <div className="space-y-1.5">
          {avisos.map((a, i) => (
            <div key={i} className="flex items-start gap-2 text-sm text-yellow-800 bg-yellow-50 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 text-yellow-500 shrink-0 mt-0.5" />
              {a}
            </div>
          ))}
        </div>
      )}

      {/* Diagnóstico — mostrar quando não há linhas */}
      {!hasRows && (
        <div className="space-y-3">
          {/* Colunas detectadas */}
          {rawHeaders.length > 0 && (
            <div className="border border-orange-200 rounded-xl p-4 bg-orange-50 space-y-3">
              <p className="text-sm font-semibold text-orange-800 flex items-center gap-2">
                <HelpCircle className="w-4 h-4" />
                Diagnóstico — colunas encontradas no ficheiro
              </p>

              {mappedColumns.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-green-700 mb-1">Reconhecidas ({mappedColumns.length})</p>
                  <div className="flex flex-wrap gap-1.5">
                    {mappedColumns.map((c, i) => (
                      <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-green-100 text-green-800 border border-green-200">
                        <CheckCircle className="w-3 h-3" />
                        <span className="font-mono">{c.raw}</span>
                        <span className="text-green-500">→ {c.field}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {unmappedColumns.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-orange-700 mb-1">
                    Não reconhecidas ({unmappedColumns.length}) — estas colunas foram ignoradas
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {unmappedColumns.map((c, i) => (
                      <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-orange-100 text-orange-800 border border-orange-200 font-mono">
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {mappedColumns.length === 0 && unmappedColumns.length === 0 && (
                <p className="text-sm text-orange-700">
                  Nenhuma coluna foi encontrada. Verifique se o ficheiro tem cabeçalhos na primeira linha.
                </p>
              )}

              {/* Verificar se tem nome/numero e data */}
              {rawHeaders.length > 0 && (
                <div className="text-xs text-orange-700 space-y-1 border-t border-orange-200 pt-2 mt-2">
                  <p className="font-medium">Para importar correctamente, o ficheiro precisa de ter pelo menos:</p>
                  <ul className="list-disc list-inside space-y-0.5 ml-1">
                    <li className={mappedColumns.some(c => c.field === 'nome' || c.field === 'numero') ? 'text-green-700' : 'text-red-700 font-medium'}>
                      Coluna de nome ou número do trabalhador
                      {mappedColumns.some(c => c.field === 'nome' || c.field === 'numero') ? ' ✓' : ' ✗'}
                    </li>
                    <li className={mappedColumns.some(c => c.field === 'data') ? 'text-green-700' : 'text-red-700 font-medium'}>
                      Coluna de data
                      {mappedColumns.some(c => c.field === 'data') ? ' ✓' : ' ✗'}
                    </li>
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Pré-visualização raw */}
          {rawPreview.length > 0 && (
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                Conteúdo bruto do ficheiro (primeiras linhas)
              </p>
              <div className="overflow-x-auto rounded-lg border border-gray-200 bg-gray-50">
                <table className="w-full text-xs font-mono">
                  <tbody>
                    {rawPreview.map((row, ri) => (
                      <tr key={ri} className={ri === 0 ? 'bg-yellow-50 font-semibold' : 'border-t border-gray-200'}>
                        {(Array.isArray(row) ? row : []).slice(0, 12).map((cell, ci) => (
                          <td key={ci} className="px-2 py-1.5 text-gray-700 whitespace-nowrap border-r border-gray-200 max-w-[100px] truncate">
                            {String(cell ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-gray-400 mt-1">
                Linha amarela = possível cabeçalho. Se não corresponde, o ficheiro pode estar num formato diferente.
              </p>
            </div>
          )}

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-800">
            <p className="font-medium mb-1">Como resolver:</p>
            <ol className="list-decimal list-inside space-y-0.5 ml-1">
              <li>Verifique se o ficheiro tem cabeçalhos na primeira linha (ex: "Nome", "Data", "Entrada 1")</li>
              <li>Verifique se a extensão está correcta (.csv, .xls ou .xlsx)</li>
              <li>Se o ficheiro tem várias folhas, só a primeira é lida por defeito</li>
              <li>Contacte o suporte com o nome exacto das colunas do seu relógio de ponto</li>
            </ol>
          </div>
        </div>
      )}

      {/* Conflitos */}
      {hasRows && conflitos.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3">
          <p className="text-sm font-medium text-red-700 mb-2">
            {conflitos.length} conflito(s) detectado(s)
          </p>
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {conflitos.slice(0, 10).map((c, i) => (
              <p key={i} className="text-xs text-red-600">
                {c.nome} ({c.numero}) — {formatDatePT(c.data)} · {c.count} linhas diferentes
              </p>
            ))}
            {conflitos.length > 10 && (
              <p className="text-xs text-red-400 italic">e mais {conflitos.length - 10}…</p>
            )}
          </div>
        </div>
      )}

      {/* Colunas mapeadas (quando há dados — colapsado) */}
      {hasRows && mappedColumns.length > 0 && (
        <details className="text-xs text-gray-500">
          <summary className="cursor-pointer hover:text-gray-700">
            Colunas reconhecidas ({mappedColumns.length} de {rawHeaders.length})
          </summary>
          <div className="flex flex-wrap gap-1 mt-2">
            {mappedColumns.map((c, i) => (
              <span key={i} className="px-1.5 py-0.5 rounded bg-gray-100 font-mono">
                {c.raw} → {c.field}
              </span>
            ))}
          </div>
        </details>
      )}

      {/* Pré-visualização dos dados normalizados */}
      {hasRows && (
        <div>
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
            Pré-visualização (primeiras {previewRows.length} linhas)
          </p>
          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="w-full text-xs">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  {['Nº', 'Nome', 'Data', 'Dia', 'Tipo', 'E1', 'S1', 'E2', 'S2', 'Efetivo', 'Extra'].map(h => (
                    <th key={h} className="px-2 py-2 text-left font-medium text-gray-600 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {previewRows.map((r, i) => (
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="px-2 py-1.5 text-gray-500 font-mono">{r.numero}</td>
                    <td className="px-2 py-1.5 font-medium text-gray-800 whitespace-nowrap max-w-[120px] truncate">{r.nome}</td>
                    <td className="px-2 py-1.5 text-gray-600 font-mono whitespace-nowrap">{formatDatePT(r.data)}</td>
                    <td className="px-2 py-1.5 text-gray-500">{r.diaSemana?.slice(0, 3)}</td>
                    <td className="px-2 py-1.5">{r.tipoOriginal && <Badge variant="gray">{r.tipoOriginal}</Badge>}</td>
                    <td className="px-2 py-1.5 font-mono text-gray-700">{r.E1}</td>
                    <td className="px-2 py-1.5 font-mono text-gray-700">{r.S1}</td>
                    <td className="px-2 py-1.5 font-mono text-gray-700">{r.E2}</td>
                    <td className="px-2 py-1.5 font-mono text-gray-700">{r.S2}</td>
                    <td className="px-2 py-1.5 font-mono text-gray-700">
                      {r.efetivoImportado ? `${Math.floor(r.efetivoImportado / 60)}h${String(r.efetivoImportado % 60).padStart(2, '0')}` : ''}
                    </td>
                    <td className="px-2 py-1.5 font-mono text-blue-600">
                      {r.extraImportado ? `${Math.floor(r.extraImportado / 60)}h${String(r.extraImportado % 60).padStart(2, '0')}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > 8 && (
            <p className="text-xs text-gray-400 mt-1 text-right">e mais {rows.length - 8} registos…</p>
          )}
        </div>
      )}
    </div>
  )
}
