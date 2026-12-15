import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  BookOpenText,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Moon,
  Pencil,
  Pin,
  Plus,
  Search,
  Settings,
  Sparkles,
  SquarePen,
  Sun,
  Trash2,
  User as UserIcon,
  Wand2,
  X,
} from 'lucide-react'
import { api } from '../lib/api'
import { useTheme } from '../context/ThemeContext'
import type { ModelCatalogState } from '../lib/useModelCatalog'
import type { Conversation, Provider, User, View, Workspace } from '../types'
import Modal from './ui/Modal'
import Button from './ui/Button'
import Input from './ui/Input'
import { cn } from '../lib/utils'

const SettingsModal = lazy(() => import('./SettingsModal'))

export interface SidebarProps {
  user: User
  workspaces: Workspace[]
  workspace: Workspace
  view: View
  conversations: Conversation[]
  currentConversationId: string | null
  pinnedIds: string[]
  provider: Provider | null
  catalogState?: ModelCatalogState
  onView: (view: View) => void
  onWorkspace: (id: string) => void
  onSignOut: () => void
  onWorkspaceCreated: () => Promise<void>
  onSelectConversation: (id: string) => void
  onNewChat: () => void
  onRenameConversation?: (id: string, title: string) => Promise<void>
  onDeleteConversation: (id: string) => void
  onDeleteAllConversations?: () => Promise<void>
  onTogglePin: (id: string) => void
  isMobileOpen?: boolean
  onCloseMobile?: () => void
}

export default function Sidebar({
  user,
  workspaces,
  workspace,
  view,
  conversations,
  currentConversationId,
  pinnedIds,
  provider,
  catalogState,
  onView,
  onWorkspace,
  onSignOut,
  onWorkspaceCreated,
  onSelectConversation,
  onNewChat,
  onRenameConversation,
  onDeleteConversation,
  onDeleteAllConversations,
  onTogglePin,
  isMobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const { theme, toggleTheme } = useTheme()
  const [switcher, setSwitcher] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [name, setName] = useState('')
  const [domain, setDomain] = useState('')
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [createdId, setCreatedId] = useState<string | null>(null)
  const switcherRef = useRef<HTMLDivElement>(null)

  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!userMenuOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUserMenuOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [userMenuOpen])

  useEffect(() => {
    if (!switcher) return
    const handleClickOutside = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcher(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSwitcher(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [switcher])

  useEffect(() => {
    if (!isMobileOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !switcher && !userMenuOpen && !settingsOpen && !createOpen) {
        onCloseMobile?.()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMobileOpen, switcher, userMenuOpen, settingsOpen, createOpen, onCloseMobile])

  const closeNav = () => {
    setSwitcher(false)
    setUserMenuOpen(false)
    onCloseMobile?.()
  }

  const handleSelectNav = (newView: View) => {
    onView(newView)
    closeNav()
  }

  const handleSelectChat = (id: string) => {
    onSelectConversation(id)
    onView('chat')
    closeNav()
  }

  const handleCreateOrg = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (creating) return
    const cleanName = name.trim()
    const cleanDomain = domain.trim().toLowerCase().replace(/^@/, '')

    if (!createdId && cleanName.length < 2) {
      setError('Enter an organization name with at least 2 characters.')
      return
    }
    if (!createdId && cleanDomain && !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(cleanDomain)) {
      setError('Enter an email domain such as company.com.')
      return
    }

    setError('')
    setCreating(true)
    let wsId = createdId

    try {
      if (!wsId) {
        const created = await api.createWorkspace(cleanName, cleanDomain || undefined)
        wsId = created.id
        setCreatedId(created.id)
      }
      await onWorkspaceCreated()
      onWorkspace(wsId)
      setSearchQuery('')
      setCreateOpen(false)
      setName('')
      setDomain('')
    } catch (reason) {
      setError(
        wsId
          ? 'Organization created, but workspace list could not refresh.'
          : reason instanceof Error
          ? reason.message
          : 'Unable to create organization.'
      )
    } finally {
      setCreating(false)
    }
  }

  const { pinned, recent } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const list = conversations.filter((c) => c.title.toLowerCase().includes(q))
    const pins = new Set(pinnedIds)
    return {
      pinned: list.filter((c) => pins.has(c.id)),
      recent: list.filter((c) => !pins.has(c.id)),
    }
  }, [conversations, pinnedIds, searchQuery])

  const personalWorkspaces = useMemo(() => workspaces.filter((w) => w.is_personal), [workspaces])
  const orgWorkspaces = useMemo(() => workspaces.filter((w) => !w.is_personal), [workspaces])

  const userInitials = user.name
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'U'

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#fbfcfb] text-slate-700 dark:bg-[#11161d] dark:text-slate-200">
      {/* Top Header */}
      <div className="flex shrink-0 flex-col gap-3.5 p-4 pb-2.5 border-b border-slate-200/70 dark:border-slate-800/70">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-600 text-white shadow-sm shadow-emerald-600/20">
              <BookOpenText size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0 leading-tight">
              <span className="block text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                Knowledge Hub
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                AI Document Engine
              </span>
            </div>
          </div>

          {onCloseMobile && (
            <button
              type="button"
              onClick={closeNav}
              className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 md:hidden dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Close navigation"
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* New Chat Primary Action */}
        <Button
          variant="primary"
          size="md"
          className="w-full justify-between shadow-sm"
          onClick={() => {
            onNewChat()
            closeNav()
          }}
          leftIcon={<SquarePen size={15} aria-hidden="true" />}
          rightIcon={<Plus size={15} className="opacity-70" aria-hidden="true" />}
        >
          New conversation
        </Button>

        {/* App Navigation */}
        <nav className="flex flex-col gap-1 text-xs" aria-label="Main navigation">
          <button
            type="button"
            onClick={() => handleSelectNav('chat')}
            className={cn(
              'flex h-9 w-full items-center gap-2.5 rounded-xl px-3 font-medium transition-colors text-left',
              view === 'chat'
                ? 'bg-emerald-50 text-emerald-800 font-semibold dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200'
            )}
          >
            <MessageSquare size={16} aria-hidden="true" />
            <span>Chat</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectNav('documents')}
            className={cn(
              'flex h-9 w-full items-center gap-2.5 rounded-xl px-3 font-medium transition-colors text-left',
              view === 'documents'
                ? 'bg-emerald-50 text-emerald-800 font-semibold dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200'
            )}
          >
            <FileText size={16} aria-hidden="true" />
            <span>Documents</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectNav('models')}
            className={cn(
              'flex h-9 w-full items-center gap-2.5 rounded-xl px-3 font-medium transition-colors text-left',
              view === 'models'
                ? 'bg-emerald-50 text-emerald-800 font-semibold dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200'
            )}
          >
            <KeyRound size={16} aria-hidden="true" />
            <span>LLM Providers</span>
          </button>

          {(workspace.role === 'owner' || workspace.role === 'admin') && (
            <button
              type="button"
              onClick={() => handleSelectNav('admin')}
              className={cn(
                'flex h-9 w-full items-center gap-2.5 rounded-xl px-3 font-medium transition-colors text-left',
                view === 'admin'
                  ? 'bg-emerald-50 text-emerald-800 font-semibold dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200'
              )}
            >
              <LayoutDashboard size={16} aria-hidden="true" />
              <span>Workspace Admin</span>
            </button>
          )}
        </nav>
      </div>

      {/* Middle Scroll Area: History */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-3 py-2">
        <div className="relative mb-2 mt-1">
          <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          <input
            type="search"
            placeholder="Search conversations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-slate-800 dark:bg-[#161b22] dark:text-slate-200 dark:placeholder:text-slate-500"
          />
        </div>

        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {pinned.length > 0 && (
            <div>
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pinned
              </p>
              <ul className="space-y-0.5">
                {pinned.map((chat) => (
                  <ChatListItem
                    key={chat.id}
                    chat={chat}
                    active={view === 'chat' && currentConversationId === chat.id}
                    isPinned={true}
                    onSelect={() => handleSelectChat(chat.id)}
                    onRename={onRenameConversation ? (title) => onRenameConversation(chat.id, title) : undefined}
                    onTogglePin={() => onTogglePin(chat.id)}
                    onDelete={() => {
                      onDeleteConversation(chat.id)
                      closeNav()
                    }}
                  />
                ))}
              </ul>
            </div>
          )}

          {recent.length > 0 && (
            <div>
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Recent
              </p>
              <ul className="space-y-0.5">
                {recent.map((chat) => (
                  <ChatListItem
                    key={chat.id}
                    chat={chat}
                    active={view === 'chat' && currentConversationId === chat.id}
                    isPinned={false}
                    onSelect={() => handleSelectChat(chat.id)}
                    onRename={onRenameConversation ? (title) => onRenameConversation(chat.id, title) : undefined}
                    onTogglePin={() => onTogglePin(chat.id)}
                    onDelete={() => {
                      onDeleteConversation(chat.id)
                      closeNav()
                    }}
                  />
                ))}
              </ul>
            </div>
          )}

          {pinned.length === 0 && recent.length === 0 && (
            <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
              {searchQuery ? 'No matching chats found' : 'No saved conversations yet'}
            </div>
          )}
        </div>
      </div>

      {/* Footer: Workspace Selector + User Info */}
      <div className="relative flex shrink-0 flex-col gap-2 p-3 border-t border-slate-200/70 dark:border-slate-800/70 bg-white/50 dark:bg-[#161b22]/50">
        {/* Workspace Switcher */}
        <div className="relative" ref={switcherRef}>
          <button
            type="button"
            onClick={() => {
              setUserMenuOpen(false)
              setSwitcher((prev) => !prev)
            }}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200/90 bg-white p-2 text-left shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 dark:border-slate-800 dark:bg-[#161b22] dark:hover:bg-slate-800/60"
            aria-expanded={switcher}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={cn(
                  'grid h-7 w-7 shrink-0 place-items-center rounded-lg',
                  workspace.is_personal
                    ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400'
                    : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
                )}
              >
                {workspace.is_personal ? <UserIcon size={14} aria-hidden="true" /> : <Building2 size={15} aria-hidden="true" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="block truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {workspace.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className={cn(
                      'rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider shrink-0',
                      workspace.is_personal
                        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    )}
                  >
                    {workspace.is_personal ? 'Personal' : workspace.role}
                  </span>
                  <span className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                    {workspace.is_personal
                      ? 'Private sandbox'
                      : `${workspace.member_count} member${workspace.member_count === 1 ? '' : 's'}`}
                  </span>
                </div>
              </div>
            </div>
            <ChevronDown
              size={14}
              className={cn('text-slate-400 transition-transform shrink-0', switcher && 'rotate-180')}
              aria-hidden="true"
            />
          </button>

          {switcher && (
            <div className="absolute bottom-full left-0 z-40 mb-1.5 w-full min-w-[232px] max-w-[calc(100vw-2rem)] sm:w-72 overflow-hidden rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-150 dark:border-slate-800 dark:bg-[#161b22]">
              <div className="max-h-64 overflow-y-auto space-y-3 pr-0.5">
                {/* Personal Workspaces Section */}
                {personalWorkspaces.length > 0 && (
                  <div>
                    <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Personal Space
                    </p>
                    <div className="space-y-1">
                      {personalWorkspaces.map((ws) => (
                        <button
                          key={ws.id}
                          type="button"
                          onClick={() => {
                            onWorkspace(ws.id)
                            setSwitcher(false)
                            closeNav()
                          }}
                          className={cn(
                            'flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs text-left transition-colors',
                            ws.id === workspace.id
                              ? 'bg-indigo-50 text-indigo-800 font-semibold dark:bg-indigo-950/50 dark:text-indigo-300'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/60'
                          )}
                        >
                          <div className="flex items-start gap-2.5 min-w-0 flex-1 pr-2">
                            <UserIcon size={15} className="shrink-0 text-indigo-500 dark:text-indigo-400 mt-0.5" />
                            <div className="min-w-0 flex-1">
                              <span
                                className="block font-medium text-slate-900 dark:text-slate-100 text-xs leading-snug break-words"
                                title={ws.name}
                              >
                                {ws.name}
                              </span>
                              <span className="block text-[10px] text-slate-400 mt-0.5">Private sandbox</span>
                            </div>
                          </div>
                          {ws.id === workspace.id && (
                            <Check size={15} className="text-indigo-600 shrink-0 mt-0.5" aria-hidden="true" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Organizations Section */}
                <div>
                  <div className="flex items-center justify-between px-2 py-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Organizations ({orgWorkspaces.length})
                    </p>
                  </div>
                  {orgWorkspaces.length > 0 ? (
                    <div className="space-y-1">
                      {orgWorkspaces.map((ws) => (
                        <button
                          key={ws.id}
                          type="button"
                          onClick={() => {
                            onWorkspace(ws.id)
                            setSwitcher(false)
                            closeNav()
                          }}
                          className={cn(
                            'flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs text-left transition-colors',
                            ws.id === workspace.id
                              ? 'bg-emerald-50 text-emerald-800 font-semibold dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/60'
                          )}
                        >
                          <div className="flex items-start gap-2.5 min-w-0 flex-1 pr-2">
                            <Building2 size={15} className="shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className="font-medium text-slate-900 dark:text-slate-100 text-xs leading-snug break-words"
                                  title={ws.name}
                                >
                                  {ws.name}
                                </span>
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300 shrink-0">
                                  {ws.role}
                                </span>
                              </div>
                              <span className="block text-[10px] text-slate-400 mt-0.5">
                                {ws.member_count} member{ws.member_count === 1 ? '' : 's'}
                                {ws.allowed_domain ? ` · @${ws.allowed_domain}` : ''}
                              </span>
                            </div>
                          </div>
                          {ws.id === workspace.id && (
                            <Check size={15} className="text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                          )}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="px-2.5 py-1 text-[11px] text-slate-400 italic">
                      No organizations joined yet
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setSwitcher(false)
                    setError('')
                    setCreatedId(null)
                    setCreateOpen(true)
                    onCloseMobile?.()
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>Create new organization</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ChatGPT Style User Popover & Pill */}
        <div className="relative" ref={userMenuRef}>
          {/* Floating Popover Menu */}
          {userMenuOpen && (
            <div className="absolute bottom-full left-0 mb-2 w-full min-w-[228px] max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-150 z-50 dark:border-white/10 dark:bg-[#212121] text-slate-800 dark:text-slate-200">
              {/* Profile Header Item */}
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false)
                  onCloseMobile?.()
                  setSettingsOpen(true)
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-[#2f2f2f] transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-amber-600 text-xs font-bold text-white shadow-sm">
                    {userInitials}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                      {user.name}
                    </div>
                    <div className="text-[11px] text-slate-400 dark:text-[#9b9b9b]">
                      Free
                    </div>
                  </div>
                </div>
                <ChevronRight size={15} className="text-slate-400 shrink-0" />
              </button>

              <div className="my-1 border-t border-slate-100 dark:border-white/5" />

              {/* Upgrade plan */}
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false)
                  onCloseMobile?.()
                  onView('models')
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-[#2f2f2f] transition-colors"
              >
                <Sparkles size={15} className="text-amber-500 shrink-0" />
                <span>Upgrade plan</span>
              </button>

              {/* Personalization */}
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false)
                  onCloseMobile?.()
                  setSettingsOpen(true)
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-[#2f2f2f] transition-colors"
              >
                <Wand2 size={15} className="text-slate-400 shrink-0" />
                <span>Personalization</span>
              </button>

              {/* Profile */}
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false)
                  onCloseMobile?.()
                  setSettingsOpen(true)
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-[#2f2f2f] transition-colors"
              >
                <UserIcon size={15} className="text-slate-400 shrink-0" />
                <span>Profile</span>
              </button>

              {/* Settings */}
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false)
                  onCloseMobile?.()
                  setSettingsOpen(true)
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-[#2f2f2f] transition-colors"
              >
                <Settings size={15} className="text-slate-400 shrink-0" />
                <span>Settings</span>
              </button>

              {/* Appearance */}
              <button
                type="button"
                onClick={toggleTheme}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-[#2f2f2f] transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  {theme === 'dark' ? <Moon size={15} className="text-slate-400 shrink-0" /> : <Sun size={15} className="text-slate-400 shrink-0" />}
                  <span>Appearance</span>
                </div>
                <span className="text-[11px] text-slate-400 capitalize">{theme}</span>
              </button>

              <div className="my-1 border-t border-slate-100 dark:border-white/5" />

              {/* Help */}
              <a
                href="https://github.com"
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-[#2f2f2f] transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <span className="grid h-4 w-4 place-items-center rounded-full border border-slate-400 text-[10px] font-bold text-slate-400">
                    ?
                  </span>
                  <span>Help</span>
                </div>
                <ChevronRight size={13} className="text-slate-400" />
              </a>

              {/* Log out */}
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false)
                  onSignOut()
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30 transition-colors"
              >
                <LogOut size={15} className="shrink-0" />
                <span>Log out</span>
              </button>
            </div>
          )}

          {/* User Capsule Pill */}
          <div className="flex items-center justify-between gap-2 rounded-xl p-1 hover:bg-slate-100 dark:hover:bg-[#212121] transition-colors">
            <button
              id="chatgpt-user-menu-trigger"
              type="button"
              onClick={() => {
                setSwitcher(false)
                setUserMenuOpen((prev) => !prev)
              }}
              aria-expanded={userMenuOpen}
              aria-haspopup="menu"
              className="flex flex-1 items-center gap-2 min-w-0 rounded-lg p-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
            >
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-amber-600 text-xs font-bold text-white shadow-sm">
                {userInitials}
              </div>
              <div className="min-w-0 flex-1 text-left">
                <span className="block truncate text-xs font-semibold text-slate-900 dark:text-white" title={user.name}>
                  {user.name}
                </span>
                <span className="block truncate text-[11px] text-slate-400 dark:text-[#9b9b9b]">
                  Free
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setUserMenuOpen(false)
                closeNav()
                onView('models')
              }}
              className="shrink-0 rounded-full border border-slate-300 dark:border-white/10 bg-slate-100 dark:bg-[#2f2f2f] hover:bg-slate-200 dark:hover:bg-[#3a3a3a] px-2.5 py-1 text-[11px] font-semibold text-slate-800 dark:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
            >
              Upgrade
            </button>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden h-full w-64 shrink-0 border-r border-slate-200/80 md:flex md:flex-col dark:border-slate-800/80">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm md:hidden animate-in fade-in duration-150"
          onClick={closeNav}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Sidebar navigation"
            className="h-full w-72 max-w-[85vw] shadow-2xl animate-in slide-in-from-left duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Settings Modal (Lazy-loaded & Portal-mounted outside drawer conditional) */}
      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            isOpen={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            user={user}
            provider={provider}
            catalogState={catalogState}
            onSignOut={onSignOut}
            onOpenModelsHub={() => {
              setSettingsOpen(false)
              onView('models')
            }}
            workspace={workspace}
            conversations={conversations}
            onDeleteAllChats={onDeleteAllConversations}
          />
        </Suspense>
      )}

      {/* Organization Creation Modal */}
      <Modal
        isOpen={createOpen}
        title="Create an organization"
        description="Give your team a shared space for documents and grounded conversations."
        onClose={() => {
          if (!creating) {
            setCreateOpen(false)
            setError('')
            setCreatedId(null)
          }
        }}
        busy={creating}
        size="sm"
      >
        <form onSubmit={handleCreateOrg} className="space-y-4">
          <Input
            label="Organization name"
            placeholder="e.g. Acme Corporation"
            value={name}
            onChange={(e) => { setName(e.target.value); setError('') }}
            disabled={creating || Boolean(createdId)}
            required
            autoFocus
          />

          <Input
            label="Email domain (optional)"
            placeholder="company.com"
            value={domain}
            onChange={(e) => { setDomain(e.target.value); setError('') }}
            helperText="Users with this email domain automatically join this organization."
            disabled={creating || Boolean(createdId)}
          />

          {error && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}

          <div className="flex flex-wrap-reverse sm:flex-nowrap items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setCreateOpen(false)
                setError('')
                setCreatedId(null)
              }}
              disabled={creating}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={creating}
            >
              {createdId ? 'Reload workspaces' : 'Create organization'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  )
}

interface ChatListItemProps {
  chat: Conversation
  active: boolean
  isPinned: boolean
  onSelect: () => void
  onRename?: (title: string) => Promise<void>
  onTogglePin: () => void
  onDelete: () => void
}

function ChatListItem({
  chat,
  active,
  isPinned,
  onSelect,
  onRename,
  onTogglePin,
  onDelete,
}: ChatListItemProps) {
  const [editing, setEditing] = useState(false)
  const [draftTitle, setDraftTitle] = useState(chat.title || '')
  const [saving, setSaving] = useState(false)

  const commitRename = async () => {
    const clean = draftTitle.trim()
    if (!clean || clean === chat.title || !onRename) {
      setEditing(false)
      setDraftTitle(chat.title || '')
      return
    }
    setSaving(true)
    try {
      await onRename(clean)
      setEditing(false)
    } catch {
      setDraftTitle(chat.title || '')
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <li
      className={cn(
        'group flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition-colors',
        active
          ? 'bg-emerald-50 font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/60'
      )}
    >
      {editing ? (
        <div className="flex flex-1 items-center gap-1.5 min-w-0">
          <MessageSquare size={13} className="shrink-0 opacity-60" aria-hidden="true" />
          <input
            type="text"
            value={draftTitle}
            disabled={saving}
            maxLength={180}
            autoFocus
            aria-label="Rename conversation"
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={() => void commitRename()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void commitRename()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                setEditing(false)
                setDraftTitle(chat.title || '')
              }
            }}
            className="h-6 w-full min-w-0 rounded border border-emerald-500 bg-white px-1.5 text-xs text-slate-900 outline-none dark:bg-[#0d1117] dark:text-slate-100"
          />
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={onSelect}
            className="flex flex-1 items-center gap-2 overflow-hidden text-left"
            title={chat.title}
          >
            <MessageSquare size={13} className="shrink-0 opacity-60" aria-hidden="true" />
            <span className="truncate">{chat.title || 'Untitled chat'}</span>
          </button>

          <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity shrink-0">
            {onRename && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setDraftTitle(chat.title || '')
                  setEditing(true)
                }}
                className="grid h-7 w-7 place-items-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                title="Rename chat"
                aria-label="Rename chat"
              >
                <Pencil size={12} aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onTogglePin()
              }}
              className={cn(
                'grid h-7 w-7 place-items-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40',
                isPinned && 'text-emerald-600 dark:text-emerald-400'
              )}
              title={isPinned ? 'Unpin' : 'Pin'}
              aria-label={isPinned ? 'Unpin chat' : 'Pin chat'}
            >
              <Pin size={12} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onDelete()
              }}
              className="grid h-7 w-7 place-items-center rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
              title="Delete chat"
              aria-label="Delete chat"
            >
              <Trash2 size={12} aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </li>
  )
}
