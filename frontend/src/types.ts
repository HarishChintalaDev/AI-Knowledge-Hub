export type Role = 'owner' | 'admin' | 'member'
export type View = 'chat' | 'documents' | 'admin' | 'models'

export interface User { id: string; name: string; email: string; is_active: boolean }
export interface AuthResponse { access_token: string; token_type: string; user: User }
export interface SSOLookupResult { exists: boolean; domain: string; organization_name: string | null; member_count: number }
export interface GoogleAuthPayload { credential?: string; email?: string; name?: string; picture?: string }
export interface Workspace {
  id: string; name: string; slug: string; allowed_domain: string | null
  is_personal: boolean; role: Role; member_count: number
}
export interface DocumentItem {
  id: string; name: string; content_type: string; size_bytes: number
  status: 'queued' | 'indexing' | 'ready' | 'failed'; chunk_count: number
  error: string | null; created_at: string
}
export interface Citation {
  index: number; chunk_id: string; document_id: string; document_name: string
  page: number | null; section: string | null; excerpt: string; score: number
}
export interface Message {
  id: string; role: 'user' | 'assistant'; content: string; citations: Citation[]
  model: string | null; created_at: string
}
export interface Conversation {
  id: string; workspace_id: string; title: string; document_ids: string[]
  created_at: string; updated_at: string; messages?: Message[]
}
export interface Stats {
  users: number; active_users: number; pending_users: number; documents: number
  failed_documents: number; conversations: number; messages: number; pending_members: unknown[]
}
export interface Member { id: string; user_id: string; name: string; email: string; role: Role }
export interface Provider {
  provider: string; model: string; embedding_provider: string; embedding_model: string; configured: boolean
}
export interface ModelOption { id: string; name: string }
export interface ProviderOption {
  id:
    | 'openai'
    | 'anthropic'
    | 'gemini'
    | 'groq'
    | 'xai'
    | 'deepseek'
    | 'kimi'
    | 'openrouter'
    | 'custom'
  name: string
  kind: 'cloud' | 'custom'
  configured: boolean
  connected_by: 'automatic' | 'environment' | 'user' | 'none'
  models: ModelOption[]
  supports_discovery: boolean
  base_url: string | null
}
export interface ProviderCatalog { active: Provider; providers: ProviderOption[] }
export interface ProviderConfiguration { provider: ProviderOption['id']; api_key: string; base_url?: string; model?: string }
