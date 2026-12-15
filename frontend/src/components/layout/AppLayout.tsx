import { useState, type ReactNode } from 'react'
import Header from './Header'
import Sidebar from '../Sidebar'
import type { Conversation, Provider, User, View, Workspace } from '../../types'
import type { ModelCatalogState } from '../../lib/useModelCatalog'

export interface AppLayoutProps {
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
  children: ReactNode
}

export default function AppLayout({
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
  children,
}: AppLayoutProps) {
  const [isMobileOpen, setIsMobileOpen] = useState(false)

  return (
    <div className="flex h-screen h-[100dvh] w-full overflow-hidden bg-[#f8faf9] text-slate-900 antialiased dark:bg-[#0d1117] dark:text-slate-100">
      {/* Sidebar */}
      <Sidebar
        user={user}
        workspaces={workspaces}
        workspace={workspace}
        view={view}
        conversations={conversations}
        currentConversationId={currentConversationId}
        pinnedIds={pinnedIds}
        provider={provider}
        catalogState={catalogState}
        onView={onView}
        onWorkspace={onWorkspace}
        onSignOut={onSignOut}
        onWorkspaceCreated={onWorkspaceCreated}
        onSelectConversation={onSelectConversation}
        onNewChat={onNewChat}
        onRenameConversation={onRenameConversation}
        onDeleteConversation={onDeleteConversation}
        onDeleteAllConversations={onDeleteAllConversations}
        onTogglePin={onTogglePin}
        isMobileOpen={isMobileOpen}
        onCloseMobile={() => setIsMobileOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header
          workspace={workspace}
          onOpenMobileNav={() => setIsMobileOpen(true)}
        />

        <main className={`flex-1 min-h-0 ${view === 'chat' ? 'overflow-hidden p-0' : 'overflow-y-auto p-3 sm:p-5 lg:p-6'}`}>
          {view === 'chat' ? (
            <div className="h-full w-full">
              {children}
            </div>
          ) : (
            <div className="mx-auto h-full max-w-7xl">
              {children}
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
