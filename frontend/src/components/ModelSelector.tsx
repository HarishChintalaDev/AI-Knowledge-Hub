import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle, Check, ChevronDown, ChevronRight,
  Copy, Cpu, ExternalLink, Eye, EyeOff, Info, KeyRound,
  LoaderCircle, Lock, RefreshCw, Search, ShieldCheck, Sparkles, Star, Volume2, X, Zap,
} from 'lucide-react'
import { api } from '../lib/api'
import ConfirmModal from './ConfirmModal'
import type { ModelCatalogState } from '../lib/useModelCatalog'
import type { Provider, ProviderOption } from '../types'
import {
  DEFAULT_PROVIDER_PREVIEWS,
  PROVIDER_ORDER_MAP,
  filterModels,
  getAvailableCategories,
  groupModelsByProvider,
  normalizeCatalog,
  normalizeModel,
} from '../lib/modelMetadata'
import type { NormalizedModel } from '../lib/modelMetadata'
import './ModelSelector.css'

interface Props {
  active: Provider | null
  catalogState: ModelCatalogState
  compact?: boolean
  onOpenSettings?: () => void
}

interface ProviderConnectMeta {
  id: ProviderOption['id']
  name: string
  badge?: string
  subtitle: string
}

const PROVIDER_CONNECT_INFOS: Record<string, ProviderConnectMeta> = {
  openai: {
    id: 'openai',
    name: 'OpenAI',
    badge: 'GPT & o-Series',
    subtitle: 'Enter API key to connect and auto-discover models',
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic Claude',
    badge: 'Hybrid Reasoning',
    subtitle: 'Enter API key to connect and auto-discover models',
  },
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    badge: 'Multimodal',
    subtitle: 'Enter API key to connect and auto-discover models',
  },
  groq: {
    id: 'groq',
    name: 'Groq LPUs',
    badge: 'Ultra-Fast',
    subtitle: 'Enter API key to connect and auto-discover models',
  },
  xai: {
    id: 'xai',
    name: 'xAI Grok',
    badge: 'Reasoning',
    subtitle: 'Enter API key to connect and auto-discover models',
  },
  ollama: {
    id: 'ollama',
    name: 'Ollama',
    badge: 'Local Engine',
    subtitle: 'Run local open-weight models on your device via Ollama',
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    badge: 'Direct API',
    subtitle: 'Enter API key to connect and auto-discover models',
  },
  kimi: {
    id: 'kimi',
    name: 'Moonshot Kimi',
    badge: 'Direct API',
    subtitle: 'Enter API key to connect and auto-discover models',
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    badge: 'Multi-Lab Hub',
    subtitle: 'Enter API key to connect and discover 300+ models across labs',
  },
  custom: {
    id: 'custom',
    name: 'Custom OpenAI-Compatible API',
    badge: 'Self-Hosted',
    subtitle: 'Connect local vLLM, LM Studio, or private OpenAI gateway',
  },
}

const PROVIDER_KEY_URLS: Record<string, { url: string; label: string }> = {
  groq: { url: 'https://console.groq.com/keys', label: 'Get Groq Key ↗' },
  openai: { url: 'https://platform.openai.com/api-keys', label: 'Get OpenAI Key ↗' },
  anthropic: { url: 'https://console.anthropic.com/settings/keys', label: 'Get Anthropic Key ↗' },
  gemini: { url: 'https://aistudio.google.com/app/apikey', label: 'Get Gemini Key ↗' },
  deepseek: { url: 'https://platform.deepseek.com/api_keys', label: 'Get DeepSeek Key ↗' },
  kimi: { url: 'https://platform.moonshot.cn/console/api-keys', label: 'Get Moonshot Kimi Key ↗' },
  xai: { url: 'https://console.x.ai/', label: 'Get xAI Key ↗' },
  openrouter: { url: 'https://openrouter.ai/keys', label: 'Get OpenRouter Key ↗' },
  ollama: { url: 'https://ollama.com', label: 'Ollama Guide ↗' },
  custom: { url: 'https://platform.openai.com/docs/api-reference', label: 'OpenAI Spec ↗' },
}

function providerDisplayName(provider?: ProviderOption | { id?: string; name?: string }) {
  if (!provider) return 'AI Provider'
  if (provider.id === 'local') return 'Built-in Local'
  if (provider.id === 'ollama') return 'Ollama'
  if (provider.id === 'openai') return 'OpenAI'
  if (provider.id === 'anthropic') return 'Anthropic Claude'
  if (provider.id === 'gemini') return 'Google Gemini'
  if (provider.id === 'deepseek') return 'DeepSeek'
  if (provider.id === 'kimi') return 'Moonshot Kimi'
  if (provider.id === 'groq') return 'Groq LPUs'
  if (provider.id === 'xai') return 'xAI Grok'
  if (provider.id === 'openrouter') return 'OpenRouter'
  if (provider.id === 'custom') return 'Custom Compatible API'
  return provider.name || provider.id || 'AI Provider'
}

function ModelCapabilityIcon({ model, size = 14 }: { model: NormalizedModel; size?: number }) {
  if (model.capabilities.includes('Audio')) {
    return <Volume2 size={size} className="text-purple-400 shrink-0" />
  }
  if (model.type === 'local') {
    return <Cpu size={size} className="text-teal-400 shrink-0" />
  }
  if (model.capabilities.includes('Reasoning')) {
    return <Cpu size={size} className="text-blue-400 shrink-0" />
  }
  if (model.capabilities.includes('Fast') || model.providerId === 'groq') {
    return <Zap size={size} className="text-amber-400 shrink-0" />
  }
  return <Sparkles size={size} className="text-teal-400 shrink-0" />
}

export default function ModelSelector({ active, catalogState, compact = false, onOpenSettings }: Props) {
  const { catalog, loading, setError, acceptCatalog, reload } = catalogState
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [switching, setSwitching] = useState<string | null>(null)
  const [detailModel, setDetailModel] = useState<NormalizedModel | null>(null)
  const [copiedId, setCopiedId] = useState(false)
  const [refreshError, setRefreshError] = useState('')

  // Favorites state persisted in localStorage
  const [favorites, setFavorites] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('rag_favorite_models')
      return saved ? new Set(JSON.parse(saved)) : new Set()
    } catch {
      return new Set()
    }
  })

  // Inline connection / key setup view
  const [showConnect, setShowConnect] = useState(false)
  const [connectProviderId, setConnectProviderId] = useState<ProviderOption['id']>('groq')
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [baseUrlInput, setBaseUrlInput] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [connectError, setConnectError] = useState('')

  // Collapsible dropdown accordion per provider group
  // Keyed by `${selectedCategory}:${groupName}` (or `search:${groupName}`) so all views (All, Fast, Reasoning, Multilingual, etc.) support collapse & expand
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})

  const isGroupExpanded = (groupName: string) => {
    const key = query.trim() ? `search:${groupName}` : `${selectedCategory}:${groupName}`
    return !collapsedGroups[key]
  }

  const toggleGroup = (groupName: string) => {
    const key = query.trim() ? `search:${groupName}` : `${selectedCategory}:${groupName}`
    setCollapsedGroups((prev) => ({
      ...prev,
      [key]: !prev[key],
    }))
  }

  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const id = useId()

  const current = active || catalog?.active
  const providers = useMemo(() => catalog?.providers || [], [catalog?.providers])

  // Toggle favorite
  const toggleFavorite = (modelKey: string, e?: React.MouseEvent) => {
    e?.stopPropagation()
    setFavorites((prev) => {
      const next = new Set(prev)
      if (next.has(modelKey)) {
        next.delete(modelKey)
      } else {
        next.add(modelKey)
      }
      try {
        localStorage.setItem('rag_favorite_models', JSON.stringify(Array.from(next)))
      } catch {
        // ignore
      }
      return next
    })
  }

  // Normalize all models from catalog
  const allNormalizedModels = useMemo(() => {
    return normalizeCatalog(providers, favorites)
  }, [providers, favorites])

  // Active model normalized representation
  const activeNormalized = useMemo<NormalizedModel>(() => {
    if (current) {
      const found = allNormalizedModels.find(
        (m) => m.providerId === current.provider && m.id === current.model
      )
      if (found) return found

      const prov = providers.find((p) => p.id === current.provider)
      return normalizeModel(
        { id: current.model, name: current.model },
        prov || {
          id: current.provider as ProviderOption['id'],
          name: current.provider,
          kind: 'cloud',
          configured: true,
          connected_by: 'user',
          models: [],
          supports_discovery: false,
          base_url: null,
        },
        favorites
      )
    }

    // Default fallback
    return {
      id: 'extractive-grounded-v1',
      displayName: 'Grounded Local Engine',
      providerId: 'local',
      providerGroup: 'Built-in Local',
      description: 'Zero-API-key local keyword & passage extraction engine.',
      capabilities: ['Local', 'Fast'],
      languages: ['Multilingual'],
      type: 'local',
      status: 'ready',
      tags: ['Local', 'Fast'],
    }
  }, [current, allNormalizedModels, providers, favorites])

  // Available categories (only those with at least 1 matching model)
  const availableCategories = useMemo(() => {
    return getAvailableCategories(allNormalizedModels)
  }, [allNormalizedModels])

  // Filtered models based on category and search query
  const filteredModels = useMemo(() => {
    return filterModels(allNormalizedModels, query, selectedCategory)
  }, [allNormalizedModels, query, selectedCategory])

  // Grouped models by Provider/Author
  const groupedModels = useMemo(() => {
    return groupModelsByProvider(filteredModels)
  }, [filteredModels])

  const unconfiguredProviders = useMemo(() => {
    return providers
      .filter((p) => !p.configured && p.id !== 'local')
      .sort((a, b) => (PROVIDER_ORDER_MAP[a.id] ?? 99) - (PROVIDER_ORDER_MAP[b.id] ?? 99))
  }, [providers])

  // Models preview that will be unlocked for currently connecting provider
  const connectModels = useMemo(() => {
    if (!connectProviderId) return []
    const prov = providers.find((p) => p.id === connectProviderId)
    const provOption: ProviderOption = prov || {
      id: connectProviderId,
      name: providerDisplayName({ id: connectProviderId }),
      kind: 'cloud',
      configured: false,
      connected_by: 'none',
      models: [],
      supports_discovery: true,
      base_url: null,
    }
    const previews = prov && prov.models.length > 0
      ? prov.models
      : (DEFAULT_PROVIDER_PREVIEWS[connectProviderId] || [])
    return previews.map((m) => normalizeModel(m, provOption, favorites))
  }, [connectProviderId, providers, favorites])

  const getApiKeyPlaceholder = (providerId: string) => {
    switch (providerId) {
      case 'openai': return 'sk-proj-...'
      case 'anthropic': return 'sk-ant-api03-...'
      case 'gemini': return 'AIzaSy...'
      case 'deepseek': return 'sk-...'
      case 'kimi': return 'sk-...'
      case 'groq': return 'gsk_...'
      case 'xai': return 'xai-...'
      case 'openrouter': return 'sk-or-v1-...'
      default: return 'Paste your API key...'
    }
  }

  const getApiKeyHint = (providerId: string) => {
    switch (providerId) {
      case 'openai': return 'Format: sk-...'
      case 'anthropic': return 'Format: sk-ant-...'
      case 'gemini': return 'Format: AIza...'
      case 'deepseek': return 'Format: sk-...'
      case 'kimi': return 'Format: sk-...'
      case 'groq': return 'Format: gsk_...'
      case 'xai': return 'Format: xai-...'
      case 'openrouter': return 'Format: sk-or-...'
      default: return 'Secret key'
    }
  }

  const closeDropdown = useCallback((restoreFocus = false) => {
    setOpen(false)
    setShowConnect(false)
    setDetailModel(null)
    setConnectError('')
    setRefreshError('')
    if (restoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus())
    }
  }, [])

  // Lock body scroll while modal is open
  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [open])

  // Global Escape key listener
  useEffect(() => {
    if (!open) return
    const handleGlobalKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (detailModel) {
          setDetailModel(null)
        } else if (showConnect) {
          setShowConnect(false)
        } else {
          closeDropdown(true)
        }
      }
    }
    window.addEventListener('keydown', handleGlobalKeyDown)
    return () => window.removeEventListener('keydown', handleGlobalKeyDown)
  }, [open, detailModel, showConnect, closeDropdown])

  // Auto-focus search input when opened
  useEffect(() => {
    if (open && !showConnect && !detailModel) {
      requestAnimationFrame(() => searchRef.current?.focus())
    }
  }, [open, showConnect, detailModel])

  // Select a model
  const handleSelectModel = async (providerId: string, modelId: string) => {
    if (switching || loading) return
    if (current?.provider === providerId && current.model === modelId) {
      closeDropdown(true)
      return
    }
    setSwitching(`${providerId}/${modelId}`)
    setError('')
    try {
      const selected = await api.selectProvider(providerId, modelId)
      if (catalog) {
        acceptCatalog({ ...catalog, active: selected })
      }
      closeDropdown(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not select model. Please try again.')
    } finally {
      setSwitching(null)
    }
  }

  // Refresh model catalog
  const [isRefreshing, setIsRefreshing] = useState(false)
  const handleRefresh = async () => {
    if (loading || isRefreshing) return
    setRefreshError('')
    setIsRefreshing(true)
    try {
      await reload(true)
    } catch {
      setRefreshError('Unable to refresh models. Check your network or provider keys.')
    } finally {
      setIsRefreshing(false)
    }
  }

  // Copy technical ID to clipboard
  const handleCopyTechnicalId = async (idToCopy: string) => {
    try {
      await navigator.clipboard.writeText(idToCopy)
      setCopiedId(true)
      setTimeout(() => setCopiedId(false), 2000)
    } catch {
      // ignore
    }
  }

  // Open connect form for an unconfigured provider
  const startConnect = (providerId: ProviderOption['id']) => {
    const target = providers.find((p) => p.id === providerId)
    setConnectProviderId(providerId)
    setShowConnect(true)
    setDetailModel(null)
    setApiKeyInput('')
    setBaseUrlInput(target?.base_url || '')
    setConnectError('')
  }

  // Save connection
  const handleSaveConnection = async () => {
    if (!apiKeyInput.trim() && connectProviderId !== 'custom') {
      setConnectError('Please enter an API key.')
      return
    }
    setConnecting(true)
    setConnectError('')
    try {
      const updatedCatalog = await api.configureProvider({
        provider: connectProviderId,
        api_key: apiKeyInput.trim(),
        base_url: connectProviderId === 'custom' ? baseUrlInput.trim() : undefined,
      })
      acceptCatalog(updatedCatalog)
      setShowConnect(false)
      setApiKeyInput('')
      setBaseUrlInput('')
    } catch (err) {
      setConnectError(err instanceof Error ? err.message : 'Connection failed. Check your key.')
    } finally {
      setConnecting(false)
    }
  }

  const [disconnectTarget, setDisconnectTarget] = useState<string | null>(null)

  const confirmDisconnect = async () => {
    if (!disconnectTarget) return
    const providerId = disconnectTarget
    setConnecting(true)
    try {
      await api.disconnectProvider(providerId)
      await reload(true)
      setShowConnect(false)
      setDisconnectTarget(null)
    } catch (err) {
      setConnectError(err instanceof Error ? err.message : 'Unable to disconnect.')
    } finally {
      setConnecting(false)
    }
  }

  // Keyboard navigation
  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (detailModel) {
        setDetailModel(null)
      } else if (showConnect) {
        setShowConnect(false)
      } else {
        closeDropdown(true)
      }
    }
  }

  const portalMeta = PROVIDER_KEY_URLS[connectProviderId]

  return (
    <div className={`model-selector-root ${compact ? 'is-header-mode' : 'is-sidebar-mode'}`}>
      {/* Trigger: Top-Right Header Pill (as requested: [ AI icon ] ALLAM 2 7B / Groq · Fast ^) */}
      {compact ? (
        <button
          ref={triggerRef}
          type="button"
          className={`model-header-trigger ${open ? 'is-open' : ''}`}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`Select AI Model. Active model: ${activeNormalized.displayName}`}
          onClick={() => {
            setOpen(!open)
            setQuery('')
            setShowConnect(false)
            setDetailModel(null)
          }}
        >
          <div className="model-trigger-icon-box">
            <ModelCapabilityIcon model={activeNormalized} size={15} />
          </div>
          <div className="model-trigger-label-group">
            <span className="model-trigger-title truncate">{activeNormalized.displayName}</span>
            <span className="model-trigger-sub truncate">
              {activeNormalized.providerGroup} · {activeNormalized.capabilities[0] || 'Ready'}
            </span>
          </div>
          {switching || loading ? (
            <LoaderCircle size={14} className="model-spin text-teal-500 shrink-0 ml-1.5" />
          ) : (
            <ChevronDown size={14} className={`model-trigger-chevron ${open ? 'rotate-180' : ''}`} />
          )}
        </button>
      ) : (
        /* Sidebar Mode: Premium Active AI Engine Card */
        <div className="sidebar-model-container">
          <div className="sidebar-model-header">
            <div className="flex items-center gap-1.5">
              <span className="sidebar-model-icon">
                <Cpu size={14} className="text-teal-600 dark:text-teal-400" />
              </span>
              <span className="sidebar-model-label">Active AI Engine</span>
            </div>
            <div className={`sidebar-model-status ${activeNormalized.status === 'ready' ? 'is-ready' : 'is-pending'}`}>
              <span className="sidebar-model-status-dot" />
              <span>{activeNormalized.status === 'ready' ? 'Connected' : 'Needs Key'}</span>
            </div>
          </div>
          <button
            ref={triggerRef}
            type="button"
            className={`sidebar-model-btn ${open ? 'is-open' : ''}`}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => {
              setOpen(!open)
              setQuery('')
              setShowConnect(false)
              setDetailModel(null)
            }}
          >
            <div className="sidebar-model-icon-box">
              <ModelCapabilityIcon model={activeNormalized} size={15} />
            </div>
            <div className="min-w-0 flex-1 text-left">
              <div className="sidebar-model-btn-name truncate">{activeNormalized.displayName}</div>
              <div className="sidebar-model-btn-sub truncate">
                {activeNormalized.providerGroup} · {activeNormalized.capabilities[0] || 'Ready'}
              </div>
            </div>
            {switching || loading ? (
              <LoaderCircle size={14} className="model-spin text-teal-600 dark:text-teal-400 ml-1 shrink-0" />
            ) : (
              <ChevronDown size={14} className={`sidebar-model-chevron ${open ? 'rotate-180' : ''}`} />
            )}
          </button>
          {onOpenSettings && (
            <div className="sidebar-model-footer">
              <button
                type="button"
                onClick={onOpenSettings}
                className="sidebar-model-link"
              >
                Configure in LLM Providers ↗
              </button>
            </div>
          )}
        </div>
      )}

      {/* Centered Modal with Blurred Backdrop: Search-First + Capability-First + Provider-Grouped */}
      {open &&
        createPortal(
          <div
            className="model-selector-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                closeDropdown(true)
              }
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Select AI Model"
            onKeyDown={handleKeyDown}
          >
            <div
              ref={panelRef}
              id={`${id}-panel`}
              className="model-selector-panel"
              onClick={(e) => e.stopPropagation()}
            >
            {/* View 1: Model Details Inspector */}
            {detailModel ? (
              <div className="model-detail-view">
                <div className="model-panel-header">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="model-icon-btn"
                      onClick={() => setDetailModel(null)}
                      title="Back to models"
                    >
                      <ChevronRight size={16} className="rotate-180" />
                    </button>
                    <div>
                      <h3 className="model-panel-title">{detailModel.displayName}</h3>
                      <p className="model-panel-subtitle">{detailModel.providerGroup}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="model-icon-btn"
                    onClick={() => closeDropdown(true)}
                    title="Close"
                  >
                    <X size={15} />
                  </button>
                </div>

                <div className="model-detail-body">
                  <div className="model-detail-desc">{detailModel.description}</div>

                  <div className="model-detail-meta-grid">
                    <div className="model-detail-meta-item">
                      <span className="model-detail-meta-label">Provider</span>
                      <span className="model-detail-meta-val">{detailModel.providerGroup}</span>
                    </div>
                    <div className="model-detail-meta-item">
                      <span className="model-detail-meta-label">Type</span>
                      <span className="model-detail-meta-val uppercase text-[11px] font-semibold">
                        {detailModel.type}
                      </span>
                    </div>
                    <div className="model-detail-meta-item">
                      <span className="model-detail-meta-label">Status</span>
                      <span className="model-detail-meta-val flex items-center gap-1">
                        {detailModel.status === 'ready' ? (
                          <>
                            <Check size={12} className="text-teal-400" />
                            <span className="text-teal-400">Ready</span>
                          </>
                        ) : (
                          <>
                            <AlertCircle size={12} className="text-amber-400" />
                            <span className="text-amber-400">API Key Required</span>
                          </>
                        )}
                      </span>
                    </div>
                    {detailModel.contextWindow && (
                      <div className="model-detail-meta-item">
                        <span className="model-detail-meta-label">Context Window</span>
                        <span className="model-detail-meta-val">{detailModel.contextWindow}</span>
                      </div>
                    )}
                  </div>

                  {/* Capabilities & Languages */}
                  <div className="space-y-2 mt-3">
                    <span className="text-[11px] font-medium text-slate-400">Capabilities:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {detailModel.capabilities.map((c) => (
                        <span key={c} className="model-badge">
                          {c}
                        </span>
                      ))}
                      {detailModel.languages.map((l) => (
                        <span key={l} className="model-badge is-lang">
                          {l}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Exact Technical Model ID with Copy button */}
                  <div className="model-technical-box">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] uppercase font-bold tracking-wider text-slate-400">
                        Technical Model ID
                      </span>
                      <button
                        type="button"
                        className="model-copy-btn"
                        onClick={() => handleCopyTechnicalId(detailModel.id)}
                      >
                        {copiedId ? (
                          <>
                            <Check size={11} className="text-teal-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy size={11} />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <code className="model-technical-id">{detailModel.id}</code>
                  </div>
                </div>

                <div className="model-detail-footer">
                  <button
                    type="button"
                    className="model-btn-secondary"
                    onClick={() => setDetailModel(null)}
                  >
                    Back
                  </button>
                  {current?.provider === detailModel.providerId && current.model === detailModel.id ? (
                    <div className="text-xs text-teal-400 font-medium flex items-center gap-1.5 py-1.5 px-3 rounded-lg bg-teal-950/40 border border-teal-500/30">
                      <Check size={13} />
                      <span>Currently Active</span>
                    </div>
                  ) : detailModel.status === 'needs_key' ? (
                    <button
                      type="button"
                      className="model-btn-primary"
                      onClick={() => {
                        if (onOpenSettings) {
                          closeDropdown()
                          onOpenSettings()
                        } else {
                          startConnect(detailModel.providerId as ProviderOption['id'])
                        }
                      }}
                    >
                      <KeyRound size={13} />
                      <span>Configure {detailModel.providerGroup} Key</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="model-btn-primary"
                      onClick={() => handleSelectModel(detailModel.providerId, detailModel.id)}
                      disabled={Boolean(switching) || loading}
                    >
                      {switching ? <LoaderCircle size={13} className="model-spin" /> : 'Select This Model'}
                    </button>
                  )}
                </div>
              </div>
            ) : showConnect ? (
              /* View 2: Connect Provider Form */
              <div className="sidebar-model-connect-view">
                <div className="model-panel-header">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Lock size={15} />
                    </div>
                    <div>
                      <h3 className="model-panel-title">Connect {providerDisplayName({ id: connectProviderId })}</h3>
                      <p className="model-panel-subtitle">
                        {connectModels.length > 0
                          ? `Unlock ${connectModels.length} models for this workspace.`
                          : 'Enter your API credentials to activate this provider.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="model-icon-btn"
                    onClick={() => closeDropdown(true)}
                    title="Close"
                    aria-label="Close"
                  >
                    <X size={15} />
                  </button>
                </div>

                <div className="p-4 space-y-4 flex-1 overflow-y-auto min-h-0">
                  {/* Unlocked Models & Official Portal Link Banner */}
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-slate-800/80 dark:bg-slate-900/60 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600 dark:text-slate-300">
                        {connectModels.length > 0
                          ? `Unlocks ${connectModels.length} models:`
                          : 'Official Provider Portal:'}
                      </span>
                      {portalMeta?.url && (
                        <a
                          href={portalMeta.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 inline-flex items-center gap-1 font-semibold hover:underline"
                        >
                          <span>{portalMeta.label}</span>
                          <ExternalLink size={11} aria-hidden="true" />
                        </a>
                      )}
                    </div>
                    {connectModels.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {connectModels.slice(0, 4).map((m) => (
                          <span
                            key={m.id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 shadow-2xs"
                          >
                            <Cpu size={10} className="text-emerald-500 shrink-0" />
                            <span className="truncate max-w-[140px]">{m.displayName}</span>
                          </span>
                        ))}
                        {connectModels.length > 4 && (
                          <span className="px-1.5 py-0.5 rounded-md text-[11px] text-slate-400 font-medium self-center">
                            +{connectModels.length - 4} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Error Alert */}
                  {connectError && (
                    <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-2">
                      <AlertCircle size={15} className="shrink-0" />
                      <span>{connectError}</span>
                    </div>
                  )}

                  {/* Custom Base URL (if custom provider) */}
                  {connectProviderId === 'custom' && (
                    <div className="space-y-1.5">
                      <label htmlFor="custom-base-url" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Base URL (OpenAI-Compatible)
                      </label>
                      <input
                        id="custom-base-url"
                        type="url"
                        placeholder="http://localhost:8000/v1"
                        value={baseUrlInput}
                        onChange={(e) => setBaseUrlInput(e.target.value)}
                        className="sidebar-model-input"
                      />
                    </div>
                  )}

                  {/* API Key Input Field */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <label htmlFor="provider-api-key">
                        {providerDisplayName({ id: connectProviderId })} API Key
                      </label>
                      <span className="text-[11px] font-normal text-slate-400">
                        {getApiKeyHint(connectProviderId || '')}
                      </span>
                    </div>
                    <div className="relative flex items-center w-full">
                      <div className="absolute left-3 text-slate-400 pointer-events-none flex items-center justify-center">
                        <KeyRound size={14} />
                      </div>
                      <input
                        id="provider-api-key"
                        type={showPassword ? 'text' : 'password'}
                        placeholder={getApiKeyPlaceholder(connectProviderId || '')}
                        value={apiKeyInput}
                        onChange={(e) => setApiKeyInput(e.target.value)}
                        className="sidebar-model-input has-prefix has-suffix"
                        autoFocus
                        autoComplete="off"
                        spellCheck={false}
                      />
                      <button
                        type="button"
                        className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Hide API key' : 'Show API key'}
                      >
                        {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>

                  {/* Security Assurance Note */}
                  <div className="flex items-start gap-2 rounded-xl bg-slate-100/60 dark:bg-slate-900/40 border border-slate-200/60 dark:border-slate-800/60 p-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <ShieldCheck size={14} className="text-emerald-500 shrink-0 mt-0.5" />
                    <span>Your API key is encrypted and stored in your workspace session. It is never exposed in client logs or shared.</span>
                  </div>
                </div>

                <div className="model-detail-footer">
                  <button
                    type="button"
                    className="model-btn-secondary"
                    onClick={() => setShowConnect(false)}
                    disabled={connecting}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    className="model-btn-primary"
                    onClick={handleSaveConnection}
                    disabled={connecting || (!apiKeyInput.trim() && connectProviderId !== 'custom')}
                  >
                    {connecting ? (
                      <>
                        <LoaderCircle size={13} className="model-spin" />
                        <span>Connecting...</span>
                      </>
                    ) : (
                      <>
                        <Check size={13} />
                        <span>Connect & Save</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              /* View 3: Search-First + Capability-First Model Directory */
              <div className="model-directory-view">
                {/* Header: Title + Subtitle + Refresh + Close */}
                <div className="model-panel-header">
                  <div>
                    <h3 className="model-panel-title">Select AI Model</h3>
                    <p className="model-panel-subtitle">Choose the model that best fits your task.</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className="model-icon-btn"
                      onClick={handleRefresh}
                      disabled={loading || isRefreshing || Boolean(switching)}
                      title={loading || isRefreshing ? 'Discovering models...' : 'Refresh models from backend'}
                      aria-label={loading || isRefreshing ? 'Discovering models...' : 'Refresh models'}
                    >
                      {loading || isRefreshing ? (
                        <LoaderCircle size={15} className="animate-spin text-emerald-400" aria-hidden="true" />
                      ) : (
                        <RefreshCw size={14} aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      className="model-icon-btn"
                      onClick={() => closeDropdown(true)}
                      title="Close"
                      aria-label="Close dialog"
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>

                {refreshError && (
                  <div className="mx-4 mt-2 p-2 rounded-lg bg-red-950/40 border border-red-800/50 text-[11px] text-red-300 flex items-center justify-between">
                    <span>{refreshError}</span>
                    <button
                      type="button"
                      className="text-teal-400 underline ml-2 font-medium"
                      onClick={handleRefresh}
                    >
                      Try again
                    </button>
                  </div>
                )}

                {/* Primary Search Field */}
                <div className="model-search-container">
                  <div className="model-search-box">
                    <Search size={14} className="text-slate-400 shrink-0" />
                    <input
                      ref={searchRef}
                      type="search"
                      placeholder="Search models, providers, or capabilities..."
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      className="model-search-input"
                      aria-label="Search models"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery('')}
                        className="text-slate-400 hover:text-slate-200 p-0.5"
                        aria-label="Clear search"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Smart Dynamic Capability Filter Chips */}
                {availableCategories.length > 1 && (
                  <div className="model-chips-rail" role="tablist" aria-label="Model categories">
                    {availableCategories.map((c) => {
                      const isActive = selectedCategory === c.id
                      return (
                        <button
                          key={c.id}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          className={`model-chip-btn ${isActive ? 'is-active' : ''}`}
                          onClick={() => setSelectedCategory(c.id)}
                        >
                          {c.id === 'favorites' && <Star size={11} className="fill-amber-400 text-amber-400" />}
                          <span>{c.label}</span>
                        </button>
                      )
                    })}
                  </div>
                )}

                {/* Scrollable Model Results Area */}
                <div className="model-scroll-container" role="listbox" aria-label="Available Models">
                  {isRefreshing || (loading && !catalog) ? (
                    /* Proper Loading State */
                    <div className="p-4 space-y-4">
                      <div className="flex items-center justify-center gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-400 animate-pulse">
                        <LoaderCircle size={16} className="animate-spin text-emerald-400 shrink-0" aria-hidden="true" />
                        <span>Discovering models from AI providers...</span>
                      </div>
                      <div className="space-y-3 pt-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <div key={n} className="model-skeleton-row">
                            <div className="model-skeleton-circle" />
                            <div className="space-y-1.5 flex-1">
                              <div className="model-skeleton-line w-3/4" />
                              <div className="model-skeleton-line w-1/2 h-2.5" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : groupedModels.length === 0 ? (
                    /* Empty Search Results */
                    <div className="model-empty-container">
                      <div className="model-empty-title">
                        {selectedCategory !== 'all' ? `No ${selectedCategory} models available` : 'No models found'}
                      </div>
                      <p className="model-empty-text">
                        {selectedCategory === 'local'
                          ? 'Only on-device models are shown here. Use the Built-in Grounded engine or start Ollama.'
                          : selectedCategory === 'reasoning'
                          ? 'No reasoning models are currently connected. Connect OpenAI (o-series), DeepSeek (R1), or xAI (Grok) to unlock reasoning.'
                          : 'Try searching for another name, provider (e.g. Groq), or clear the capability filter.'}
                      </p>
                      {(query || selectedCategory !== 'all') && (
                        <button
                          type="button"
                          className="model-empty-clear-btn"
                          onClick={() => {
                            setQuery('')
                            setSelectedCategory('all')
                          }}
                        >
                          Show all models
                        </button>
                      )}
                    </div>
                  ) : (
                    /* Provider-Grouped Model Rows with Collapsible Accordion Dropdown */
                    groupedModels.map(({ groupName, models }) => {
                      const isExpanded = isGroupExpanded(groupName)
                      const activeInGroup = models.find((m) => current?.provider === m.providerId && current.model === m.id)

                      return (
                        <div key={groupName} className="model-provider-group">
                          {/* Collapsible Provider Header Button / Dropdown Trigger */}
                          <button
                            type="button"
                            className="model-group-header-btn"
                            onClick={() => toggleGroup(groupName)}
                            aria-expanded={isExpanded}
                            title={isExpanded ? `Collapse ${groupName} models` : `Expand ${groupName} models dropdown`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="model-group-title">{groupName}</span>
                              <span className="model-group-count">
                                {models.length} {models.length === 1 ? 'model' : 'models'}
                              </span>
                              {activeInGroup && !isExpanded && (
                                <span className="model-group-active-badge truncate">
                                  ● {activeInGroup.displayName}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 text-slate-400">
                              <span className="text-[10px] font-medium hidden sm:inline text-slate-500 dark:text-slate-400">
                                {isExpanded ? 'Collapse' : 'Expand'}
                              </span>
                              <ChevronDown
                                size={14}
                                className={`transition-transform duration-200 ${isExpanded ? 'rotate-180 text-teal-600 dark:text-teal-400' : ''}`}
                              />
                            </div>
                          </button>

                          {/* Collapsible Models Dropdown */}
                          {isExpanded && (
                            <div className="model-group-dropdown-content space-y-1 mt-1 pl-1">
                              {models.map((model) => {
                                const isSelected = current?.provider === model.providerId && current.model === model.id
                                const isSwitchingThis = switching === `${model.providerId}/${model.id}`
                                const modelKey = `${model.providerId}:${model.id}`
                                const isFav = favorites.has(modelKey)

                                return (
                                  <div
                                    key={model.id}
                                    role="option"
                                    aria-selected={isSelected}
                                    className={`model-row ${isSelected ? 'is-selected' : ''}`}
                                    onClick={() => {
                                      if (model.status === 'needs_key') {
                                        startConnect(model.providerId as ProviderOption['id'])
                                      } else {
                                        handleSelectModel(model.providerId, model.id)
                                      }
                                    }}
                                  >
                                    {/* Left Icon */}
                                    <div className="model-row-icon-wrap">
                                      <ModelCapabilityIcon model={model} size={15} />
                                    </div>

                                    {/* Main Column: Human Display Name + Provider & Capabilities */}
                                    <div className="model-row-main min-w-0 flex-1 text-left">
                                      <div className="flex items-center gap-1.5">
                                        <span className="model-row-name truncate">{model.displayName}</span>
                                        {model.isRecommended && (
                                          <span className="model-badge is-recommended">Recommended</span>
                                        )}
                                      </div>
                                      <div className="model-row-sub flex items-center gap-1.5 flex-wrap">
                                        <span className="model-row-provider truncate">{model.providerGroup}</span>
                                        {model.capabilities.map((cap) => (
                                          <span key={cap} className="model-row-cap-tag">
                                            · {cap}
                                          </span>
                                        ))}
                                      </div>
                                    </div>

                                    {/* Right Actions: Status Badge, Details Button, Favorite, Selection */}
                                    <div className="model-row-actions flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                                      {/* Status indicator */}
                                      {isSelected ? (
                                        <span className="model-selected-badge">
                                          <Check size={12} className="stroke-[3]" />
                                          <span>Selected</span>
                                        </span>
                                      ) : null}

                                      {/* Info / Details Button */}
                                      <button
                                        type="button"
                                        className="model-action-btn"
                                        onClick={() => setDetailModel(model)}
                                        title="View model details & technical ID"
                                        aria-label="Model details"
                                      >
                                        <Info size={13} />
                                      </button>

                                      {/* Star / Favorite Button */}
                                      <button
                                        type="button"
                                        className={`model-action-btn ${isFav ? 'is-favorited' : ''}`}
                                        onClick={(e) => toggleFavorite(modelKey, e)}
                                        title={isFav ? 'Remove from favorites' : 'Pin to favorites'}
                                        aria-label="Favorite"
                                      >
                                        <Star size={13} className={isFav ? 'fill-amber-400 text-amber-400' : ''} />
                                      </button>

                                      {isSwitchingThis && (
                                        <LoaderCircle size={14} className="model-spin text-teal-400 ml-1" />
                                      )}
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )
                    })
                  )}

                  {/* Connect AI Providers to Unlock Models Section (only on 'All' view so capability filters like Local/Reasoning show ONLY those models) */}
                  {unconfiguredProviders.length > 0 && !query && selectedCategory === 'all' && (
                    <div className="model-connect-section">
                      <div className="model-connect-section-header">
                        <div className="flex items-center gap-1.5">
                          <Sparkles size={13} className="text-emerald-500 shrink-0" />
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            Connect AI Providers
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          Enter key to unlock models
                        </span>
                      </div>

                      <div className="model-connect-cards-grid">
                        {unconfiguredProviders.map((prov) => {
                          const info = PROVIDER_CONNECT_INFOS[prov.id] || {
                            id: prov.id,
                            name: prov.name,
                            badge: 'Cloud',
                            subtitle: `Enter ${prov.name} API key to connect and auto-discover models`,
                          }
                          return (
                            <div
                              key={prov.id}
                              className="model-connect-card"
                              onClick={() => startConnect(prov.id)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => e.key === 'Enter' && startConnect(prov.id)}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <span className="model-connect-card-title">{info.name}</span>
                                    {info.badge && (
                                      <span className="model-connect-card-badge">{info.badge}</span>
                                    )}
                                  </div>
                                  <p className="model-connect-card-sub">{info.subtitle}</p>
                                </div>
                                <button
                                  type="button"
                                  className="model-connect-card-action-btn"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    startConnect(prov.id)
                                  }}
                                >
                                  <KeyRound size={11} />
                                  <span>Enter Key</span>
                                </button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer: Connect Providers / Sync Status */}
                <div className="model-panel-footer">
                  {onOpenSettings ? (
                    <button
                      type="button"
                      className="model-footer-connect-btn"
                      onClick={() => {
                        closeDropdown()
                        onOpenSettings()
                      }}
                    >
                      <KeyRound size={12} />
                      <span>Configure LLM Providers</span>
                    </button>
                  ) : unconfiguredProviders.length > 0 ? (
                    <button
                      type="button"
                      className="model-footer-connect-btn"
                      onClick={() => startConnect(unconfiguredProviders[0]?.id || 'groq')}
                    >
                      <KeyRound size={12} />
                      <span>Connect more providers ({unconfiguredProviders.length})</span>
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">All providers connected</span>
                  )}

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 font-mono">
                      {allNormalizedModels.length} models
                    </span>
                  </div>
                </div>
              </div>
            )}
            </div>
          </div>,
          document.body
        )}

      <ConfirmModal
        isOpen={Boolean(disconnectTarget)}
        title="Disconnect provider?"
        description="Are you sure you want to disconnect this AI provider? You will need to enter your API key again to use its models."
        confirmText="Disconnect"
        cancelText="Cancel"
        isDestructive={true}
        isLoading={connecting}
        onConfirm={confirmDisconnect}
        onCancel={() => {
          if (!connecting) setDisconnectTarget(null)
        }}
      />
    </div>
  )
}
