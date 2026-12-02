import { clsx } from 'clsx'

type Variant = 'gray' | 'green' | 'yellow' | 'red' | 'blue' | 'purple' | 'orange'

interface BadgeProps {
  children: React.ReactNode
  variant?: Variant
  size?: 'sm' | 'md'
  className?: string
}

const variants: Record<Variant, string> = {
  gray:   'bg-gray-100 text-gray-700 border border-gray-200',
  green:  'bg-green-100 text-green-800 border border-green-200',
  yellow: 'bg-yellow-100 text-yellow-800 border border-yellow-200',
  red:    'bg-red-100 text-red-800 border border-red-200',
  blue:   'bg-blue-100 text-blue-800 border border-blue-200',
  purple: 'bg-purple-100 text-purple-800 border border-purple-200',
  orange: 'bg-orange-100 text-orange-800 border border-orange-200',
}

export function Badge({ children, variant = 'gray', size = 'sm', className }: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full font-medium',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-sm',
        variants[variant],
        className,
      )}
    >
      {children}
    </span>
  )
}
