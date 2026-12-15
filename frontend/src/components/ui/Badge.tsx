import { type ReactNode } from 'react'
import { cn } from '../../lib/utils'

export interface BadgeProps {
  variant?: 'default' | 'success' | 'warning' | 'error' | 'info' | 'outline' | 'purple'
  size?: 'sm' | 'md'
  uppercase?: boolean
  icon?: ReactNode
  children: ReactNode
  className?: string
}

export function Badge({
  variant = 'default',
  size = 'md',
  uppercase = true,
  icon,
  children,
  className,
}: BadgeProps) {
  const variants = {
    default: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700',
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50',
    warning: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50',
    error: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/50',
    info: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/50',
    purple: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800/50',
    outline: 'bg-transparent text-slate-600 border-slate-200 dark:text-slate-400 dark:border-slate-700',
  }[variant]

  const sizes = {
    sm: 'text-[10px] px-1.5 py-0.5 gap-1 rounded-md font-medium',
    md: 'text-xs px-2.5 py-1 gap-1.5 rounded-lg font-medium',
  }[size]

  return (
    <span
      className={cn(
        'inline-flex items-center border tracking-wide select-none transition-colors',
        uppercase && 'uppercase',
        variants,
        sizes,
        className
      )}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  )
}

export default Badge
