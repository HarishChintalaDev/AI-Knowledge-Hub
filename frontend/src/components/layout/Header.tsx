import { Building2, Menu, Moon, Sun } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'
import type { Workspace } from '../../types'
import { Badge } from '../ui/Badge'

export interface HeaderProps {
  workspace: Workspace
  onOpenMobileNav: () => void
}

export default function Header({
  workspace,
  onOpenMobileNav,
}: HeaderProps) {
  const { theme, toggleTheme } = useTheme()

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 w-full items-center justify-between border-b border-slate-200/80 bg-white/80 px-3 sm:px-6 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0d1117]/80">
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 md:hidden dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          aria-label="Open sidebar navigation"
        >
          <Menu size={20} aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <span className="hidden h-7 w-7 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 sm:grid">
            <Building2 size={15} aria-hidden="true" />
          </span>
          <div className="flex items-center gap-2 min-w-0">
            <span className="truncate text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200" title={workspace.name}>
              {workspace.name}
            </span>
            <Badge variant="outline" size="sm" uppercase={false} className="hidden sm:inline-flex capitalize shrink-0">
              {workspace.role}
            </Badge>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={toggleTheme}
          className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
        </button>
      </div>
    </header>
  )
}
