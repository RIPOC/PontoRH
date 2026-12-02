import { useLiveQuery } from '../db/localData'
import { db } from '../db/database'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { TipoAlerta } from '../types/enums'
import type { Alert } from '../types/entities'
import { AlertTriangle, CheckCircle, Info } from 'lucide-react'
import { clsx } from 'clsx'

const TIPO_LABELS: Record<TipoAlerta, string> = {
  [TipoAlerta.Duplicado]: 'Duplicado removido',
  [TipoAlerta.Conflito]: 'Conflito de dados',
  [TipoAlerta.SemPicagem]: 'Dia sem picagem',
  [TipoAlerta.PicagemImpar]: 'Picagem incompleta',
  [TipoAlerta.ExtraElevado]: 'Extra elevado',
  [TipoAlerta.SemEmpresa]: 'Sem empresa',
  [TipoAlerta.Indefinido]: 'Tipo indefinido',
  [TipoAlerta.FaltaPendente]: 'Falta pendente',
  [TipoAlerta.HorarioPorConfigurar]: 'Horário por configurar',
  [TipoAlerta.DivergenciaEfetivo]: 'Divergência efetivo',
  [TipoAlerta.MenosDe8h]: 'Menos de 8 horas',
  [TipoAlerta.AtrasoManha]: 'Atraso manhã',
  [TipoAlerta.AtrasoAlmoco]: 'Atraso almoço',
  [TipoAlerta.ExcessoPausaManha]: 'Excesso pausa manhã',
}

const SEVERITY_CONFIG = {
  error:   { icon: AlertTriangle, badge: 'red' as const, text: 'Erro' },
  warning: { icon: AlertTriangle, badge: 'yellow' as const, text: 'Aviso' },
  info:    { icon: Info,          badge: 'blue' as const, text: 'Info' },
}

export function AlertsPage() {
  const alerts = useLiveQuery<Alert[]>(() =>
    db.alerts.orderBy('dataHora').reverse().toArray(), [])

  const active = alerts?.filter(a => !a.resolvido) ?? []
  const resolved = alerts?.filter(a => a.resolvido) ?? []

  const handleResolve = async (id: number) => {
    await db.alerts.update(id, { resolvido: true })
  }

  const handleResolveAll = async () => {
    await db.alerts.where('resolvido').equals(0).modify({ resolvido: true })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Alertas</h1>
          <p className="text-gray-500 text-sm mt-0.5">{active.length} ativos · {resolved.length} resolvidos</p>
        </div>
        {active.length > 0 && (
          <Button variant="secondary" size="sm" onClick={handleResolveAll}>
            Marcar todos como resolvidos
          </Button>
        )}
      </div>

      {active.length === 0 && (
        <div className="flex flex-col items-center py-16 text-center">
          <CheckCircle className="w-12 h-12 text-green-400 mb-3" />
          <p className="text-gray-600 font-medium">Sem alertas ativos</p>
          <p className="text-gray-400 text-sm mt-1">Todos os alertas foram resolvidos.</p>
        </div>
      )}

      {active.length > 0 && (
        <Card padding={false}>
          <div className="divide-y divide-gray-100">
            {active.map(a => {
              const cfg = SEVERITY_CONFIG[a.severity]
              const Icon = cfg.icon
              return (
                <div key={a.id} className={clsx(
                  'flex items-start gap-4 px-4 py-3 hover:bg-gray-50',
                  a.severity === 'error' && 'bg-red-50/50',
                  a.severity === 'warning' && 'bg-yellow-50/50',
                )}>
                  <Icon className={clsx(
                    'w-4 h-4 shrink-0 mt-0.5',
                    a.severity === 'error' ? 'text-red-500' : a.severity === 'warning' ? 'text-yellow-500' : 'text-blue-500',
                  )} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant={cfg.badge} size="sm">{TIPO_LABELS[a.tipo] ?? a.tipo}</Badge>
                      {a.data && (
                        <span className="text-xs text-gray-500 font-mono">{a.data}</span>
                      )}
                    </div>
                    <p className="text-sm text-gray-700 mt-0.5">{a.descricao}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {new Date(a.dataHora).toLocaleString('pt-PT')}
                    </p>
                  </div>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => a.id && handleResolve(a.id)}
                  >
                    Resolver
                  </Button>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      {resolved.length > 0 && (
        <div>
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-3">Resolvidos ({resolved.length})</p>
          <Card padding={false}>
            <div className="divide-y divide-gray-100">
              {resolved.slice(0, 20).map(a => (
                <div key={a.id} className="flex items-start gap-4 px-4 py-3 opacity-50">
                  <CheckCircle className="w-4 h-4 shrink-0 mt-0.5 text-green-500" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-600">{a.descricao}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{new Date(a.dataHora).toLocaleString('pt-PT')}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
