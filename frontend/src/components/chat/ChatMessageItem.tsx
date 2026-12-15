import { useState, useRef, useEffect, useMemo } from 'react'
import { Check, ChevronDown, Copy, FileText, LoaderCircle, Pencil, RotateCcw, Sparkles } from 'lucide-react'
import MarkdownMessage from '../MarkdownMessage'
import type { Citation, Message } from '../../types'
import { cn } from '../../lib/utils'

export interface ChatMessageItemProps {
  message: Message
  streaming: boolean
  busy: boolean
  onUseDraft: (content: string) => void
  onAskAgain: (message: Message) => void
  onOpenSourceExcerpt?: (citationIndex: number) => void
}

export default function ChatMessageItem({
  message,
  streaming,
  busy,
  onUseDraft,
  onAskAgain,
  onOpenSourceExcerpt,
}: ChatMessageItemProps) {
  const [expandedDoc, setExpandedDoc] = useState<string | null>(null)
  const [highlightedCitation, setHighlightedCitation] = useState<number | null>(null)
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    return () => clearTimeout(copyTimer.current)
  }, [])

  const sources = useMemo(() => {
    if (!message.citations || message.citations.length === 0) return []

    // Parse citation numbers actually referenced in the message content (e.g. [1], [2], [1, 2])
    const citedIndices = new Set<number>()
    const matches = (message.content || '').matchAll(/\[([0-9,\s–-]+)\]/g)
    for (const match of matches) {
      const parts = match[1].split(/[,–\s-]+/)
      for (const part of parts) {
        const num = parseInt(part, 10)
        if (!isNaN(num)) citedIndices.add(num)
      }
    }

    // If message contains inline citations, show only those actually cited;
    // Otherwise fallback to all available citations (e.g. during initial stream or narrative prose)
    const activeCitations = citedIndices.size > 0
      ? message.citations.filter((c) => citedIndices.has(c.index))
      : message.citations

    const groups = new Map<string, { key: string; name: string; citations: Citation[] }>()
    for (const citation of activeCitations) {
      const key = citation.document_id || citation.document_name
      const group = groups.get(key) || { key, name: citation.document_name || 'Document', citations: [] }
      if (!group.citations.some((item) => item.index === citation.index)) {
        group.citations.push(citation)
      }
      groups.set(key, group)
    }
    return Array.from(groups.values())
  }, [message.citations, message.content])

  const handleCopy = async () => {
    clearTimeout(copyTimer.current)
    try {
      await navigator.clipboard.writeText(message.content)
      setCopied(true)
      copyTimer.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const handleCitationClick = (index: number) => {
    const source = sources.find((item) => item.citations.some((c) => c.index === index))
    if (source) {
      setExpandedDoc(source.key)
      setHighlightedCitation(index)
    }
    onOpenSourceExcerpt?.(index)
  }

  useEffect(() => {
    if (highlightedCitation == null) return
    const excerptEl = document.getElementById(`citation-${message.id}-${highlightedCitation}`)
    excerptEl?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    excerptEl?.focus({ preventScroll: true })
  }, [expandedDoc, highlightedCitation, message.id])

  const actionButtonClass =
    'inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-[11px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'

  // User message rendering
  if (message.role === 'user') {
    return (
      <article aria-label="Your query" className="flex flex-col items-end animate-in fade-in duration-150">
        <div className="max-w-[92%] sm:max-w-[80%] rounded-2xl rounded-tr-sm bg-emerald-600 px-4 py-3 text-xs sm:text-sm leading-relaxed text-white shadow-sm dark:bg-emerald-700">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>

        <div className="mt-1 flex items-center gap-1">
          <button
            type="button"
            onClick={handleCopy}
            className={actionButtonClass}
            aria-label="Copy query text"
          >
            {copied ? <Check size={13} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            type="button"
            onClick={() => onUseDraft(message.content)}
            disabled={busy}
            className={actionButtonClass}
            title="Load this query into the message input"
          >
            <Pencil size={13} aria-hidden="true" />
            <span>Use as draft</span>
          </button>
        </div>
      </article>
    )
  }

  // Assistant message rendering
  return (
    <article
      aria-label="Document answer"
      aria-busy={streaming}
      className="flex min-w-0 items-start gap-3 animate-in fade-in duration-150"
    >
      <div className="mt-0.5 hidden h-8 w-8 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 sm:grid border border-emerald-100 dark:border-emerald-900/40">
        <Sparkles size={16} aria-hidden="true" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Knowledge Assistant
          </span>
          {message.model && (
            <span className="max-w-full truncate rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              {message.model}
            </span>
          )}
        </div>

        {/* Grounded Source & Page Attribution Chips */}
        {sources.length > 0 && !streaming && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5 animate-in fade-in duration-200">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Source:
            </span>
            {sources.map((source) => {
              const pages = Array.from(
                new Set(source.citations.map((c) => c.page).filter((p): p is number => p != null))
              ).sort((a, b) => a - b)
              const pageLabel = pages.length > 0 ? `Page ${pages.join(', ')}` : (source.citations[0]?.section || 'Document')
              return (
                <button
                  key={source.key}
                  type="button"
                  onClick={() => {
                    setExpandedDoc(source.key)
                    const firstCit = source.citations[0]
                    if (firstCit) setHighlightedCitation(firstCit.index)
                  }}
                  title={`Click to view verified excerpts from ${source.name}`}
                  className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-50/80 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 shadow-sm transition hover:bg-emerald-100 hover:border-emerald-500/40 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                >
                  <FileText size={11} className="shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span className="max-w-[150px] sm:max-w-[240px] truncate font-semibold">{source.name}</span>
                  <span className="shrink-0 text-emerald-500 dark:text-emerald-400">·</span>
                  <span className="shrink-0 font-bold text-emerald-700 dark:text-emerald-300">{pageLabel}</span>
                </button>
              )
            })}
          </div>
        )}

        {streaming && !message.content ? (
          <div role="status" className="flex items-center gap-2 py-3 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            <LoaderCircle size={15} className="animate-spin text-emerald-600" aria-hidden="true" />
            Retrieving documents and drafting answer...
          </div>
        ) : (
          <div className="prose-container max-w-full overflow-x-hidden rounded-2xl border border-slate-200/70 bg-white/70 p-3.5 sm:p-6 lg:p-7 shadow-sm dark:border-slate-800/80 dark:bg-[#161b22]/70">
            <MarkdownMessage
              content={message.content}
              streaming={streaming}
              citations={message.citations}
              onCitationClick={handleCitationClick}
            />
          </div>
        )}

        {!streaming && !message.content && (
          <p className="text-xs text-slate-400 dark:text-slate-500">
            No response could be generated. Try asking with a different phrasing.
          </p>
        )}

        {/* Source Citations Section */}
        {sources.length > 0 && (
          <div className="mt-4">
            <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Verified Sources ({sources.length})
            </h4>

            <div className="space-y-1.5">
              {sources.map((source) => {
                const isExpanded = expandedDoc === source.key
                const sourceContainerId = `source-${message.id}-${source.key}`
                const pages = Array.from(
                  new Set(source.citations.map((c) => c.page).filter((p): p is number => p != null))
                ).sort((a, b) => a - b)
                const pageLabel = pages.length > 0 ? `Page ${pages.join(', ')}` : (source.citations[0]?.section || '')

                return (
                  <div
                    key={source.key}
                    className="overflow-hidden rounded-xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-[#161b22]"
                  >
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={sourceContainerId}
                      onClick={() => setExpandedDoc(isExpanded ? null : source.key)}
                      className="flex min-h-[40px] w-full items-center justify-between gap-2 px-3 py-2 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <FileText size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        <span className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                          {source.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        {pageLabel && (
                          <span className="max-w-[90px] sm:max-w-[160px] truncate rounded-md border border-emerald-200/80 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-300">
                            {pageLabel}
                          </span>
                        )}
                        <span className="hidden sm:inline text-[10px] text-slate-500 dark:text-slate-400">
                          {source.citations.length} {source.citations.length === 1 ? 'excerpt' : 'excerpts'}
                        </span>
                        <ChevronDown
                          size={13}
                          className={cn('text-slate-400 transition-transform', isExpanded && 'rotate-180')}
                          aria-hidden="true"
                        />
                      </div>
                    </button>

                    {isExpanded && (
                      <div
                        id={sourceContainerId}
                        className="space-y-2 border-t border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-[#0d1117]"
                      >
                        {source.citations.map((citation) => (
                          <div
                            key={citation.index}
                            id={`citation-${message.id}-${citation.index}`}
                            tabIndex={-1}
                            className={cn(
                              'rounded-lg border p-2.5 transition-colors',
                              highlightedCitation === citation.index
                                ? 'border-emerald-500 bg-emerald-50/50 dark:border-emerald-500/50 dark:bg-emerald-950/20'
                                : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#161b22]'
                            )}
                          >
                            <p className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              <span className="flex items-center gap-1.5">
                                <span className="rounded bg-emerald-100 px-1 py-0.5 font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                  [{citation.index}]
                                </span>
                                <span className="text-slate-900 dark:text-slate-100 font-bold">
                                  {citation.page != null ? `Page ${citation.page}` : citation.section || 'Excerpt'}
                                </span>
                              </span>
                              <span className="max-w-[160px] sm:max-w-[220px] truncate text-[10px] font-normal text-slate-400 dark:text-slate-500">
                                {citation.document_name}
                              </span>
                            </p>
                            <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                              "{citation.excerpt}"
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Action Toolbar */}
        {!streaming && (
          <div className="mt-2.5 flex items-center gap-1">
            {message.content && (
              <button
                type="button"
                onClick={handleCopy}
                className={actionButtonClass}
                aria-label="Copy assistant answer"
              >
                {copied ? <Check size={13} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                <span>{copied ? 'Copied' : 'Copy answer'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onAskAgain(message)}
              disabled={busy}
              className={actionButtonClass}
              title="Resend this prompt"
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Ask again</span>
            </button>
          </div>
        )}
      </div>
    </article>
  )
}
