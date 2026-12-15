import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Trash2, X } from 'lucide-react'
import Button from './ui/Button'
import Input from './ui/Input'

export interface DeleteWorkspaceModalProps {
  isOpen: boolean
  workspaceName: string
  memberCount: number
  isLoading?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export default function DeleteWorkspaceModal({
  isOpen,
  workspaceName,
  memberCount,
  isLoading = false,
  onConfirm,
  onCancel,
}: DeleteWorkspaceModalProps) {
  const [typedConfirmation, setTypedConfirmation] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isOpen) {
      setTypedConfirmation('')
      const timer = setTimeout(() => {
        inputRef.current?.focus()
      }, 60)
      return () => clearTimeout(timer)
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        onCancel()
      }
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, isLoading, onCancel])

  if (!isOpen || typeof document === 'undefined') return null

  const isConfirmed = typedConfirmation.trim() === workspaceName.trim()

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-workspace-title"
      aria-describedby="delete-workspace-description"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) onCancel()
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[calc(100dvh-1.5rem)] overflow-y-auto transform rounded-2xl border border-rose-200/80 bg-white p-5 sm:p-6 shadow-2xl transition-all dark:border-rose-900/50 dark:bg-[#161b22] dark:text-slate-100 animate-in zoom-in-95 duration-150"
      >
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 border border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20">
            <Trash2 size={22} aria-hidden="true" />
          </div>

          <div className="flex-1 min-w-0">
            <h3 id="delete-workspace-title" className="text-base font-bold text-slate-900 dark:text-white">
              Delete Organization: {workspaceName}?
            </h3>
            <p id="delete-workspace-description" className="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              This action <strong className="text-rose-600 dark:text-rose-400">cannot be undone</strong>. All documents, vector embeddings, chat histories, and memberships ({memberCount} user{memberCount === 1 ? '' : 's'}) will be permanently erased.
            </p>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close dialog"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 rounded-xl border border-rose-200/70 bg-rose-50/60 p-3.5 text-xs leading-relaxed text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/20 dark:text-rose-300">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle size={15} className="shrink-0" />
            <span>Type to confirm deletion</span>
          </div>
          <p className="mt-1">
            To prevent accidental deletion, please type <strong className="font-mono underline select-all">{workspaceName}</strong> below:
          </p>
        </div>

        <div className="mt-4">
          <Input
            ref={inputRef}
            type="text"
            value={typedConfirmation}
            onChange={(e) => setTypedConfirmation(e.target.value)}
            placeholder={`Type "${workspaceName}" to confirm`}
            disabled={isLoading}
            className="font-mono text-sm"
          />
        </div>

        <div className="mt-6 flex flex-wrap-reverse sm:flex-nowrap items-center justify-end gap-2.5 sm:gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onCancel}
            disabled={isLoading}
          >
            Cancel
          </Button>

          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={onConfirm}
            disabled={!isConfirmed || isLoading}
            isLoading={isLoading}
          >
            {isLoading ? 'Deleting organization...' : 'Permanently delete organization'}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  )
}
