import { X } from 'lucide-react'
import type { DocumentItem, Provider, Workspace } from '../../types'
import type { ModelCatalogState } from '../../lib/useModelCatalog'
import ModelSelector from '../ModelSelector'

export interface SourceExcerptsProps {
  workspace?: Workspace
  provider: Provider | null
  catalogState?: ModelCatalogState
  scopedDocuments?: DocumentItem[]
  totalDocumentCount?: number
  isSpecificScope?: boolean
  onNavigateToDocuments?: () => void
  onOpenModelSettings?: () => void
  onOpenScopeModal?: () => void
  isMobileDrawer?: boolean
  onCloseMobileDrawer?: () => void
}

export default function SourceExcerpts({
  provider,
  catalogState,
  onOpenModelSettings,
  isMobileDrawer = false,
  onCloseMobileDrawer,
}: SourceExcerptsProps) {
  const content = (
    <div className="flex h-full flex-col justify-between p-5 text-xs text-slate-700 dark:text-slate-300">
      <div className="space-y-6">
        {/* Mobile Close Header */}
        {isMobileDrawer && (
          <div className="flex items-center justify-between border-b border-slate-200/80 pb-3 dark:border-slate-800/80">
            <h3 className="font-semibold text-slate-900 dark:text-white">Knowledge in this chat</h3>
            <button
              type="button"
              onClick={onCloseMobileDrawer}
              className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close panel"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Answer Model Section */}
        <div>
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Active Model
          </p>
          {catalogState && (
            <ModelSelector
              active={provider}
              catalogState={catalogState}
              onOpenSettings={onOpenModelSettings}
            />
          )}
        </div>


      </div>
    </div>
  )

  if (isMobileDrawer) {
    return (
      <div
        onClick={onCloseMobileDrawer}
        className="fixed inset-0 z-40 flex justify-start bg-slate-950/65 backdrop-blur-md animate-in fade-in duration-200"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="h-full w-80 max-w-[85vw] bg-white shadow-2xl dark:bg-[#161b22] animate-in slide-in-from-left duration-200"
        >
          {content}
        </div>
      </div>
    )
  }

  return (
    <aside
      aria-label="Knowledge context"
      className="hidden w-64 shrink-0 flex-col overflow-y-auto border-r border-slate-200/80 bg-slate-50/60 dark:border-slate-800/80 dark:bg-[#11161d]/60 xl:flex 2xl:w-72"
    >
      {content}
    </aside>
  )
}
