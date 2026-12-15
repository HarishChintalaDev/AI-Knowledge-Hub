import { useState, useMemo, useEffect } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  Loader2,
  Moon,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Trash2,
  User,
  Wand2,
  X,
} from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import type { ModelCatalogState } from '../lib/useModelCatalog'
import type { Conversation, Provider, User as UserType, Workspace } from '../types'
import { PROMPT_COMMANDS } from '../lib/promptCommands'
import { api } from '../lib/api'
import ConfirmModal from './ConfirmModal'

interface SettingsModalProps {
  isOpen: boolean
  onClose: () => void
  user: UserType
  provider: Provider | null
  catalogState?: ModelCatalogState
  onSignOut: () => void
  onOpenModelsHub?: () => void
  onSelectPromptCommand?: (command: string) => void
  workspace?: Workspace
  conversations?: Conversation[]
  onDeleteAllChats?: () => Promise<void>
}

type SettingsTab = 'general' | 'models' | 'prompts' | 'data' | 'account'

export default function SettingsModal({
  isOpen,
  onClose,
  user,
  provider,
  catalogState,
  onSignOut,
  onOpenModelsHub,
  onSelectPromptCommand,
  workspace,
  conversations = [],
  onDeleteAllChats,
}: SettingsModalProps) {
  const { theme, toggleTheme } = useTheme()
  const [activeTab, setActiveTab] = useState<SettingsTab>('general')
  const [searchQuery, setSearchQuery] = useState('')
  const [chatWidthMode, setChatWidthMode] = useState<'compact' | 'wide' | 'full'>(() => {
    try {
      const saved = localStorage.getItem('ai_chat_width_mode')
      if (saved === 'compact' || saved === 'wide' || saved === 'full') return saved
    } catch {
      // ignore
    }
    return 'wide'
  })
  const [enableDictation, setEnableDictation] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('rag_pref_enable_dictation')
      return saved === null ? true : saved === 'true'
    } catch {
      return true
    }
  })
  const [promptSearch, setPromptSearch] = useState('')
  const [copiedCommand, setCopiedCommand] = useState<string | null>(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [isDeletingAll, setIsDeletingAll] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null)

  const updateChatWidthPref = (mode: 'compact' | 'wide' | 'full') => {
    setChatWidthMode(mode)
    try {
      localStorage.setItem('ai_chat_width_mode', mode)
      window.dispatchEvent(new Event('rag:preferences-changed'))
    } catch {
      // ignore
    }
  }

  const toggleDictationPref = () => {
    setEnableDictation((prev) => {
      const next = !prev
      try {
        localStorage.setItem('rag_pref_enable_dictation', String(next))
        window.dispatchEvent(new Event('rag:preferences-changed'))
      } catch {
        // ignore
      }
      return next
    })
  }

  const providers = catalogState?.catalog?.providers || []

  const filteredCommands = useMemo(() => {
    if (!promptSearch.trim()) return PROMPT_COMMANDS
    const q = promptSearch.toLowerCase()
    return PROMPT_COMMANDS.filter(
      (c) =>
        c.command.toLowerCase().includes(q) ||
        c.label.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
    )
  }, [promptSearch])

  const normalizedSearch = searchQuery.trim().toLowerCase()
  const visibleTabs = useMemo(() => {
    const tabMeta: { id: SettingsTab; keywords: string }[] = [
      { id: 'general', keywords: 'general appearance theme dark light layout width compact wide full dictation speech voice model active' },
      { id: 'models', keywords: 'models keys providers api openai anthropic gemini groq deepseek kimi openrouter' },
      { id: 'prompts', keywords: 'prompt commands slash handbook summarize deepdive table code' },
      { id: 'data', keywords: 'data controls privacy export cache delete all chats storage vector' },
      { id: 'account', keywords: 'account profile user name email status sign out logout' },
    ]
    if (!normalizedSearch) return new Set<SettingsTab>(tabMeta.map((t) => t.id))
    return new Set<SettingsTab>(
      tabMeta.filter((t) => t.keywords.includes(normalizedSearch)).map((t) => t.id)
    )
  }, [normalizedSearch])

  useEffect(() => {
    if (!normalizedSearch || visibleTabs.size === 0) return
    if (!visibleTabs.has(activeTab)) {
      const first = Array.from(visibleTabs)[0]
      if (first) setActiveTab(first)
    }
  }, [normalizedSearch, visibleTabs, activeTab])

  useEffect(() => {
    if (!isOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showDeleteConfirm) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose, showDeleteConfirm])

  if (!isOpen || typeof document === 'undefined') return null

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd)
      setCopiedCommand(cmd)
      setTimeout(() => setCopiedCommand(null), 2000)
    } catch {
      // ignore
    }
  }

  const handleConfirmDeleteAll = async () => {
    setIsDeletingAll(true)
    try {
      if (onDeleteAllChats) {
        await onDeleteAllChats()
      } else if (workspace?.id) {
        try {
          await api.deleteAllConversations(workspace.id)
        } catch {
          if (conversations.length > 0) {
            await Promise.allSettled(conversations.map((c) => api.deleteConversation(c.id)))
          }
        }
      }
      setShowDeleteConfirm(false)
      setFeedbackMessage('All conversations have been deleted successfully.')
      setTimeout(() => setFeedbackMessage(null), 4000)
    } catch (err) {
      console.error('Failed to delete conversations:', err)
      setFeedbackMessage('Failed to delete all conversations. Please try again.')
      setTimeout(() => setFeedbackMessage(null), 4000)
    } finally {
      setIsDeletingAll(false)
    }
  }

  const handleExportData = async () => {
    if (!conversations || conversations.length === 0) {
      setFeedbackMessage('No conversations available to export.')
      setTimeout(() => setFeedbackMessage(null), 3000)
      return
    }

    setIsExporting(true)
    try {
      const fullConvs = await Promise.all(
        conversations.map(async (conv) => {
          try {
            return await api.conversation(conv.id)
          } catch {
            return conv
          }
        })
      )

      const exportPayload = {
        app: 'AI Knowledge Hub - RAG System',
        exported_at: new Date().toISOString(),
        workspace: {
          id: workspace?.id,
          name: workspace?.name,
          allowed_domain: workspace?.allowed_domain,
        },
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
        },
        stats: {
          total_conversations: fullConvs.length,
          total_messages: fullConvs.reduce((acc, c) => acc + (c.messages?.length || 0), 0),
        },
        conversations: fullConvs,
      }

      const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const safeWsName = (workspace?.name || 'workspace')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
      a.download = `rag-conversations-${safeWsName}-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)

      setFeedbackMessage(`Exported ${fullConvs.length} conversation(s) successfully.`)
      setTimeout(() => setFeedbackMessage(null), 4000)
    } catch (err) {
      console.error('Failed to export conversations:', err)
      setFeedbackMessage('Failed to export conversations. Please try again.')
      setTimeout(() => setFeedbackMessage(null), 4000)
    } finally {
      setIsExporting(false)
    }
  }

  const handleClearCache = () => {
    try {
      if (workspace?.id) {
        localStorage.removeItem(`rag_pinned_${workspace.id}`)
      }
      localStorage.removeItem('rag_favorite_models')
      localStorage.removeItem('rag_prompt_history')
      setFeedbackMessage('Local client cache and preferences cleared.')
      setTimeout(() => setFeedbackMessage(null), 3000)
    } catch (err) {
      console.error('Failed to clear cache:', err)
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div
        className="relative flex flex-col sm:flex-row h-[90dvh] sm:h-[620px] max-h-[92dvh] w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#30363d] dark:bg-[#181818] dark:text-slate-100 animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Sidebar Navigation */}
        <aside className="w-full sm:w-56 shrink-0 border-b sm:border-b-0 sm:border-r border-slate-200 bg-slate-50/70 p-3 sm:p-3.5 flex flex-col justify-between dark:border-[#2b2b2b] dark:bg-[#121212]">
          <div className="space-y-2 sm:space-y-3">
            <div className="flex items-center justify-between pb-1">
              <button
                type="button"
                onClick={onClose}
                className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-[#262626] dark:hover:text-slate-200 transition"
                aria-label="Close settings"
              >
                <X size={16} />
              </button>
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider dark:text-slate-400">
                Settings
              </span>
            </div>

            {/* Search Settings Input */}
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                placeholder="Search settings"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-[#303030] dark:bg-[#1a1a1a] dark:text-slate-200"
              />
            </div>

            {/* Navigation Tabs */}
            <nav className="flex sm:flex-col gap-1 text-xs overflow-x-auto sm:overflow-visible pb-1 sm:pb-0 scrollbar-none" role="tablist">
              {visibleTabs.has('general') && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'general'}
                  onClick={() => setActiveTab('general')}
                  className={`flex shrink-0 whitespace-nowrap items-center gap-2 rounded-lg px-2.5 py-1.5 sm:py-2 text-xs font-medium transition ${
                    activeTab === 'general'
                      ? 'bg-slate-200 text-slate-900 dark:bg-[#282828] dark:text-white font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1e1e1e]'
                  }`}
                >
                  <Settings size={14} />
                  <span>General</span>
                </button>
              )}

              {visibleTabs.has('models') && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'models'}
                  onClick={() => setActiveTab('models')}
                  className={`flex shrink-0 whitespace-nowrap items-center gap-2 rounded-lg px-2.5 py-1.5 sm:py-2 text-xs font-medium transition ${
                    activeTab === 'models'
                      ? 'bg-slate-200 text-slate-900 dark:bg-[#282828] dark:text-white font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1e1e1e]'
                  }`}
                >
                  <Cpu size={14} />
                  <span>Models & Keys</span>
                </button>
              )}

              {visibleTabs.has('prompts') && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'prompts'}
                  onClick={() => setActiveTab('prompts')}
                  className={`flex shrink-0 whitespace-nowrap items-center gap-2 rounded-lg px-2.5 py-1.5 sm:py-2 text-xs font-medium transition ${
                    activeTab === 'prompts'
                      ? 'bg-slate-200 text-slate-900 dark:bg-[#282828] dark:text-white font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1e1e1e]'
                  }`}
                >
                  <Wand2 size={14} />
                  <span>Prompt Commands</span>
                </button>
              )}

              {visibleTabs.has('data') && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'data'}
                  onClick={() => setActiveTab('data')}
                  className={`flex shrink-0 whitespace-nowrap items-center gap-2 rounded-lg px-2.5 py-1.5 sm:py-2 text-xs font-medium transition ${
                    activeTab === 'data'
                      ? 'bg-slate-200 text-slate-900 dark:bg-[#282828] dark:text-white font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1e1e1e]'
                  }`}
                >
                  <Database size={14} />
                  <span>Data Controls</span>
                </button>
              )}

              {visibleTabs.has('account') && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'account'}
                  onClick={() => setActiveTab('account')}
                  className={`flex shrink-0 whitespace-nowrap items-center gap-2 rounded-lg px-2.5 py-1.5 sm:py-2 text-xs font-medium transition ${
                    activeTab === 'account'
                      ? 'bg-slate-200 text-slate-900 dark:bg-[#282828] dark:text-white font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1e1e1e]'
                  }`}
                >
                  <User size={14} />
                  <span>Account</span>
                </button>
              )}
            </nav>
          </div>

          <div className="hidden sm:block pt-2 border-t border-slate-200 dark:border-[#2b2b2b]">
            <span className="block text-[10px] text-slate-400 truncate">
              Signed in as {user.email}
            </span>
          </div>
        </aside>

        {/* Right Tab Content Area */}
        <main className="flex-1 overflow-y-auto overscroll-contain min-h-0 p-4 sm:p-6 space-y-6">
          {visibleTabs.size === 0 ? (
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No settings match "{searchQuery}"
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="mt-2 text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
              >
                Clear search
              </button>
            </div>
          ) : (
            <>
          {/* TAB 1: GENERAL */}
          {activeTab === 'general' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">General</h3>

              {/* Appearance */}
              <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-[#262626]">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">Appearance</div>
                  <div className="text-[11px] text-slate-500">Choose between light or dark color themes.</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-[#333] dark:text-slate-200 dark:hover:bg-[#252525]"
                  >
                    {theme === 'dark' ? <Moon size={13} className="text-emerald-400" /> : <Sun size={13} className="text-amber-500" />}
                    <span>{theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</span>
                  </button>
                </div>
              </div>

              {/* Chat Layout Width */}
              <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-[#262626]">
                <div className="min-w-0 flex-1 pr-2">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">Chat Layout Width</div>
                  <div className="text-[11px] text-slate-500">
                    Choose the default reading width for conversations on desktop screens.
                  </div>
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-[#333] dark:bg-[#1a1a1a] shrink-0">
                  {(['compact', 'wide', 'full'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => updateChatWidthPref(mode)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition ${
                        chatWidthMode === mode
                          ? 'bg-white text-emerald-700 shadow-sm dark:bg-[#2a2a2a] dark:text-emerald-400 font-semibold'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {mode === 'compact' ? 'Standard' : mode}
                    </button>
                  ))}
                </div>
              </div>

              {/* Enable Dictation */}
              <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-[#262626]">
                <div className="min-w-0 flex-1 pr-2">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">Enable Dictation</div>
                  <div className="text-[11px] text-slate-500">
                    Use microphone speech-to-text dictation directly inside the chat composer.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={toggleDictationPref}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                    enableDictation ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                  role="switch"
                  aria-checked={enableDictation}
                  aria-label="Toggle voice dictation"
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ease-in-out ${
                      enableDictation ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Active Engine Summary */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[#262626] dark:bg-[#1f1f1f]">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Current Active Model
                </div>
                <div className="mt-1 break-words text-xs font-bold text-slate-900 dark:text-white">
                  {provider?.configured
                    ? `${provider.model} (${provider.provider})`
                    : 'No provider connected (enter API key)'}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MODELS & PROVIDERS */}
          {activeTab === 'models' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">AI Provider Keys</h3>
                  <p className="text-[11px] text-slate-500">Manage credentials for individual AI labs.</p>
                </div>
                {onOpenModelsHub && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onOpenModelsHub()
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition"
                  >
                    <span>Open Full Hub</span>
                    <ArrowRight size={13} />
                  </button>
                )}
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {providers.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3 dark:border-[#2c2c2c] dark:bg-[#1d1d1d]"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{p.name}</div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {p.configured ? `${p.models.length} models ready` : 'Needs API key'}
                      </div>
                    </div>
                    {p.configured ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 shrink-0">
                        <Check size={10} /> Connected
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-[#282828] dark:text-slate-400 shrink-0">
                        Unconfigured
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: PROMPT COMMANDS HANDBOOK */}
          {activeTab === 'prompts' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">AI Prompt Commands Handbook</h3>
                  <p className="text-[11px] text-slate-500">
                    Type slash (/) in the chat composer or click below to insert any prompt template.
                  </p>
                </div>
                <div className="relative w-full sm:w-48 shrink-0">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    placeholder="Search commands..."
                    value={promptSearch}
                    onChange={(e) => setPromptSearch(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-[#303030] dark:bg-[#1a1a1a] dark:text-slate-200"
                  />
                </div>
              </div>

              <div className="space-y-2">
                {filteredCommands.map((c) => (
                  <div
                    key={c.command}
                    className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 rounded-xl border border-slate-200 bg-white p-3 transition hover:border-emerald-500 dark:border-[#2b2b2b] dark:bg-[#1c1c1c] dark:hover:border-emerald-500/60"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          {c.command}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {c.label}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-500 dark:bg-[#282828] dark:text-slate-400">
                          {c.category}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {c.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                      <button
                        type="button"
                        onClick={() => copyCommand(c.template)}
                        className="rounded border border-slate-200 px-2.5 py-1 text-[10px] font-medium text-slate-600 hover:bg-slate-100 dark:border-[#333] dark:text-slate-300 dark:hover:bg-[#252525]"
                      >
                        {copiedCommand === c.template ? 'Copied' : 'Copy'}
                      </button>
                      {onSelectPromptCommand && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectPromptCommand(c.template)
                            onClose()
                          }}
                          className="rounded bg-emerald-600 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-emerald-500"
                        >
                          Use in Chat
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: DATA CONTROLS */}
          {activeTab === 'data' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="border-b border-slate-200 pb-3 dark:border-[#2b2b2b]">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">Data controls</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Manage your conversation history, exports, cache, and workspace data privacy.
                </p>
              </div>

              {feedbackMessage && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300 animate-in fade-in duration-150">
                  <CheckCircle2 size={15} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>{feedbackMessage}</span>
                </div>
              )}

              <div className="divide-y divide-slate-100 dark:divide-[#262626]">
                {/* Data Privacy & Isolation */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4">
                  <div className="pr-4 space-y-0.5">
                    <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      Data privacy & model isolation
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Uploaded documents, chunk vectors, and conversation histories are stored in your dedicated PostgreSQL database and are never used to train third-party models.
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-500/20 dark:bg-emerald-950/40 dark:text-emerald-400">
                    <ShieldCheck size={13} />
                    <span>Private & Isolated</span>
                  </span>
                </div>

                {/* Workspace Storage */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4">
                  <div className="pr-4 space-y-0.5">
                    <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      Workspace storage
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Grounded knowledge vectors and indexes powered by PostgreSQL 16 + pgvector.
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-500/20 dark:bg-emerald-950/40 dark:text-emerald-400">
                    Healthy & Active
                  </span>
                </div>

                {/* Export Data */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4">
                  <div className="pr-4 space-y-0.5">
                    <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      Export data
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Download all conversation records, messages, and grounding citations from {workspace?.name || 'this workspace'} as a JSON file.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportData}
                    disabled={isExporting || conversations.length === 0}
                    className="inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto rounded-full border border-slate-300 dark:border-[#383838] dark:bg-[#212121] dark:text-slate-200 dark:hover:bg-[#2c2c2c] hover:bg-slate-100 px-4 py-1.5 text-xs font-semibold text-slate-800 transition disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {isExporting ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                    <span>{isExporting ? 'Exporting...' : 'Export'}</span>
                  </button>
                </div>

                {/* Clear Local Cache */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4">
                  <div className="pr-4 space-y-0.5">
                    <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      Clear local cache
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Reset cached prompt templates, favorite model selections, and pinned chat preferences saved in this browser.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearCache}
                    className="inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto rounded-full border border-slate-300 dark:border-[#383838] dark:bg-[#212121] dark:text-slate-200 dark:hover:bg-[#2c2c2c] hover:bg-slate-100 px-4 py-1.5 text-xs font-semibold text-slate-800 transition"
                  >
                    <RotateCcw size={13} />
                    <span>Clear cache</span>
                  </button>
                </div>

                {/* Delete All Chats */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4">
                  <div className="pr-4 space-y-0.5">
                    <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      Delete all chats
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Permanently delete all conversation history in {workspace?.name || 'this workspace'}. {conversations.length > 0 ? `(${conversations.length} conversation${conversations.length === 1 ? '' : 's'})` : '(No conversations)'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    disabled={conversations.length === 0}
                    className="inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto rounded-full border border-rose-500/50 bg-transparent px-4 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 hover:border-rose-500 dark:border-rose-500/40 dark:text-rose-400 dark:hover:bg-rose-950/30 transition disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Trash2 size={13} />
                    <span>Delete all</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: ACCOUNT */}
          {activeTab === 'account' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Account Details</h3>

              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#2b2b2b] dark:bg-[#1c1c1c] space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs text-slate-500 shrink-0">User Name</span>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">{user.name}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs text-slate-500 shrink-0">Email Address</span>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">{user.email}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs text-slate-500 shrink-0">Status</span>
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase">
                    {user.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40"
                >
                  <span>Sign out of session</span>
                </button>
              </div>
            </div>
          )}
            </>
          )}
        </main>
      </div>

      <ConfirmModal
        isOpen={showDeleteConfirm}
        title="Delete all chats?"
        description={
          workspace
            ? `Are you sure you want to delete all chats in "${workspace.name}"? All ${conversations.length} conversation(s), messages, and citations will be permanently removed. This action cannot be undone.`
            : `Are you sure you want to delete all ${conversations.length} conversation(s)? This action cannot be undone.`
        }
        confirmText="Delete all"
        cancelText="Cancel"
        isDestructive={true}
        isLoading={isDeletingAll}
        onConfirm={handleConfirmDeleteAll}
        onCancel={() => {
          if (!isDeletingAll) setShowDeleteConfirm(false)
        }}
      />
    </div>,
    document.body
  )
}
