import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileDropzone } from '../components/import/FileDropzone'
import { ImportPreview } from '../components/import/ImportPreview'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Card } from '../components/ui/Card'
import { AssociacaoTrabalhadores } from '../components/import/AssociacaoTrabalhadores'
import { useImport, listarSemNumero, employeesRepetidos } from '../hooks/useImport'
import { useLiveQuery } from '../db/localData'
import { db } from '../db/database'
import { batchRepo } from '../db/repositories/batchRepo'
import { timeRecordRepo } from '../db/repositories/timeRecordRepo'
import { alertRepo } from '../db/repositories/alertRepo'
import { Empresa } from '../types/enums'
import type { ImportBatch } from '../types/entities'
import { formatDatePT } from '../utils/timeUtils'
import { CheckCircle, AlertTriangle, ArrowRight, Trash2 } from 'lucide-react'

const EMPRESAS = [
  { value: Empresa.MaxLac,      label: 'MaxLac' },
  { value: Empresa.Alumitermica,label: 'Alumitérmica' },
  { value: Empresa.Desconhecida,label: 'Classificar depois' },
]

const EMPRESA_LABEL: Record<string, string> = {
  [Empresa.MaxLac]: 'MaxLac',
  [Empresa.Alumitermica]: 'Alumitérmica',
  [Empresa.Desconhecida]: 'Desconhecida',
}

export function ImportPage() {
  const navigate = useNavigate()
  const { state, loadFile, setEmpresa, setPeriodo, setAssociacao, confirm, reset } = useImport()

  // Trabalhadores do ficheiro sem número (só se podem ligar a alguém pelo nome) e
  // se há dois deles escolhidos para o mesmo trabalhador, o que misturaria picagens.
  const semNumero = useMemo(
    () => (state.parseResult ? listarSemNumero(state.parseResult.rows) : []),
    [state.parseResult],
  )
  const repetidos = useMemo(() => employeesRepetidos(state.associacoes), [state.associacoes])

  const batches = useLiveQuery<ImportBatch[]>(
    () => db.batches.orderBy('dataImportacao').reverse().toArray(), [],
  )
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  const handleFile = (file: File) => loadFile(file)

  const handleClear = () => reset()

  const handleConfirm = async () => {
    await confirm()
  }

  // Elimina o lote: os seus registos de picagem e alertas. Não mexe nos
  // trabalhadores nem em nenhum outro lote — só desfaz esta importação.
  const handleDeleteBatch = async (batchId: number) => {
    setDeletingId(batchId)
    try {
      await db.transaction('rw', [db.timeRecords, db.alerts, db.batches], async () => {
        await timeRecordRepo.deleteByBatch(batchId)
        await alertRepo.deleteByBatch(batchId)
        await batchRepo.delete(batchId)
      })
    } finally {
      setDeletingId(null)
      setConfirmDeleteId(null)
    }
  }

  // Lista de importações já feitas, com opção de eliminar uma. Elimina só os
  // registos de picagem e alertas desse lote — nunca os trabalhadores, que
  // podem ter dados de outros lotes.
  const batchesSection = batches && batches.length > 0 && (
    <Card padding={false}>
      <div className="px-4 py-3 border-b border-gray-100">
        <h3 className="text-sm font-semibold text-gray-700">Importações anteriores</h3>
        <p className="text-xs text-gray-400 mt-0.5">
          Eliminar remove as picagens e os alertas desse lote. Não afecta os trabalhadores nem outros lotes.
        </p>
      </div>
      <div className="divide-y divide-gray-100">
        {batches.map(b => (
          <div key={b.id} className="flex items-center gap-3 px-4 py-3">
            <Badge
              variant={b.empresa === Empresa.MaxLac ? 'blue' : b.empresa === Empresa.Alumitermica ? 'purple' : 'gray'}
              size="sm"
            >
              {EMPRESA_LABEL[b.empresa] ?? b.empresa}
            </Badge>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-gray-900 truncate">
                {formatDatePT(b.periodoInicio)} — {formatDatePT(b.periodoFim)}
                <span className="text-gray-400 font-normal"> · {b.nomeFicheiro}</span>
              </p>
              <p className="text-xs text-gray-400 mt-0.5">
                {b.totalRegistos} registos · {b.totalTrabalhadores} trabalhadores · importado {formatDatePT(b.dataImportacao.slice(0, 10))}
              </p>
            </div>
            {confirmDeleteId === b.id ? (
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-red-700 font-medium">Eliminar este lote?</span>
                <Button
                  size="xs"
                  variant="danger"
                  loading={deletingId === b.id}
                  onClick={() => b.id && handleDeleteBatch(b.id)}
                >
                  Confirmar
                </Button>
                <Button size="xs" variant="secondary" onClick={() => setConfirmDeleteId(null)}>
                  Cancelar
                </Button>
              </div>
            ) : (
              <Button
                size="xs"
                variant="ghost"
                icon={<Trash2 />}
                onClick={() => b.id && setConfirmDeleteId(b.id)}
                className="shrink-0 text-red-600 hover:bg-red-50"
              >
                Eliminar
              </Button>
            )}
          </div>
        ))}
      </div>
    </Card>
  )

  if (state.step === 'done') {
    return (
      <div className="max-w-lg mx-auto py-16 space-y-8">
        <div className="text-center space-y-4">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle className="w-8 h-8 text-green-500" />
          </div>
          <h2 className="text-xl font-bold text-gray-900">Importação concluída!</h2>
          <p className="text-gray-600">{state.message}</p>
          <div className="flex gap-3 justify-center mt-6">
            <Button variant="secondary" onClick={reset}>Importar outro ficheiro</Button>
            <Button variant="primary" onClick={() => navigate('/picagens')} iconRight={<ArrowRight />}>
              Ver Picagens
            </Button>
          </div>
        </div>
        {batchesSection}
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Importar Ficheiro de Picagens</h1>
        <p className="text-gray-500 mt-1 text-sm">
          Suporta exportações de relógio de ponto em CSV, XLS ou XLSX
        </p>
      </div>

      <Card>
        <FileDropzone
          file={state.file}
          onFile={handleFile}
          onClear={handleClear}
        />
      </Card>

      {(state.step === 'preview' || state.step === 'importing') && state.parseResult && (
        <>
          {/* Empresa e período */}
          <Card>
            <div className="grid sm:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Empresa
                </label>
                <div className="flex flex-wrap gap-2">
                  {EMPRESAS.map(e => (
                    <button
                      key={e.value}
                      onClick={() => setEmpresa(e.value as Empresa)}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                        state.empresa === e.value
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-gray-700 border-gray-300 hover:border-blue-400'
                      }`}
                    >
                      {e.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Período do relatório
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={state.periodoInicio}
                    onChange={e => setPeriodo(e.target.value, state.periodoFim)}
                    className="flex-1 text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <span className="text-gray-400 text-sm">a</span>
                  <input
                    type="date"
                    value={state.periodoFim}
                    onChange={e => setPeriodo(state.periodoInicio, e.target.value)}
                    className="flex-1 text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>
          </Card>

          {/* Trabalhadores sem número: confirmar a quem pertence cada nome */}
          {semNumero.length > 0 && (
            <Card>
              <AssociacaoTrabalhadores
                trabalhadores={semNumero}
                associacoes={state.associacoes}
                employees={state.trabalhadoresExistentes}
                repetidos={repetidos}
                onChange={setAssociacao}
              />
            </Card>
          )}

          {/* Pré-visualização */}
          <Card>
            <h3 className="text-sm font-semibold text-gray-700 mb-4">Pré-visualização dos dados</h3>
            <ImportPreview
              result={state.parseResult}
              periodoInicio={state.periodoInicio}
              periodoFim={state.periodoFim}
            />
          </Card>

          {/* Erro */}
          {state.error && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg p-4">
              <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <p className="text-sm text-red-700">{state.error}</p>
            </div>
          )}

          {/* Progress */}
          {state.step === 'importing' && (
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-gray-500">
                <span>{state.message}</span>
                <span>{state.progress}%</span>
              </div>
              <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full transition-all duration-300"
                  style={{ width: `${state.progress}%` }}
                />
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={reset} disabled={state.step === 'importing'}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              onClick={handleConfirm}
              loading={state.step === 'importing'}
              disabled={state.parseResult.rows.length === 0 || repetidos.size > 0}
              iconRight={<ArrowRight />}
            >
              Confirmar Importação ({state.parseResult.rows.length} registos)
            </Button>
          </div>
        </>
      )}

      {state.step === 'error' && (
        <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl p-5">
          <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-red-800">Erro ao processar ficheiro</p>
            <p className="text-sm text-red-600 mt-1">{state.error}</p>
            <Button variant="secondary" size="sm" className="mt-3" onClick={reset}>
              Tentar novamente
            </Button>
          </div>
        </div>
      )}

      {(state.step === 'idle' || state.step === 'error') && batchesSection}
    </div>
  )
}
