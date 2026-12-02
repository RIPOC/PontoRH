interface ScheduleValues {
  horasNormaisDia: number
  horarioEntrada: string
  horarioSaida: string
  duracaoAlmocoMin: number
  horarioInicioAlmoco: string
  horarioFimAlmoco: string
  toleranciaEntradaMin: number
  toleranciaRegressoAlmocoMin: number
  pausaManhaPermitidaMin: number
  limiarExtraMin: number
}

interface Props {
  values: ScheduleValues
  onChange: (patch: Partial<ScheduleValues>) => void
}

function Field({ label, hint, children }: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-700 mb-1">{label}</label>
      {children}
      {hint && <p className="text-xs text-gray-400 mt-0.5">{hint}</p>}
    </div>
  )
}

function TimeInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      type="time"
      value={value}
      onChange={e => onChange(e.target.value)}
      className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
    />
  )
}

function NumInput({ value, onChange, min = 0, max = 9999, step = 1 }: {
  value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number
}) {
  return (
    <input
      type="number"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={e => onChange(Number(e.target.value))}
      className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
    />
  )
}

export function ScheduleForm({ values, onChange }: Props) {
  const horasH = Math.floor(values.horasNormaisDia / 60)
  const horasM = values.horasNormaisDia % 60

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Entrada prevista">
          <TimeInput value={values.horarioEntrada} onChange={v => onChange({ horarioEntrada: v })} />
        </Field>
        <Field label="Saída prevista">
          <TimeInput value={values.horarioSaida} onChange={v => onChange({ horarioSaida: v })} />
        </Field>
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-700 mb-1">Horas normais / dia</label>
        <div className="flex items-center gap-2">
          <NumInput value={horasH} min={0} max={23}
            onChange={h => onChange({ horasNormaisDia: h * 60 + horasM })} />
          <span className="text-sm text-gray-500">h</span>
          <NumInput value={horasM} min={0} max={59}
            onChange={m => onChange({ horasNormaisDia: horasH * 60 + m })} />
          <span className="text-sm text-gray-500">min</span>
        </div>
      </div>

      <div className="border-t border-gray-100 pt-4">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Almoço</p>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Início">
            <TimeInput value={values.horarioInicioAlmoco} onChange={v => onChange({ horarioInicioAlmoco: v })} />
          </Field>
          <Field label="Fim">
            <TimeInput value={values.horarioFimAlmoco} onChange={v => onChange({ horarioFimAlmoco: v })} />
          </Field>
          <Field label="Duração (min)" hint="Duração padrão do almoço">
            <NumInput value={values.duracaoAlmocoMin} min={0} max={180}
              onChange={v => onChange({ duracaoAlmocoMin: v })} />
          </Field>
        </div>
      </div>

      <div className="border-t border-gray-100 pt-4">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Tolerâncias e Limiares</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tol. entrada (min)" hint="Atraso manhã ignorado até este limite">
            <NumInput value={values.toleranciaEntradaMin} min={0} max={60}
              onChange={v => onChange({ toleranciaEntradaMin: v })} />
          </Field>
          <Field label="Tol. almoço (min)" hint="Atraso regresso almoço ignorado até este limite">
            <NumInput value={values.toleranciaRegressoAlmocoMin} min={0} max={60}
              onChange={v => onChange({ toleranciaRegressoAlmocoMin: v })} />
          </Field>
          <Field label="Pausa manhã (min)" hint="Duração máxima de pausa de manhã sem alerta">
            <NumInput value={values.pausaManhaPermitidaMin} min={0} max={60}
              onChange={v => onChange({ pausaManhaPermitidaMin: v })} />
          </Field>
          <Field label="Limiar extra (min)" hint="Mínimo de minutos além das horas normais para contar como extra">
            <NumInput value={values.limiarExtraMin} min={0} max={120}
              onChange={v => onChange({ limiarExtraMin: v })} />
          </Field>
        </div>
      </div>
    </div>
  )
}

export type { ScheduleValues }
