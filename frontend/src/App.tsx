import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { api, ApiError } from './lib/api'
import { ThemeProvider } from './context/ThemeContext'
import type { Conversation, Provider, User, View, Workspace } from './types'
import AuthPage from './pages/AuthPage'
import AppLayout from './components/layout/AppLayout'
import ConfirmModal from './components/ConfirmModal'
import useModelCatalog from './lib/useModelCatalog'

const ChatPage = lazy(() => import('./pages/ChatPage'))
const DocumentsPage = lazy(() => import('./pages/DocumentsPage'))
const AdminPage = lazy(() => import('./pages/AdminPage'))
const ProvidersPage = lazy(() => import('./pages/ProvidersPage'))

function PageFallback() {
  return (
    <div className="grid h-full min-h-[260px] place-items-center">
      <div className="flex flex-col items-center gap-2.5">
        <LoaderCircle className="h-6 w-6 animate-spin text-emerald-600" aria-hidden="true" />
        <span className="text-xs text-slate-500 dark:text-slate-400">Loading view...</span>
      </div>
    </div>
  )
}

function AppContent() {
  useEffect(() => {
    try {
      localStorage.removeItem('rag_token')
      localStorage.removeItem('rag_workspace')
    } catch {
      // ignore
    }
  }, [])

  const [user, setUser] = useState<User | null>(null)
  const [sessionNotice, setSessionNotice] = useState('')
  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  const [workspaceId, setWorkspaceId] = useState(sessionStorage.getItem('rag_workspace') || '')
  const [view, setView] = useState<View>('chat')
  const [provider, setProvider] = useState<Provider | null>(null)
  const modelCatalog = useModelCatalog(setProvider, Boolean(user || sessionStorage.getItem('rag_token')))
  const [loading, setLoading] = useState(Boolean(sessionStorage.getItem('rag_token')))

  const [conversations, setConversations] = useState<Conversation[]>([])
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null)
  const [pinnedIds, setPinnedIds] = useState<string[]>([])

  const loadWorkspaces = useCallback(async () => {
    const items = await api.workspaces()
    setWorkspaces(items)
    setWorkspaceId((current) => {
      const next = items.some((workspace) => workspace.id === current) ? current : items[0]?.id || ''
      if (next) sessionStorage.setItem('rag_workspace', next)
      return next
    })
  }, [])

  const loadConversations = useCallback(async (wsId: string) => {
    if (!wsId) return []
    try {
      const items = await api.conversations(wsId)
      setConversations(items)
      const savedPinned = localStorage.getItem(`rag_pinned_${wsId}`)
      if (savedPinned) {
        try {
          setPinnedIds(JSON.parse(savedPinned))
        } catch {
          setPinnedIds([])
        }
      } else {
        setPinnedIds([])
      }
      return items
    } catch {
      setConversations([])
      return []
    }
  }, [])

  const reloadCatalog = modelCatalog.reload

  useEffect(() => {
    if (!sessionStorage.getItem('rag_token')) return
    Promise.all([api.me(), api.provider(), reloadCatalog().catch(() => undefined)])
      .then(async ([account, activeProvider]) => {
        await loadWorkspaces()
        setProvider(activeProvider)
        setUser(account)
      })
      .catch((error: ApiError) => {
        if (error.status === 401) sessionStorage.removeItem('rag_token')
      })
      .finally(() => setLoading(false))
  }, [loadWorkspaces, reloadCatalog])

  useEffect(() => {
    if (workspaceId) {
      void loadConversations(workspaceId)
    }
  }, [workspaceId, loadConversations])

  const onAuthenticated = async (account: User, token: string) => {
    sessionStorage.setItem('rag_token', token)
    setSessionNotice('')
    try {
      const [activeProvider] = await Promise.all([
        api.provider(),
        loadWorkspaces(),
        modelCatalog.reload().catch(() => undefined),
      ])
      setProvider(activeProvider)
      setUser(account)
      setCurrentConversationId(null)
      setView('chat')
    } catch (error) {
      sessionStorage.removeItem('rag_token')
      throw error
    }
  }

  const changeWorkspace = (id: string) => {
    sessionStorage.setItem('rag_workspace', id)
    setWorkspaceId(id)
    setCurrentConversationId(null)
    setView('chat')
  }

  const signOut = useCallback(() => {
    sessionStorage.removeItem('rag_token')
    sessionStorage.removeItem('rag_workspace')
    try {
      localStorage.removeItem('rag_token')
      localStorage.removeItem('rag_workspace')
    } catch {
      // ignore
    }
    setUser(null)
    setWorkspaces([])
    setWorkspaceId('')
    setConversations([])
    setCurrentConversationId(null)
    setView('chat')
  }, [])

  useEffect(() => {
    const onUnauthorized = () => {
      if (!sessionStorage.getItem('rag_token')) return
      signOut()
      setSessionNotice('Your session expired. Please sign in again.')
    }
    window.addEventListener('rag:unauthorized', onUnauthorized)
    return () => window.removeEventListener('rag:unauthorized', onUnauthorized)
  }, [signOut])

  const handleTogglePin = (id: string) => {
    const nextPinned = pinnedIds.includes(id)
      ? pinnedIds.filter((item) => item !== id)
      : [...pinnedIds, id]
    setPinnedIds(nextPinned)
    localStorage.setItem(`rag_pinned_${workspaceId}`, JSON.stringify(nextPinned))
  }

  const handleRenameConversation = async (id: string, title: string) => {
    const updated = await api.renameConversation(id, title)
    setConversations((items) =>
      items.map((item) => (item.id === id ? { ...item, title: updated.title, updated_at: updated.updated_at } : item))
    )
  }

  const [conversationToDelete, setConversationToDelete] = useState<{ id: string; title: string } | null>(null)
  const [isDeletingChat, setIsDeletingChat] = useState(false)
  const [deleteChatError, setDeleteChatError] = useState('')

  const handleDeleteConversation = (id: string) => {
    const target = conversations.find((c) => c.id === id)
    setDeleteChatError('')
    setConversationToDelete({
      id,
      title: target?.title || 'this conversation',
    })
  }

  const handleDeleteAllConversations = async () => {
    if (!workspaceId || conversations.length === 0) return
    try {
      await api.deleteAllConversations(workspaceId)
    } catch {
      await Promise.allSettled(conversations.map((c) => api.deleteConversation(c.id)))
    }
    setConversations([])
    setCurrentConversationId(null)
    setPinnedIds([])
    try {
      localStorage.removeItem(`rag_pinned_${workspaceId}`)
    } catch {
      // ignore
    }
  }

  const handleConfirmDeleteConversation = async () => {
    if (!conversationToDelete) return
    setIsDeletingChat(true)
    setDeleteChatError('')
    try {
      await api.deleteConversation(conversationToDelete.id)
      const remaining = conversations.filter((c) => c.id !== conversationToDelete.id)
      setConversations(remaining)
      if (currentConversationId === conversationToDelete.id) {
        setCurrentConversationId(remaining[0]?.id || null)
      }
      setConversationToDelete(null)
    } catch (reason) {
      setDeleteChatError(reason instanceof Error ? reason.message : 'Could not delete conversation. Please try again.')
    } finally {
      setIsDeletingChat(false)
    }
  }

  const handleSelectConversation = (id: string) => {
    setCurrentConversationId(id)
    setView('chat')
  }

  const handleNewChat = () => {
    setCurrentConversationId(null)
    setView('chat')
  }

  const handleWorkspaceDeleted = async () => {
    const items = await api.workspaces()
    setWorkspaces(items)
    const personal = items.find((w) => w.is_personal) || items[0]
    const nextId = personal?.id || ''
    setWorkspaceId(nextId)
    if (nextId) {
      sessionStorage.setItem('rag_workspace', nextId)
    }
    setCurrentConversationId(null)
    setView('chat')
  }

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f8faf9] dark:bg-[#0d1117]">
        <div className="flex flex-col items-center gap-3">
          <LoaderCircle className="h-8 w-8 animate-spin text-emerald-600" />
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Loading AI Knowledge Hub...</span>
        </div>
      </div>
    )
  }

  if (!user) return <AuthPage onAuthenticated={onAuthenticated} sessionNotice={sessionNotice} />

  const workspace = workspaces.find((item) => item.id === workspaceId) || workspaces[0]
  if (!workspace) {
    return (
      <div className="grid min-h-screen place-items-center p-10 text-slate-800 dark:text-slate-200">
        <div className="text-center">
          <p className="text-sm font-semibold">No workspace is currently available.</p>
          <button
            type="button"
            onClick={() => void loadWorkspaces()}
            className="mt-3 text-xs font-semibold text-emerald-600 hover:underline"
          >
            Retry loading workspaces
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      <AppLayout
        user={user}
        workspaces={workspaces}
        workspace={workspace}
        view={view}
        conversations={conversations}
        currentConversationId={currentConversationId}
        pinnedIds={pinnedIds}
        provider={provider}
        catalogState={modelCatalog}
        onView={setView}
        onWorkspace={changeWorkspace}
        onSignOut={signOut}
        onWorkspaceCreated={loadWorkspaces}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
        onDeleteAllConversations={handleDeleteAllConversations}
        onTogglePin={handleTogglePin}
      >
        <Suspense fallback={<PageFallback />}>
          {view === 'chat' && (
            <ChatPage
              key={workspace.id}
              workspace={workspace}
              provider={provider}
              catalogState={modelCatalog}
              onProviderChange={setProvider}
              onNavigate={setView}
              currentConversationId={currentConversationId}
              currentConversationTitle={conversations.find((c) => c.id === currentConversationId)?.title}
              onSelectConversation={setCurrentConversationId}
              onConversationsUpdated={async () => {
                await loadConversations(workspace.id)
              }}
            />
          )}

          {view === 'documents' && <DocumentsPage key={workspace.id} workspace={workspace} />}

          {view === 'models' && (
            <ProvidersPage
              key={workspace.id}
              provider={provider}
              catalogState={modelCatalog}
            />
          )}

          {view === 'admin' && (
            <AdminPage
              key={workspace.id}
              workspace={workspace}
              provider={provider}
              onWorkspaceDeleted={handleWorkspaceDeleted}
            />
          )}
        </Suspense>
      </AppLayout>

      <ConfirmModal
        isOpen={Boolean(conversationToDelete)}
        title="Delete conversation?"
        description={
          deleteChatError
            ? deleteChatError
            : conversationToDelete
            ? `Are you sure you want to delete "${conversationToDelete.title}"? All messages will be permanently removed.`
            : 'Are you sure you want to delete this conversation?'
        }
        confirmText="Delete"
        cancelText="Cancel"
        isDestructive={true}
        isLoading={isDeletingChat}
        onConfirm={handleConfirmDeleteConversation}
        onCancel={() => {
          if (!isDeletingChat) {
            setDeleteChatError('')
            setConversationToDelete(null)
          }
        }}
      />
    </>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  )
}
