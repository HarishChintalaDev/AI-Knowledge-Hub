import { type HTMLAttributes, type ReactNode } from 'react'
import { cn } from '../../lib/utils'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode
  hover?: boolean
  variant?: 'default' | 'elevated' | 'glass' | 'subtle'
}

export function Card({
  children,
  hover = false,
  variant = 'default',
  className,
  ...props
}: CardProps) {
  const variants = {
    default: 'border border-slate-200/80 bg-white shadow-sm dark:border-slate-800/80 dark:bg-[#161b22]',
    elevated: 'border border-slate-200/90 bg-white shadow-md shadow-slate-200/50 dark:border-slate-800 dark:bg-[#161b22] dark:shadow-none',
    glass: 'border border-slate-200/60 bg-white/80 backdrop-blur-md dark:border-slate-800/60 dark:bg-[#161b22]/80',
    subtle: 'border border-slate-100 bg-slate-50/70 dark:border-slate-800/60 dark:bg-slate-900/40',
  }[variant]

  return (
    <div
      className={cn(
        'rounded-2xl p-5 transition-all duration-150',
        variants,
        hover && 'hover:border-emerald-500/50 hover:shadow-md cursor-pointer',
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export default Card
