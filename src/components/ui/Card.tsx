import { clsx } from 'clsx'

interface CardProps {
  children: React.ReactNode
  className?: string
  padding?: boolean
}

export function Card({ children, className, padding = true }: CardProps) {
  return (
    <div className={clsx('bg-white rounded-lg border border-gray-200 shadow-sm', padding && 'p-4', className)}>
      {children}
    </div>
  )
}

interface StatCardProps {
  label: string
  value: string | number
  sub?: string
  icon?: React.ReactNode
  color?: 'blue' | 'green' | 'red' | 'yellow' | 'purple' | 'gray'
  className?: string
}

const colorMap = {
  blue:   { bg: 'bg-blue-50',   icon: 'text-blue-600',   value: 'text-blue-700' },
  green:  { bg: 'bg-green-50',  icon: 'text-green-600',  value: 'text-green-700' },
  red:    { bg: 'bg-red-50',    icon: 'text-red-600',    value: 'text-red-700' },
  yellow: { bg: 'bg-yellow-50', icon: 'text-yellow-600', value: 'text-yellow-700' },
  purple: { bg: 'bg-purple-50', icon: 'text-purple-600', value: 'text-purple-700' },
  gray:   { bg: 'bg-gray-50',   icon: 'text-gray-500',   value: 'text-gray-700' },
}

export function StatCard({ label, value, sub, icon, color = 'blue', className }: StatCardProps) {
  const c = colorMap[color]
  return (
    <div className={clsx('bg-white rounded-lg border border-gray-200 shadow-sm p-4', className)}>
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide truncate">{label}</p>
          <p className={clsx('text-2xl font-bold mt-1', c.value)}>{value}</p>
          {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
        </div>
        {icon && (
          <div className={clsx('p-2 rounded-lg', c.bg)}>
            <span className={c.icon}>{icon}</span>
          </div>
        )}
      </div>
    </div>
  )
}
