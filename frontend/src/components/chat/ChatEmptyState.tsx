import { ArrowRight, Plus, Sparkles } from 'lucide-react'
import Button from '../ui/Button'

export interface ChatEmptyStateProps {
  readyCount: number
  processingCount: number
  disabled: boolean
  onSuggest: (prompt: string) => void
  onUpload: () => void
}

const DEFAULT_SUGGESTIONS = [
  'Summarize key insights and main takeaways across your sources.',
  'What are the critical dates, milestones, and deadlines mentioned?',
  'Compare the pros and cons discussed in the sources.',
  'Identify any risks, gaps, or action items outlined in the material.',
]

export default function ChatEmptyState({
  readyCount,
  processingCount,
  disabled,
  onSuggest,
  onUpload,
}: ChatEmptyStateProps) {
  return (
    <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center px-3 py-8 text-center sm:px-4 sm:py-12 animate-in fade-in duration-200">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-600 shadow-sm dark:border-emerald-800/40 dark:bg-emerald-950/50 dark:text-emerald-400">
        <Sparkles size={24} aria-hidden="true" />
      </div>

      <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-400">
        <Sparkles size={12} />
        <span>RAG Knowledge Assistant</span>
      </div>

      <h2 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
        {readyCount > 0
          ? 'Ask anything across your knowledge base'
          : processingCount > 0
          ? 'Your sources are currently indexing'
          : 'Add your first knowledge source'}
      </h2>

      <p className="mt-2.5 max-w-lg text-xs sm:text-sm leading-relaxed text-slate-500 dark:text-slate-400">
        {readyCount > 0
          ? `Query across ${readyCount} indexed ${
              readyCount === 1 ? 'source' : 'sources'
            }. Every response is grounded with direct citations and verifiable excerpts.`
          : processingCount > 0
          ? `${processingCount} ${
              processingCount === 1 ? 'source is' : 'sources are'
            } generating vector embeddings. You can query contents as soon as indexing finishes.`
          : 'Add PDF, Word, Excel, CSV, PowerPoint, or text files to your workspace to start grounded conversational search.'}
      </p>

      {readyCount > 0 ? (
        <div className="mt-8 grid w-full gap-3 sm:grid-cols-2">
          {DEFAULT_SUGGESTIONS.map((suggestion) => (
            <button
              type="button"
              key={suggestion}
              disabled={disabled}
              onClick={() => onSuggest(suggestion)}
              className="group flex min-h-[72px] items-start justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 text-left text-xs sm:text-sm text-slate-700 shadow-sm transition-all hover:border-emerald-500/50 hover:bg-emerald-50/40 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-800 dark:bg-[#161b22] dark:text-slate-200 dark:hover:border-emerald-500/50 dark:hover:bg-emerald-950/20"
            >
              <span className="leading-snug">{suggestion}</span>
              <ArrowRight
                size={16}
                className="mt-0.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-600 dark:text-slate-500 dark:group-hover:text-emerald-400"
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-6">
          <Button
            variant="primary"
            size="md"
            onClick={onUpload}
            leftIcon={<Plus size={16} aria-hidden="true" />}
          >
            {processingCount > 0 ? 'View knowledge library' : 'Upload knowledge files'}
          </Button>
        </div>
      )}
    </div>
  )
}
