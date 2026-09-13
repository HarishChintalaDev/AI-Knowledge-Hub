import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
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
import SettingsModal from './SettingsModal'
import { cn } from '../lib/utils'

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

  const closeNav = () => {
    setSwitcher(false)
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

  const userInitials = user.name
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'U'

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between overflow-hidden bg-[#fbfcfb] text-slate-700 dark:bg-[#11161d] dark:text-slate-200">
      {/* Top Header */}
      <div className="flex flex-col gap-4 p-4 pb-2 border-b border-slate-200/70 dark:border-slate-800/70">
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
      <div className="flex flex-1 flex-col overflow-hidden px-3 py-2">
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
      <div className="flex flex-col gap-2 p-3 border-t border-slate-200/70 dark:border-slate-800/70 bg-white/50 dark:bg-[#161b22]/50">
        {/* Workspace Switcher */}
        <div className="relative" ref={switcherRef}>
          <button
            type="button"
            onClick={() => setSwitcher(!switcher)}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200/90 bg-white p-2 text-left shadow-sm transition hover:bg-slate-50 dark:border-slate-800 dark:bg-[#161b22] dark:hover:bg-slate-800/60"
            aria-expanded={switcher}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <Building2 size={15} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <span className="block truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {workspace.name}
                </span>
                <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                  {workspace.is_personal ? 'Personal space' : `${workspace.member_count} members`}
                </span>
              </div>
            </div>
            <ChevronDown size={14} className={cn('text-slate-400 transition-transform', switcher && 'rotate-180')} aria-hidden="true" />
          </button>

          {switcher && (
            <div className="absolute bottom-full left-0 right-0 z-30 mb-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-800 dark:bg-[#161b22]">
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Switch workspace
              </p>
              <div className="max-h-48 overflow-y-auto space-y-0.5">
                {workspaces.map((ws) => (
                  <button
                    key={ws.id}
                    type="button"
                    onClick={() => {
                      onWorkspace(ws.id)
                      setSwitcher(false)
                      closeNav()
                    }}
                    className={cn(
                      'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-left transition-colors',
                      ws.id === workspace.id
                        ? 'bg-emerald-50 text-emerald-700 font-semibold dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    )}
                  >
                    <span className="truncate">{ws.name}</span>
                    {ws.id === workspace.id && <Check size={14} aria-hidden="true" />}
                  </button>
                ))}
              </div>

              <div className="mt-1 border-t border-slate-100 pt-1 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setSwitcher(false)
                    setCreateOpen(true)
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>Create organization</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ChatGPT Style User Popover & Pill */}
        <div className="relative" ref={userMenuRef}>
          {/* Floating Popover Menu (Photo 1) */}
          {userMenuOpen && (
            <div className="absolute bottom-full left-0 mb-2 w-64 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-150 z-50 dark:border-white/10 dark:bg-[#212121] text-slate-800 dark:text-slate-200">
              {/* Profile Header Item */}
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false)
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

          {/* User Capsule Pill (matching Photo 1 bottom bar) */}
          <div
            id="chatgpt-user-menu-trigger"
            onClick={() => setUserMenuOpen((prev) => !prev)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                setUserMenuOpen((prev) => !prev)
              }
            }}
            className="flex items-center justify-between rounded-xl p-1.5 hover:bg-slate-100 dark:hover:bg-[#212121] cursor-pointer transition-colors group"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-amber-600 text-xs font-bold text-white shadow-sm">
                {userInitials}
              </div>
              <div className="min-w-0 text-left">
                <span className="block truncate text-xs font-semibold text-slate-900 dark:text-white" title={user.name}>
                  {user.name}
                </span>
                <span className="block truncate text-[11px] text-slate-400 dark:text-[#9b9b9b]">
                  Free
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onView('models')
              }}
              className="rounded-full border border-slate-300 dark:border-white/10 bg-slate-100 dark:bg-[#2f2f2f] hover:bg-slate-200 dark:hover:bg-[#3a3a3a] px-2.5 py-1 text-[11px] font-semibold text-slate-800 dark:text-white transition-colors"
            >
              Upgrade
            </button>
          </div>
        </div>
      </div>

      {/* ChatGPT-style Settings Modal (Photo 2) */}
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

      {/* Organization Creation Modal */}
      <Modal
        isOpen={createOpen}
        title="Create an organization"
        description="Give your team a shared space for documents and grounded conversations."
        onClose={() => { if (!creating) setCreateOpen(false) }}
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

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setCreateOpen(false)}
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
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm md:hidden"
          onClick={closeNav}
        >
          <div
            className="h-full w-72 max-w-[85vw] shadow-2xl animate-in slide-in-from-left duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  )
}

interface ChatListItemProps {
  chat: Conversation
  active: boolean
  isPinned: boolean
  onSelect: () => void
  onTogglePin: () => void
  onDelete: () => void
}

function ChatListItem({
  chat,
  active,
  isPinned,
  onSelect,
  onTogglePin,
  onDelete,
}: ChatListItemProps) {
  return (
    <li
      className={cn(
        'group flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition-colors',
        active
          ? 'bg-emerald-50 font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/60'
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex flex-1 items-center gap-2 overflow-hidden text-left"
        title={chat.title}
      >
        <MessageSquare size={13} className="shrink-0 opacity-60" aria-hidden="true" />
        <span className="truncate">{chat.title || 'Untitled chat'}</span>
      </button>

      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onTogglePin()
          }}
          className={cn(
            'grid h-6 w-6 place-items-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200',
            isPinned && 'text-emerald-600 dark:text-emerald-400 opacity-100'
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
          className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
          title="Delete chat"
          aria-label="Delete chat"
        >
          <Trash2 size={12} aria-hidden="true" />
        </button>
      </div>
    </li>
  )
}
