import { useState, useEffect } from 'react'
import { settingsRepo } from '../db/repositories/settingsRepo'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import type { AppSettings } from '../types/entities'
import { DEFAULT_SETTINGS } from '../types/entities'
import { CheckCircle } from 'lucide-react'
import { minutesToHHMM } from '../utils/timeUtils'

export function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    settingsRepo.get().then(setSettings)
  }, [])

  const handleSave = async () => {
    await settingsRepo.save(settings)
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
  }

  const set = <K extends keyof AppSettings>(key: K, val: AppSettings[K]) =>
    setSettings(s => ({ ...s, [key]: val }))

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Configurações</h1>
          <p className="text-gray-500 text-sm mt-0.5">Regras globais de cálculo e alertas</p>
        </div>
        <Button
          variant={saved ? 'success' : 'primary'}
          onClick={handleSave}
          icon={saved ? <CheckCircle /> : undefined}
        >
          {saved ? 'Guardado!' : 'Guardar'}
        </Button>
      </div>

      {/* Período */}
      <Card className="space-y-4">
        <h3 className="text-sm font-semibold text-gray-700">Período padrão</h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Início do período (dia do mês)</label>
            <input
              type="number" min={1} max={31}
              value={settings.periodoInicioDia}
              onChange={e => set('periodoInicioDia', parseInt(e.target.value))}
              className="w-full text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Fim do período (dia do mês)</label>
            <input
              type="number" min={1} max={31}
              value={settings.periodoFimDia}
              onChange={e => set('periodoFimDia', parseInt(e.target.value))}
              className="w-full text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
        <p className="text-xs text-gray-400">
          Período actual: dia {settings.periodoInicioDia} a dia {settings.periodoFimDia} do mês seguinte
        </p>
      </Card>

      {/* Horas e cálculo */}
      <Card className="space-y-4">
        <h3 className="text-sm font-semibold text-gray-700">Cálculo de horas</h3>
        <div className="grid grid-cols-2 gap-4">
          {[
            {
              label: 'Horas normais diárias (minutos)',
              key: 'horasNormaisDiaDefault' as const,
              help: `Actual: ${minutesToHHMM(settings.horasNormaisDiaDefault)}`,
            },
            {
              label: 'Limiar para contar horas extra (minutos após 8h)',
              key: 'limiarExtraDefault' as const,
              help: `Só conta extra a partir de +${settings.limiarExtraDefault} min`,
            },
            {
              label: 'Pausa manhã permitida (minutos)',
              key: 'pausaManhaPermitidaDefault' as const,
              help: `Actual: ${settings.pausaManhaPermitidaDefault} min`,
            },
            {
              label: 'Tolerância de entrada (minutos)',
              key: 'toleranciaEntradaDefault' as const,
              help: `Atraso só após ${settings.toleranciaEntradaDefault} min`,
            },
            {
              label: 'Tolerância regresso almoço (minutos)',
              key: 'toleranciaRegressoAlmocoDefault' as const,
              help: `Atraso só após ${settings.toleranciaRegressoAlmocoDefault} min além do almoço`,
            },
            {
              label: 'Limite de alerta de extra (minutos)',
              key: 'limiteAlertaExtraMin' as const,
              help: `Alerta se extra > ${minutesToHHMM(settings.limiteAlertaExtraMin)}`,
            },
          ].map(({ label, key, help }) => (
            <div key={key}>
              <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
              <input
                type="number" min={0}
                value={settings[key] as number}
                onChange={e => set(key, parseInt(e.target.value))}
                className="w-full text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-gray-400 mt-1">{help}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Banco de horas */}
      <Card className="space-y-4">
        <h3 className="text-sm font-semibold text-gray-700">Banco de horas</h3>
        <p className="text-xs text-gray-400">
          Limites para avisos (não bloqueiam). Defaults do regime grupal: 2h/dia, 50h/semana, 150h/ano.
        </p>
        <div className="grid grid-cols-2 gap-4">
          {[
            { label: 'Teto diário (minutos)',  key: 'bancoTetoDiarioMin' as const,  help: `Actual: ${minutesToHHMM(settings.bancoTetoDiarioMin)}` },
            { label: 'Teto semanal (minutos)',  key: 'bancoTetoSemanalMin' as const, help: `Actual: ${minutesToHHMM(settings.bancoTetoSemanalMin)}` },
            { label: 'Teto anual (minutos)',    key: 'bancoTetoAnualMin' as const,   help: `Actual: ${minutesToHHMM(settings.bancoTetoAnualMin)}` },
            { label: 'Validade dos depósitos (meses)', key: 'bancoValidadeMeses' as const, help: settings.bancoValidadeMeses > 0 ? `Caducam ao fim de ${settings.bancoValidadeMeses} meses` : 'Sem caducidade (0)' },
          ].map(({ label, key, help }) => (
            <div key={key}>
              <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
              <input
                type="number" min={0}
                value={settings[key] as number}
                onChange={e => set(key, parseInt(e.target.value) || 0)}
                className="w-full text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-gray-400 mt-1">{help}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Feriados */}
      <Card className="space-y-4">
        <h3 className="text-sm font-semibold text-gray-700">Feriados</h3>
        <div className="space-y-2">
          {settings.feriados.map((f, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="date"
                value={f}
                onChange={e => {
                  const newF = [...settings.feriados]
                  newF[i] = e.target.value
                  set('feriados', newF)
                }}
                className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <Button
                size="xs"
                variant="ghost"
                onClick={() => set('feriados', settings.feriados.filter((_, j) => j !== i))}
              >
                ×
              </Button>
            </div>
          ))}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => set('feriados', [...settings.feriados, new Date().toISOString().split('T')[0]])}
          >
            + Adicionar feriado
          </Button>
        </div>
      </Card>
    </div>
  )
}
