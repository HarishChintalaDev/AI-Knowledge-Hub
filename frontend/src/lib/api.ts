import type { AuthResponse, Conversation, DocumentItem, GoogleAuthPayload, Member, Provider, ProviderCatalog, ProviderConfiguration, SSOLookupResult, Stats, User, Workspace } from '../types'

const API_URL =
  import.meta.env.VITE_API_URL ||
  (typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
  window.location.port === '5173'
    ? 'http://localhost:8000/api'
    : '/api')

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message) }
}

async function fetchResponse(url: string, options: RequestInit): Promise<Response> {
  try {
    return await fetch(url, options)
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError('Unable to connect. Check your connection and try again.', 0)
  }
}

async function responseError(response: Response): Promise<ApiError> {
  const fallback = response.status >= 500
    ? 'The service is temporarily unavailable. Please try again.'
    : 'We could not complete the request. Please try again.'
  if (response.status >= 500) return new ApiError(fallback, response.status)

  try {
    const payload: unknown = await response.json()
    const detail = payload && typeof payload === 'object' && 'detail' in payload ? payload.detail : undefined
    if (typeof detail === 'string' && detail.trim()) return new ApiError(detail, response.status)
    if (Array.isArray(detail)) {
      const messages = detail.flatMap((issue: unknown) => {
        if (!issue || typeof issue !== 'object' || !('msg' in issue) || typeof issue.msg !== 'string') return []
        return issue.msg.trim() ? [issue.msg] : []
      })
      if (messages.length) return new ApiError([...new Set(messages)].join(' '), response.status)
    }
  } catch { /* Use the fallback when the response has no readable error details. */ }
  return new ApiError(fallback, response.status)
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = sessionStorage.getItem('rag_token')
  const response = await fetchResponse(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })
  if (response.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/register')) {
    window.dispatchEvent(new CustomEvent('rag:unauthorized'))
  }
  if (!response.ok) throw await responseError(response)
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export const api = {
  register: (name: string, email: string, password: string) => request<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password }) }),
  login: (email: string, password: string) => request<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  googleAuth: (payload: GoogleAuthPayload) => request<AuthResponse>('/auth/google', { method: 'POST', body: JSON.stringify(payload) }),
  ssoLookup: (domainOrEmail: string) => request<SSOLookupResult>('/auth/sso/lookup', { method: 'POST', body: JSON.stringify({ domain_or_email: domainOrEmail }) }),
  ssoLogin: (email: string, name?: string) => request<AuthResponse>('/auth/sso/login', { method: 'POST', body: JSON.stringify({ email, name }) }),
  me: () => request<User>('/auth/me'),
  workspaces: () => request<Workspace[]>('/workspaces'),
  createWorkspace: (name: string, allowed_domain?: string) => request<Workspace>('/workspaces', { method: 'POST', body: JSON.stringify({ name, allowed_domain: allowed_domain || null }) }),
  deleteWorkspace: (workspaceId: string) => request<void>(`/workspaces/${workspaceId}`, { method: 'DELETE' }),
  members: (workspaceId: string) => request<Member[]>(`/workspaces/${workspaceId}/members`),
  addMember: (workspaceId: string, email: string, role: string) => request<Member>(`/workspaces/${workspaceId}/members`, { method: 'POST', body: JSON.stringify({ email, role }) }),
  removeMember: (workspaceId: string, membershipId: string) => request<void>(`/workspaces/${workspaceId}/members/${membershipId}`, { method: 'DELETE' }),
  changeMemberRole: (workspaceId: string, membershipId: string, role: string) => request<Member>(`/workspaces/${workspaceId}/members/${membershipId}`, { method: 'PATCH', body: JSON.stringify({ role }) }),
  documents: (workspaceId: string) => request<DocumentItem[]>(`/documents?workspace_id=${encodeURIComponent(workspaceId)}`),
  upload: (workspaceId: string, file: File) => { const data = new FormData(); data.append('workspace_id', workspaceId); data.append('file', file); return request<DocumentItem>('/documents', { method: 'POST', body: data }) },
  uploadZip: (workspaceId: string, file: File) => { const data = new FormData(); data.append('workspace_id', workspaceId); data.append('file', file); return request<DocumentItem[]>('/documents/zip', { method: 'POST', body: data }) },
  retryDocument: (id: string) => request<DocumentItem>(`/documents/${id}/retry`, { method: 'POST' }),
  deleteDocument: (id: string) => request<void>(`/documents/${id}`, { method: 'DELETE' }),
  conversations: (workspaceId: string) => request<Conversation[]>(`/conversations?workspace_id=${encodeURIComponent(workspaceId)}`),
  conversation: (id: string) => request<Conversation>(`/conversations/${id}`),
  createConversation: (workspaceId: string, document_ids: string[] = []) => request<Conversation>('/conversations', { method: 'POST', body: JSON.stringify({ workspace_id: workspaceId, title: 'New chat', document_ids }) }),
  updateConversationScope: (id: string, document_ids: string[]) => request<Conversation>(`/conversations/${id}`, { method: 'PATCH', body: JSON.stringify({ document_ids }) }),
  renameConversation: (id: string, title: string) => request<Conversation>(`/conversations/${id}`, { method: 'PATCH', body: JSON.stringify({ title }) }),
  deleteConversation: (id: string) => request<void>(`/conversations/${id}`, { method: 'DELETE' }),
  deleteAllConversations: (workspaceId: string) => request<void>(`/conversations?workspace_id=${encodeURIComponent(workspaceId)}`, { method: 'DELETE' }),
  stats: (workspaceId: string) => request<Stats>(`/admin/${workspaceId}/stats`),
  provider: () => request<Provider>('/providers/active'),
  providerCatalog: (refresh = false) => request<ProviderCatalog>(`/providers/catalog${refresh ? '?refresh=true' : ''}`),
  selectProvider: (provider: string, model: string) => request<Provider>('/providers/active', { method: 'PUT', body: JSON.stringify({ provider, model }) }),
  configureProvider: (configuration: ProviderConfiguration) => request<ProviderCatalog>('/providers/configure', { method: 'POST', body: JSON.stringify(configuration) }),
  disconnectProvider: (provider: string) => request<void>(`/providers/${provider}`, { method: 'DELETE' }),
}

export async function streamMessage(
  conversationId: string,
  content: string,
  onEvent: (event: { type: 'metadata' | 'delta' | 'model' | 'citations' | 'done'; content?: string; message_id?: string; citations?: unknown[]; model?: string; fallback?: boolean }) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetchResponse(`${API_URL}/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionStorage.getItem('rag_token') || ''}` },
    body: JSON.stringify({ content }),
    signal,
  })
  if (response.status === 401) {
    window.dispatchEvent(new CustomEvent('rag:unauthorized'))
  }
  if (!response.ok) throw await responseError(response)
  if (!response.body) throw new ApiError('Unable to receive the response. Please try again.', response.status)
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const frames = buffer.split('\n\n')
      buffer = frames.pop() || ''
      for (const frame of frames) {
        const line = frame.split('\n').find((item) => item.startsWith('data: '))
        if (line) onEvent(JSON.parse(line.slice(6)))
      }
    }
  } finally {
    reader.releaseLock()
  }
}
