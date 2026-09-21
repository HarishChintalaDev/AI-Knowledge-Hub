import { useEffect, useRef, useState } from 'react'
import { AlertCircle, ChevronDown, Info, LoaderCircle, Plus, Sparkles } from 'lucide-react'
import { api, streamMessage } from '../lib/api'
import type { Citation, Conversation, DocumentItem, Message, Provider, View, Workspace } from '../types'
import type { ModelCatalogState } from '../lib/useModelCatalog'
import Button from '../components/ui/Button'
import ChatInput from '../components/chat/ChatInput'
import ChatMessageItem from '../components/chat/ChatMessageItem'
import ChatEmptyState from '../components/chat/ChatEmptyState'
import DocumentScopeModal from '../components/chat/DocumentScopeModal'
import SourceExcerpts from '../components/chat/SourceExcerpts'

export interface ChatPageProps {
  workspace: Workspace
  provider: Provider | null
  catalogState?: ModelCatalogState
  onProviderChange?: (provider: Provider) => void
  onNavigate?: (view: View) => void
  currentConversationId: string | null
  onSelectConversation: (id: string | null) => void
  onConversationsUpdated: () => Promise<unknown> | void
}

export default function ChatPage({
  workspace,
  provider,
  catalogState,
  onNavigate,
  currentConversationId,
  onSelectConversation,
  onConversationsUpdated,
}: ChatPageProps) {
  const [current, setCurrent] = useState<Conversation | null>(null)
  const [documents, setDocuments] = useState<DocumentItem[]>([])
  const [loadingDocuments, setLoadingDocuments] = useState(true)
  const [loadingConversation, setLoadingConversation] = useState(Boolean(currentConversationId))
  const [sendingId, setSendingId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [input, setInput] = useState('')
  const [newOpen, setNewOpen] = useState(false)
  const [selectedDocs, setSelectedDocs] = useState<string[]>([])
  const [error, setError] = useState('')
  const [documentError, setDocumentError] = useState('')
  const [scopeError, setScopeError] = useState('')
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [documentAttempt, setDocumentAttempt] = useState(0)
  const [hasNewContent, setHasNewContent] = useState(false)
  const [mobileContextOpen, setMobileContextOpen] = useState(false)

  const transcriptRef = useRef<HTMLDivElement>(null)
  const followMessages = useRef(true)
  const activeId = useRef(currentConversationId)
  const busy = useRef(false)
  const mounted = useRef(true)
  const localConversation = useRef<Conversation | null>(null)
  activeId.current = currentConversationId

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // Load workspace documents
  useEffect(() => {
    let active = true
    let poll: ReturnType<typeof setTimeout> | undefined
    setLoadingDocuments(true)

    const load = async () => {
      try {
        const docs = await api.documents(workspace.id)
        if (!active) return
        setDocuments(docs)
        setDocumentError('')
        if (docs.some((doc) => doc.status === 'queued' || doc.status === 'indexing')) {
          poll = setTimeout(() => {
            void load()
          }, 4000)
        }
      } catch (reason) {
        if (active) setDocumentError(reason instanceof Error ? reason.message : 'Unable to load documents.')
      } finally {
        if (active) setLoadingDocuments(false)
      }
    }

    void load()
    return () => {
      active = false
      clearTimeout(poll)
    }
  }, [workspace.id, documentAttempt])

  // Load current conversation
  useEffect(() => {
    followMessages.current = true
    setHasNewContent(false)
    setInput('')
    setError('')

    if (!currentConversationId) {
      setCurrent(null)
      setLoadingConversation(false)
      return
    }

    if (localConversation.current?.id === currentConversationId) {
      setCurrent(localConversation.current)
      localConversation.current = null
      setLoadingConversation(false)
      return
    }

    let active = true
    setCurrent(null)
    setLoadingConversation(true)

    api.conversation(currentConversationId)
      .then((conversation) => {
        if (active) setCurrent(conversation)
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load this conversation.')
      })
      .finally(() => {
        if (active) setLoadingConversation(false)
      })

    return () => {
      active = false
    }
  }, [currentConversationId, loadAttempt])

  // Auto-scroll transcript
  useEffect(() => {
    const transcript = transcriptRef.current
    if (!transcript) return
    if (followMessages.current) {
      transcript.scrollTop = transcript.scrollHeight
    } else if (sendingId === current?.id) {
      setHasNewContent(true)
    }
  }, [current?.messages, current?.id, sendingId])

  const readyDocuments = documents.filter((doc) => doc.status === 'ready')
  const scopedDocuments = current?.document_ids?.length
    ? readyDocuments.filter((doc) => current.document_ids.includes(doc.id))
    : readyDocuments
  const processingCount = documents.filter((doc) => doc.status === 'queued' || doc.status === 'indexing').length
  const blocked = creating || Boolean(sendingId) || loadingConversation || loadingDocuments
  const canSend = !blocked && !documentError && (!currentConversationId || Boolean(current))
  const sending = Boolean(current && sendingId === current.id)

  const isSpecificScope = Boolean(
    current?.document_ids &&
    current.document_ids.length > 0 &&
    current.document_ids.length < readyDocuments.length
  )
  const scopeLabel = isSpecificScope
    ? `${current?.document_ids?.length} selected file${current?.document_ids?.length === 1 ? '' : 's'}`
    : readyDocuments.length > 0
    ? `All files (${readyDocuments.length})`
    : 'All files'

  const refreshHistory = async () => {
    try {
      await onConversationsUpdated()
    } catch {
      if (mounted.current) {
        setError('Conversation saved, but conversation list could not refresh.')
      }
    }
  }

  const handleApplyScope = async () => {
    if (busy.current || !readyDocuments.length) return
    busy.current = true
    setCreating(true)
    setScopeError('')

    // If all ready documents are selected or none are selected, scope to all files ([])
    const docsToScope =
      selectedDocs.length === readyDocuments.length ? [] : selectedDocs

    try {
      if (current) {
        const updated = await api.updateConversationScope(current.id, docsToScope)
        if (!mounted.current) return
        setCurrent((prev) => (prev ? { ...prev, document_ids: updated.document_ids } : null))
        setNewOpen(false)
        await refreshHistory()
      } else {
        const conversation = {
          ...(await api.createConversation(workspace.id, docsToScope)),
          messages: [],
        }
        if (!mounted.current) return
        localConversation.current = conversation
        setCurrent(conversation)
        onSelectConversation(conversation.id)
        setNewOpen(false)
        setSelectedDocs([])
        setInput('')
        await refreshHistory()
      }
    } catch (reason) {
      if (mounted.current) {
        setScopeError(reason instanceof Error ? reason.message : 'Unable to update document scope.')
      }
    } finally {
      busy.current = false
      if (mounted.current) setCreating(false)
    }
  }

  const handleSend = async (suggested?: string) => {
    const content = (suggested ?? input).trim()
    if (!content || busy.current || !canSend) return

    busy.current = true
    setCreating(true)
    setError('')

    const startedFromId = activeId.current
    let conversation = current
    let assistantMessage: Message | undefined
    let optimisticId: string | undefined

    try {
      if (!conversation) {
        conversation = await api.createConversation(workspace.id, [])
        if (!mounted.current || activeId.current !== startedFromId) return
      }

      const now = new Date().toISOString()
      const userMessage: Message = {
        id: `user-${crypto.randomUUID()}`,
        role: 'user',
        content,
        citations: [],
        model: null,
        created_at: now,
      }

      optimisticId = `assistant-${crypto.randomUUID()}`
      assistantMessage = {
        id: optimisticId,
        role: 'assistant',
        content: '',
        citations: [],
        model: provider ? `${provider.provider}/${provider.model}` : null,
        created_at: now,
      }

      conversation = {
        ...conversation,
        title:
          conversation.title === 'New chat'
            ? content.replace(/\s+/g, ' ').slice(0, 64)
            : conversation.title,
        messages: [...(conversation.messages || []), userMessage, assistantMessage],
      }

      const conversationId = conversation.id
      setSendingId(conversationId)
      setCurrent(conversation)

      if (startedFromId !== conversationId) {
        localConversation.current = conversation
        onSelectConversation(conversationId)
      }

      setInput('')
      setCreating(false)
      followMessages.current = true

      await streamMessage(conversationId, content, (event) => {
        if (!mounted.current || !assistantMessage) return
        if (event.type === 'metadata') {
          assistantMessage.id = event.message_id || assistantMessage.id
          assistantMessage.citations = (event.citations || []) as Citation[]
          assistantMessage.model = event.model || assistantMessage.model
        } else if (event.type === 'model') {
          assistantMessage.model = event.model || assistantMessage.model
        } else if (event.type === 'citations') {
          assistantMessage.citations = (event.citations || []) as Citation[]
        } else if (event.type === 'delta') {
          assistantMessage.content += event.content || ''
        }

        const updated = { ...assistantMessage }
        setCurrent((active) => {
          if (!active || active.id !== conversationId) return active
          const messages = active.messages || []
          const index = messages.findIndex(
            (m) => m.id === optimisticId || m.id === updated.id
          )
          return index < 0
            ? active
            : {
                ...active,
                messages: messages.map((m, i) => (i === index ? updated : m)),
              }
        })
      })

      if (mounted.current) {
        try {
          const saved = await api.conversation(conversationId)
          if (mounted.current && activeId.current === conversationId) {
            setCurrent(saved)
          }
        } catch {
          // Keep current in-memory answer if reload fails
        }
        await refreshHistory()
      }
    } catch (reason) {
      if (
        mounted.current &&
        (activeId.current === conversation?.id || activeId.current === startedFromId)
      ) {
        setError(
          reason instanceof Error
            ? reason.message
            : 'The answer could not be generated. Please try again.'
        )
        setInput(content)
        if (assistantMessage && !assistantMessage.content) {
          const failedId = assistantMessage.id
          setCurrent((active) => {
            if (!active || active.id !== conversation?.id) return active
            return {
              ...active,
              messages: (active.messages || []).filter(
                (m) => m.id !== failedId && m.id !== optimisticId
              ),
            }
          })
        }
      }
    } finally {
      busy.current = false
      if (mounted.current) {
        setCreating(false)
        setSendingId(null)
      }
    }
  }

  const useAsDraft = (text: string) => setInput(text)

  const askAgain = (message: Message) => {
    const messages = current?.messages || []
    const index = messages.findIndex((m) => m.id === message.id)
    const prompt = messages
      .slice(0, index)
      .reverse()
      .find((m) => m.role === 'user')
    if (prompt) void handleSend(prompt.content)
  }

  return (
    <div className="flex h-full w-full min-h-0 overflow-hidden bg-white dark:bg-[#161b22]">
      {/* Desktop Left Context Sidebar */}
      <SourceExcerpts
        workspace={workspace}
        provider={provider}
        catalogState={catalogState}
        scopedDocuments={scopedDocuments}
        totalDocumentCount={readyDocuments.length}
        isSpecificScope={isSpecificScope}
        onNavigateToDocuments={() => onNavigate?.('documents')}
        onOpenModelSettings={() => onNavigate?.('models')}
        onOpenScopeModal={() => {
          setScopeError('')
          setNewOpen(true)
        }}
      />

      {/* Main Conversation Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Chat Header */}
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 px-4 dark:border-slate-800/80 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 sm:grid border border-emerald-100 dark:border-emerald-900/40">
              <Sparkles size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                {current?.title || 'Knowledge Assistant'}
              </h1>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {scopeLabel} · {scopedDocuments.length} ready source{scopedDocuments.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileContextOpen(true)}
              className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 xl:hidden"
              title="View conversation knowledge sources"
              aria-label="View sources"
            >
              <Info size={17} aria-hidden="true" />
            </button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setScopeError('')
                setNewOpen(true)
              }}
              disabled={blocked}
              leftIcon={<Plus size={14} aria-hidden="true" />}
            >
              <span className="hidden sm:inline">New scoped chat</span>
              <span className="sm:hidden">New</span>
            </Button>
          </div>
        </header>

        {/* Messages Transcript Scroll Area */}
        <div className="relative min-h-0 flex-1">
          <div
            ref={transcriptRef}
            onScroll={(e) => {
              const node = e.currentTarget
              followMessages.current =
                node.scrollHeight - node.scrollTop - node.clientHeight < 100
              if (followMessages.current) setHasNewContent(false)
            }}
            tabIndex={0}
            aria-label="Conversation messages"
            className="h-full overflow-y-auto px-4 py-6 sm:px-6 space-y-6"
          >
            {/* Error alerts */}
            {(error || documentError) && (
              <div
                role="alert"
                className="mx-auto flex max-w-3xl items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs sm:text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p>{error || documentError}</p>
                  {documentError && (
                    <button
                      type="button"
                      className="mt-1.5 font-semibold underline underline-offset-2"
                      onClick={() => setDocumentAttempt((v) => v + 1)}
                    >
                      Retry loading documents
                    </button>
                  )}
                  {error && currentConversationId && !current && (
                    <button
                      type="button"
                      className="mt-1.5 font-semibold underline underline-offset-2"
                      onClick={() => setLoadAttempt((v) => v + 1)}
                    >
                      Try opening again
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Loading conversation state */}
            {loadingConversation || loadingDocuments ? (
              <div role="status" className="flex h-full flex-col items-center justify-center gap-3 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                <LoaderCircle size={24} className="animate-spin text-emerald-600" aria-hidden="true" />
                <span>{loadingConversation ? 'Opening conversation...' : 'Indexing documents...'}</span>
              </div>
            ) : currentConversationId && !current ? (
              <div className="py-16 text-center text-xs sm:text-sm text-slate-400 dark:text-slate-500">
                This conversation could not be loaded. Try selecting another chat.
              </div>
            ) : !current?.messages?.length ? (
              <ChatEmptyState
                readyCount={scopedDocuments.length}
                processingCount={processingCount}
                disabled={!canSend}
                onSuggest={(suggestion) => void handleSend(suggestion)}
                onUpload={() => onNavigate?.('documents')}
              />
            ) : (
              <div className="mx-auto max-w-3xl space-y-6">
                {current.messages.map((msg) => (
                  <ChatMessageItem
                    key={msg.id}
                    message={msg}
                    streaming={
                      sending &&
                      msg.role === 'assistant' &&
                      msg.id === current.messages?.at(-1)?.id
                    }
                    busy={blocked}
                    onUseDraft={useAsDraft}
                    onAskAgain={askAgain}
                  />
                ))}
              </div>
            )}
          </div>

          {/* New message floating pill if user scrolled up */}
          {hasNewContent && (
            <button
              type="button"
              onClick={() => {
                followMessages.current = true
                setHasNewContent(false)
                if (transcriptRef.current) {
                  transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight
                }
              }}
              className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-emerald-700 shadow-lg transition hover:scale-105 dark:border-slate-800 dark:bg-slate-900 dark:text-emerald-300"
            >
              <span>Latest response</span>
              <ChevronDown size={13} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Input Bar */}
        <div className="shrink-0 border-t border-slate-100 px-4 py-3 dark:border-slate-800/80 sm:px-6">
          <div className="mx-auto max-w-4xl">
            <ChatInput
              value={input}
              onChange={setInput}
              onSend={() => void handleSend()}
              isSending={sending || creating}
              isBusy={blocked}
              canSend={canSend}
              scopeLabel={scopeLabel}
              activeModelName={provider?.model}
              onOpenScopeModal={() => {
                setScopeError('')
                if (
                  current?.document_ids &&
                  current.document_ids.length > 0 &&
                  current.document_ids.length < readyDocuments.length
                ) {
                  setSelectedDocs(current.document_ids)
                } else {
                  setSelectedDocs(readyDocuments.map((d) => d.id))
                }
                setNewOpen(true)
              }}
              placeholder={
                scopedDocuments.length > 0
                  ? 'Ask anything about your documents... (type / for prompt commands)'
                  : 'Add documents to this workspace to ask questions'
              }
            />
          </div>
        </div>
      </div>

      {/* Mobile Right Context Drawer */}
      {mobileContextOpen && (
        <SourceExcerpts
          workspace={workspace}
          provider={provider}
          catalogState={catalogState}
          scopedDocuments={scopedDocuments}
          totalDocumentCount={readyDocuments.length}
          isSpecificScope={isSpecificScope}
          onNavigateToDocuments={() => {
            setMobileContextOpen(false)
            onNavigate?.('documents')
          }}
          onOpenModelSettings={() => {
            setMobileContextOpen(false)
            onNavigate?.('models')
          }}
          isMobileDrawer={true}
          onCloseMobileDrawer={() => setMobileContextOpen(false)}
        />
      )}

      {/* Document Scope Selection Modal */}
      <DocumentScopeModal
        isOpen={newOpen}
        documents={documents}
        selectedDocIds={selectedDocs}
        isCreating={creating}
        confirmLabel={current ? 'Update scope' : 'Start conversation'}
        error={scopeError}
        onClose={() => setNewOpen(false)}
        onToggleDoc={(id) => {
          setSelectedDocs((prev) =>
            prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]
          )}
        }
        onSelectAll={() => setSelectedDocs(readyDocuments.map((d) => d.id))}
        onClearAll={() => setSelectedDocs([])}
        onConfirm={() => void handleApplyScope()}
      />
    </div>
  )
}
