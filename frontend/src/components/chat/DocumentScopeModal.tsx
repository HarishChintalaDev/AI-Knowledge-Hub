import { useState, useMemo } from 'react'
import { FileText, Search } from 'lucide-react'
import Modal from '../ui/Modal'
import Button from '../ui/Button'
import type { DocumentItem } from '../../types'

export interface DocumentScopeModalProps {
  isOpen: boolean
  documents: DocumentItem[]
  selectedDocIds: string[]
  isCreating: boolean
  confirmLabel?: string
  error?: string
  onClose: () => void
  onToggleDoc: (id: string) => void
  onSelectAll: () => void
  onClearAll: () => void
  onConfirm: () => void
}

export default function DocumentScopeModal({
  isOpen,
  documents,
  selectedDocIds,
  isCreating,
  confirmLabel,
  error,
  onClose,
  onToggleDoc,
  onSelectAll,
  onClearAll,
  onConfirm,
}: DocumentScopeModalProps) {
  const [search, setSearch] = useState('')

  const readyDocuments = useMemo(
    () => documents.filter((doc) => doc.status === 'ready'),
    [documents]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return readyDocuments
    return readyDocuments.filter((doc) => doc.name.toLowerCase().includes(q))
  }, [readyDocuments, search])

  return (
    <Modal
      isOpen={isOpen}
      title="Choose documents for chat"
      description="Select specific files, or leave unchecked to search across the entire workspace."
      onClose={onClose}
      busy={isCreating}
      size="md"
    >
      <div className="space-y-4">
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/40 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Search & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              placeholder="Filter ready documents..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 outline-none placeholder:text-slate-400 focus:border-emerald-500 dark:border-slate-800 dark:bg-[#0d1117] dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0 text-xs">
            <button
              type="button"
              onClick={onSelectAll}
              className="font-medium text-emerald-600 hover:underline dark:text-emerald-400"
            >
              Select all
            </button>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <button
              type="button"
              onClick={onClearAll}
              className="text-slate-500 hover:underline dark:text-slate-400"
            >
              Clear
            </button>
          </div>
        </div>

        {/* Document Checklist */}
        <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
          {filtered.length > 0 ? (
            filtered.map((doc) => {
              const isChecked = selectedDocIds.includes(doc.id)
              return (
                <label
                  key={doc.id}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 transition-colors ${
                    isChecked
                      ? 'border-emerald-500 bg-emerald-50/50 dark:border-emerald-500/60 dark:bg-emerald-950/30'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => onToggleDoc(doc.id)}
                    className="h-4 w-4 shrink-0 rounded accent-emerald-600"
                  />
                  <FileText size={15} className="shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                    {doc.name}
                  </span>
                </label>
              )
            })
          ) : (
            <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              {readyDocuments.length === 0
                ? 'No documents are indexed yet. Upload documents in the library first.'
                : 'No files match your search query.'}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800/80">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {selectedDocIds.length > 0 && selectedDocIds.length < readyDocuments.length
              ? `${selectedDocIds.length} of ${readyDocuments.length} selected`
              : 'All files (queries entire library)'}
          </span>

          <div className="flex flex-wrap-reverse sm:flex-nowrap items-center justify-end gap-2 w-full sm:w-auto">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onClose}
              disabled={isCreating}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={onConfirm}
              isLoading={isCreating}
              disabled={isCreating || readyDocuments.length === 0}
            >
              {confirmLabel || 'Apply scope'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
