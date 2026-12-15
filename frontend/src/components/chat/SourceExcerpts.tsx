import { useEffect } from 'react'
import { FileText, Filter, FolderOpen, X } from 'lucide-react'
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
  scopedDocuments = [],
  totalDocumentCount = 0,
  isSpecificScope = false,
  onNavigateToDocuments,
  onOpenModelSettings,
  onOpenScopeModal,
  isMobileDrawer = false,
  onCloseMobileDrawer,
}: SourceExcerptsProps) {
  useEffect(() => {
    if (!isMobileDrawer) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobileDrawer?.()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMobileDrawer, onCloseMobileDrawer])

  const content = (
    <div className="flex h-full flex-col justify-between overflow-y-auto p-4 sm:p-5 text-xs text-slate-700 dark:text-slate-300">
      <div className="space-y-6">
        {/* Mobile Close Header */}
        {isMobileDrawer && (
          <div className="flex items-center justify-between border-b border-slate-200/80 pb-3 dark:border-slate-800/80">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Knowledge in this chat</h3>
            <button
              type="button"
              onClick={onCloseMobileDrawer}
              className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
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

        {/* Grounded Knowledge Scope Section */}
        <div className="space-y-2.5 border-t border-slate-200/80 pt-5 dark:border-slate-800/80">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Knowledge Scope
            </p>
            {onOpenScopeModal && totalDocumentCount > 0 && (
              <button
                type="button"
                onClick={onOpenScopeModal}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 hover:underline dark:text-emerald-400"
              >
                <Filter size={11} aria-hidden="true" />
                <span>Filter</span>
              </button>
            )}
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-[#161b22]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {isSpecificScope
                  ? `${scopedDocuments.length} selected file${scopedDocuments.length === 1 ? '' : 's'}`
                  : 'Entire library'}
              </span>
              <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                {scopedDocuments.length}/{totalDocumentCount} ready
              </span>
            </div>

            {scopedDocuments.length > 0 ? (
              <ul className="mt-2.5 max-h-52 space-y-1.5 overflow-y-auto pr-1">
                {scopedDocuments.slice(0, 12).map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center gap-2 rounded-lg bg-slate-50/80 px-2 py-1.5 text-[11px] text-slate-700 dark:bg-slate-900/50 dark:text-slate-300"
                    title={doc.name}
                  >
                    <FileText size={12} className="shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{doc.name}</span>
                  </li>
                ))}
                {scopedDocuments.length > 12 && (
                  <li className="px-2 py-1 text-[10px] text-slate-400">
                    +{scopedDocuments.length - 12} more indexed files
                  </li>
                )}
              </ul>
            ) : (
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                No indexed documents ready in this workspace yet.
              </p>
            )}

            {onNavigateToDocuments && (
              <button
                type="button"
                onClick={onNavigateToDocuments}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <FolderOpen size={12} aria-hidden="true" />
                <span>Manage documents</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )

  if (isMobileDrawer) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Knowledge in this chat"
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
      className="hidden w-[272px] shrink-0 flex-col overflow-y-auto border-r border-slate-200/80 bg-slate-50/60 dark:border-slate-800/80 dark:bg-[#11161d]/60 xl:flex 2xl:w-80"
    >
      {content}
    </aside>
  )
}
