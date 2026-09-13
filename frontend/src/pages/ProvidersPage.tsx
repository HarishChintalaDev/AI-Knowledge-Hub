import { useState } from 'react'
import {
  AlertCircle, Check, CheckCircle2, ChevronDown, ChevronUp,
  Cpu, Eye, EyeOff, Globe, KeyRound,
  LoaderCircle, RefreshCw, Server, Sparkles, Trash2, Zap,
} from 'lucide-react'
import { api } from '../lib/api'
import ConfirmModal from '../components/ConfirmModal'
import type { ModelCatalogState } from '../lib/useModelCatalog'
import type { Provider, ProviderOption } from '../types'
import { parseModelDisplayName } from '../lib/modelMetadata'

interface Props {
  provider: Provider | null
  catalogState: ModelCatalogState
  onSelectModel?: (providerId: string, modelId: string) => void
}

interface ProviderMeta {
  id: ProviderOption['id']
  name: string
  tagline: string
  description: string
  docsUrl: string
  docsLabel: string
  icon: typeof Sparkles
  tone: string
  placeholderKey: string
  needsBaseUrl?: boolean
  defaultBaseUrl?: string
  popularModels: string[]
}

const PROVIDER_METAS: ProviderMeta[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    tagline: 'GPT-4o, o3-mini & o1 series',
    description: 'Industry-standard multimodal and conversational intelligence models with high instruction fidelity.',
    docsUrl: 'https://platform.openai.com/api-keys',
    docsLabel: 'Get OpenAI Key ↗',
    icon: Sparkles,
    tone: 'teal',
    placeholderKey: 'sk-proj-...',
    popularModels: ['gpt-4o', 'o3-mini', 'o1', 'gpt-4o-mini'],
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    tagline: 'Claude 3.7 Sonnet & 3.5 series',
    description: 'Premier coding, reasoning, and visual analysis models from Anthropic with up to 200k token context.',
    docsUrl: 'https://console.anthropic.com/settings/keys',
    docsLabel: 'Get Anthropic Key ↗',
    icon: Sparkles,
    tone: 'amber',
    placeholderKey: 'sk-ant-api03-...',
    popularModels: ['claude-3-7-sonnet-20250219', 'claude-3-5-sonnet-20241022', 'claude-3-5-haiku-20241022'],
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    tagline: 'Gemini 2.5 Flash & Pro multimodal',
    description: 'Google AI models featuring 1M+ token context windows for processing huge document archives with ease.',
    docsUrl: 'https://aistudio.google.com/app/apikey',
    docsLabel: 'Get Gemini API Key ↗',
    icon: Sparkles,
    tone: 'violet',
    placeholderKey: 'AIzaSy...',
    popularModels: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
  },
  {
    id: 'groq',
    name: 'Groq LPUs',
    tagline: 'Ultra-fast LPU inference',
    description: 'Blazing fast inference powered by custom LPUs. Ideal for real-time RAG, Arabic bilingual models, and fast reasoning.',
    docsUrl: 'https://console.groq.com/keys',
    docsLabel: 'Get Groq API Key ↗',
    icon: Zap,
    tone: 'amber',
    placeholderKey: 'gsk_...',
    popularModels: ['llama-3.3-70b-versatile', 'deepseek-r1-distill-llama-70b', 'qwen-2.5-coder-32b', 'allam-2-7b'],
  },
  {
    id: 'xai',
    name: 'xAI Grok',
    tagline: 'Grok 3 & Grok 2 reasoning series',
    description: 'Concise, high-efficiency models engineered by xAI, optimized for factual knowledge and deep problem solving.',
    docsUrl: 'https://console.x.ai/',
    docsLabel: 'Get xAI Key ↗',
    icon: Cpu,
    tone: 'zinc',
    placeholderKey: 'xai-...',
    popularModels: ['grok-3', 'grok-3-mini', 'grok-2'],
  },
  {
    id: 'ollama',
    name: 'Ollama (Meta Llama & Local)',
    tagline: 'Local LLMs on your machine',
    description: 'Run open-weights models (Meta Llama 3.3, Qwen 2.5, DeepSeek, Mistral) locally with zero API cost and 100% privacy.',
    docsUrl: 'https://ollama.com',
    docsLabel: 'Ollama Guide ↗',
    icon: Cpu,
    tone: 'blue',
    placeholderKey: 'Not required (local engine)',
    defaultBaseUrl: 'http://localhost:11434',
    popularModels: ['llama3.3:latest', 'deepseek-r1:latest', 'qwen2.5-coder:latest', 'mistral-small:latest'],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    tagline: 'Direct DeepSeek R1 & V3 API',
    description: 'Direct connection to api.deepseek.com for frontier chain-of-thought reasoning (DeepSeek R1) and general chat (DeepSeek V3).',
    docsUrl: 'https://platform.deepseek.com/api_keys',
    docsLabel: 'Get DeepSeek Key ↗',
    icon: Cpu,
    tone: 'blue',
    placeholderKey: 'sk-...',
    defaultBaseUrl: 'https://api.deepseek.com',
    popularModels: ['deepseek-chat', 'deepseek-reasoner'],
  },
  {
    id: 'kimi',
    name: 'Moonshot Kimi',
    tagline: 'Direct Moonshot Kimi API',
    description: 'Direct connection to api.moonshot.cn for ultra-long context Kimi k1.5 and Moonshot v1 conversational models.',
    docsUrl: 'https://platform.moonshot.cn/console/api-keys',
    docsLabel: 'Get Kimi API Key ↗',
    icon: Sparkles,
    tone: 'violet',
    placeholderKey: 'sk-...',
    defaultBaseUrl: 'https://api.moonshot.cn/v1',
    popularModels: ['kimi-k1.5', 'moonshot-v1-128k', 'moonshot-v1-32k'],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    tagline: 'Universal gateway to 300+ models',
    description: 'Unified gateway providing access to models across multiple labs with a single API balance.',
    docsUrl: 'https://openrouter.ai/keys',
    docsLabel: 'Get OpenRouter Key ↗',
    icon: Globe,
    tone: 'indigo',
    placeholderKey: 'sk-or-v1-...',
    popularModels: ['anthropic/claude-3.7-sonnet', 'openai/o3-mini', 'openai/gpt-4o', 'deepseek/deepseek-r1'],
  },
  {
    id: 'custom',
    name: 'Custom OpenAI-Compatible API',
    tagline: 'vLLM, LM Studio, Ollama proxy, Self-hosted',
    description: 'Connect any custom or self-hosted endpoint that conforms to the standard OpenAI chat completions format.',
    docsUrl: 'https://platform.openai.com/docs/api-reference',
    docsLabel: 'OpenAI Spec ↗',
    icon: Server,
    tone: 'emerald',
    placeholderKey: 'API key (optional for local)',
    needsBaseUrl: true,
    defaultBaseUrl: 'http://localhost:8000/v1',
    popularModels: ['default'],
  },
]

export default function ProvidersPage({ provider, catalogState, onSelectModel }: Props) {
  const { catalog, loading, reload, acceptCatalog } = catalogState

  // Form states per provider
  const [keys, setKeys] = useState<Record<string, string>>({})
  const [baseUrls, setBaseUrls] = useState<Record<string, string>>({})
  const [showPass, setShowPass] = useState<Record<string, boolean>>({})
  const [busyProvider, setBusyProvider] = useState<string | null>(null)
  const [statusNotice, setStatusNotice] = useState<{ providerId: string; type: 'success' | 'error'; text: string } | null>(null)
  const [disconnectTarget, setDisconnectTarget] = useState<string | null>(null)
  const [expandedModels, setExpandedModels] = useState<Record<string, boolean>>({})

  const providers = catalog?.providers || []

  const handleKeyChange = (providerId: string, val: string) => {
    setKeys((prev) => ({ ...prev, [providerId]: val }))
  }

  const handleBaseUrlChange = (providerId: string, val: string) => {
    setBaseUrls((prev) => ({ ...prev, [providerId]: val }))
  }

  const togglePassword = (providerId: string) => {
    setShowPass((prev) => ({ ...prev, [providerId]: !prev[providerId] }))
  }

  const toggleModelsAccordion = (providerId: string) => {
    setExpandedModels((prev) => ({ ...prev, [providerId]: !prev[providerId] }))
  }

  // Connect or update credentials
  const handleConnect = async (meta: ProviderMeta) => {
    const key = keys[meta.id]?.trim() || ''
    const customBase = baseUrls[meta.id]?.trim() || meta.defaultBaseUrl || ''

    if (meta.id !== 'custom' && meta.id !== 'ollama' && !key) {
      setStatusNotice({ providerId: meta.id, type: 'error', text: 'Please enter an API key.' })
      return
    }

    if (meta.needsBaseUrl && !customBase) {
      setStatusNotice({ providerId: meta.id, type: 'error', text: 'Please specify the API base URL.' })
      return
    }

    setBusyProvider(meta.id)
    setStatusNotice(null)

    try {
      const updated = await api.configureProvider({
        provider: meta.id,
        api_key: key,
        base_url: meta.needsBaseUrl ? customBase : undefined,
      })
      acceptCatalog(updated)
      setKeys((prev) => ({ ...prev, [meta.id]: '' }))
      const provInfo = updated.providers.find((p) => p.id === meta.id)
      const count = provInfo?.models.length || 0
      setStatusNotice({
        providerId: meta.id,
        type: 'success',
        text: `Connected successfully! Discovered ${count} model${count === 1 ? '' : 's'}.`,
      })
    } catch (err) {
      setStatusNotice({
        providerId: meta.id,
        type: 'error',
        text: err instanceof Error ? err.message : 'Connection failed. Please check your credentials.',
      })
    } finally {
      setBusyProvider(null)
    }
  }

  // Disconnect provider
  const handleConfirmDisconnect = async () => {
    if (!disconnectTarget) return
    setBusyProvider(disconnectTarget)
    try {
      await api.disconnectProvider(disconnectTarget)
      await reload(true)
      setStatusNotice({
        providerId: disconnectTarget,
        type: 'success',
        text: 'Provider disconnected successfully.',
      })
      setDisconnectTarget(null)
    } catch (err) {
      setStatusNotice({
        providerId: disconnectTarget,
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to disconnect provider.',
      })
    } finally {
      setBusyProvider(null)
    }
  }

  // Select active model
  const handleSelectActive = async (providerId: string, modelId: string) => {
    setBusyProvider(`${providerId}:${modelId}`)
    try {
      const selected = await api.selectProvider(providerId, modelId)
      if (catalog) {
        acceptCatalog({ ...catalog, active: selected })
      }
      onSelectModel?.(providerId, modelId)
    } catch (err) {
      setStatusNotice({
        providerId,
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to select model.',
      })
    } finally {
      setBusyProvider(null)
    }
  }

  return (
    <section className="min-h-[calc(100vh-2.5rem)] rounded-2xl border border-slate-200 bg-white p-5 shadow-panel dark:border-neutral-800 dark:bg-[#161b22] sm:p-7">
      {/* Page Header */}
      <header className="flex flex-col gap-4 border-b border-slate-200 pb-6 dark:border-neutral-800 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400">
              <Cpu size={16} />
            </span>
            <span className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
              Model Hub Settings
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Supported LLM Providers
          </h1>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-neutral-400">
            Configure API keys for your preferred AI providers. Once connected, all available models automatically populate your model selector.
          </p>
        </div>

        <button
          type="button"
          className="secondary-btn self-start sm:self-auto"
          onClick={() => void reload(true).catch(() => undefined)}
          disabled={loading}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span>Sync & Discover</span>
        </button>
      </header>

      {/* Active Model Summary Banner */}
      <div className="mt-6 flex flex-col gap-3 rounded-xl border border-teal-200 bg-teal-50/60 p-4 dark:border-teal-900/50 dark:bg-teal-950/30 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-teal-600 text-white shadow-sm">
            <Sparkles size={18} />
          </span>
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-teal-800 dark:text-teal-400">
              Currently Active LLM
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              {parseModelDisplayName(provider?.model || 'extractive-grounded-v1')}
              <span className="ml-2 font-mono text-xs font-normal text-slate-500 dark:text-neutral-400">
                ({provider?.provider || 'local'} · {provider?.model || 'extractive-grounded-v1'})
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 self-start text-xs font-medium text-teal-700 dark:text-teal-400 sm:self-auto">
          <span className="inline-block h-2 w-2 rounded-full bg-teal-500 animate-pulse" />
          <span>Ready for chat & knowledge queries</span>
        </div>
      </div>

      {/* Providers Grid */}
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        {PROVIDER_METAS.map((meta) => {
          const prov = providers.find((p) => p.id === meta.id)
          const isConfigured = Boolean(prov?.configured)
          const models = prov?.models || []
          const isBusy = busyProvider === meta.id
          const notice = statusNotice?.providerId === meta.id ? statusNotice : null
          const isExpanded = Boolean(expandedModels[meta.id])

          return (
            <div
              key={meta.id}
              className={`flex flex-col justify-between rounded-xl border p-5 transition ${
                isConfigured
                  ? 'border-slate-200 bg-white dark:border-[#30363d] dark:bg-[#161b22]'
                  : 'border-dashed border-slate-300 bg-slate-50/50 dark:border-neutral-800 dark:bg-[#12161f]'
              }`}
            >
              <div>
                {/* Provider Card Top Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-700 dark:bg-[#21262d] dark:text-neutral-200">
                      <meta.icon size={20} />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">{meta.name}</h2>
                        {isConfigured ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                            <Check size={11} className="stroke-[3]" />
                            <span>Connected</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-[#21262d] dark:text-neutral-400">
                            <span>Not configured</span>
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                        {meta.tagline}
                      </div>
                    </div>
                  </div>

                  {meta.docsUrl && (
                    <a
                      href={meta.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-600 hover:underline dark:text-teal-400 shrink-0"
                    >
                      <span>{meta.docsLabel}</span>
                    </a>
                  )}
                </div>

                <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-neutral-300">
                  {meta.description}
                </p>

                {/* Status Notice Banner */}
                {notice && (
                  <div
                    className={`mt-3 flex items-center gap-2 rounded-lg p-2.5 text-xs ${
                      notice.type === 'success'
                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'border border-red-200 bg-red-50 text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300'
                    }`}
                  >
                    {notice.type === 'success' ? <CheckCircle2 size={13} className="shrink-0" /> : <AlertCircle size={13} className="shrink-0" />}
                    <span>{notice.text}</span>
                  </div>
                )}

                {/* Configuration Inputs */}
                {meta.id !== 'ollama' ? (
                  <div className="mt-4 space-y-2.5">
                    {meta.needsBaseUrl && (
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-700 dark:text-neutral-300">
                          API Base URL
                        </label>
                        <input
                          type="url"
                          placeholder={meta.defaultBaseUrl || 'https://api.example.com/v1'}
                          value={baseUrls[meta.id] ?? prov?.base_url ?? ''}
                          onChange={(e) => handleBaseUrlChange(meta.id, e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-neutral-100"
                        />
                      </div>
                    )}

                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label className="text-xs font-medium text-slate-700 dark:text-neutral-300">
                          {isConfigured ? 'Update API Key' : 'API Key'}
                        </label>
                        {isConfigured && prov?.connected_by && (
                          <span className="text-xs text-slate-500 dark:text-neutral-400">
                            Saved ({prov.connected_by} credential)
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          type={showPass[meta.id] ? 'text' : 'password'}
                          placeholder={isConfigured ? '••••••••••••••••••••••••' : meta.placeholderKey}
                          value={keys[meta.id] || ''}
                          onChange={(e) => handleKeyChange(meta.id, e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 pr-9 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-neutral-100"
                        />
                        <button
                          type="button"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          onClick={() => togglePassword(meta.id)}
                        >
                          {showPass[meta.id] ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Ollama Local Runtimes Info */
                  <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-[#21262d] dark:bg-[#0d1117]">
                    <div className="flex items-center justify-between font-mono text-xs text-slate-600 dark:text-neutral-300">
                      <span>Endpoint: http://localhost:11434</span>
                      <span className={models.length > 0 ? 'text-emerald-600 font-bold' : 'text-amber-600'}>
                        {models.length > 0 ? '● Service Running' : '○ Not Detected'}
                      </span>
                    </div>
                    {models.length === 0 && (
                      <div className="mt-2 text-xs text-slate-500 dark:text-neutral-400">
                        Start Ollama on your machine or pull a model:
                        <code className="mt-1 block rounded bg-slate-200 px-2.5 py-1.5 font-mono text-xs text-slate-800 dark:bg-[#21262d] dark:text-neutral-200">
                          ollama run qwen2.5:7b
                        </code>
                      </div>
                    )}
                  </div>
                )}

                {/* Discovered Models List / Accordion */}
                {models.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-3 dark:border-neutral-800">
                    <button
                      type="button"
                      className="flex w-full items-center justify-between text-xs font-semibold text-slate-700 hover:text-slate-900 dark:text-neutral-300 dark:hover:text-white"
                      onClick={() => toggleModelsAccordion(meta.id)}
                    >
                      <span className="flex items-center gap-1.5">
                        <span>Discovered Models ({models.length})</span>
                      </span>
                      {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>

                    {isExpanded && (
                      <div className="mt-2.5 max-h-48 space-y-1 overflow-y-auto pr-1">
                        {models.map((m) => {
                          const isActive = provider?.provider === meta.id && provider?.model === m.id
                          const isSwitching = busyProvider === `${meta.id}:${m.id}`

                          return (
                            <div
                              key={m.id}
                              className={`flex items-center justify-between rounded-lg p-2 text-xs transition ${
                                isActive
                                  ? 'bg-teal-50 border border-teal-200 text-teal-900 dark:bg-teal-950/40 dark:border-teal-800/60 dark:text-teal-200'
                                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 dark:bg-[#0d1117] dark:hover:bg-[#21262d] dark:text-neutral-200'
                              }`}
                            >
                              <div className="min-w-0 flex-1 pr-2">
                                <div className="truncate font-medium">{parseModelDisplayName(m.name || m.id)}</div>
                                <div className="font-mono text-xs text-slate-400 truncate">{m.id}</div>
                              </div>

                              {isActive ? (
                                <span className="inline-flex items-center gap-1 rounded bg-teal-600 px-2.5 py-0.5 text-xs font-semibold text-white shrink-0">
                                  <Check size={11} /> Active
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-teal-500 hover:text-teal-600 dark:border-[#30363d] dark:bg-[#161b22] dark:text-neutral-300 dark:hover:border-teal-400 shrink-0"
                                  onClick={() => handleSelectActive(meta.id, m.id)}
                                  disabled={Boolean(busyProvider)}
                                >
                                  {isSwitching ? <LoaderCircle size={11} className="animate-spin" /> : 'Use model'}
                                </button>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Bottom Action Buttons */}
              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-neutral-800">
                {meta.id === 'ollama' ? (
                  <button
                    type="button"
                    className="secondary-btn w-full justify-center"
                    onClick={() => void reload(true).catch(() => undefined)}
                    disabled={loading}
                  >
                    <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                    <span>Detect Local Models</span>
                  </button>
                ) : (
                  <>
                    {isConfigured ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline dark:text-rose-400 font-medium"
                        onClick={() => setDisconnectTarget(meta.id)}
                        disabled={Boolean(busyProvider)}
                      >
                        <Trash2 size={12} />
                        <span>Disconnect</span>
                      </button>
                    ) : (
                      <span className="text-xs text-slate-500 dark:text-neutral-400">Enter key to connect</span>
                    )}

                    <button
                      type="button"
                      className="primary-btn text-xs py-1.5 px-3.5"
                      onClick={() => handleConnect(meta)}
                      disabled={isBusy}
                    >
                      {isBusy ? <LoaderCircle size={13} className="animate-spin" /> : <KeyRound size={13} />}
                      <span>{isConfigured ? 'Update Key' : 'Connect Provider'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <ConfirmModal
        isOpen={Boolean(disconnectTarget)}
        title="Disconnect provider credentials?"
        description="Are you sure you want to disconnect this provider? Its API keys will be removed from your secure workspace and its models will no longer be active."
        confirmText="Disconnect"
        cancelText="Cancel"
        isDestructive={true}
        isLoading={Boolean(busyProvider)}
        onConfirm={handleConfirmDisconnect}
        onCancel={() => {
          if (!busyProvider) setDisconnectTarget(null)
        }}
      />
    </section>
  )
}
