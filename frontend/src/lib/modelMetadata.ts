import type { ModelOption, ProviderOption } from '../types'

export interface NormalizedModel {
  id: string // Exact technical model ID (e.g. 'canopylabs/orpheus-v1-english')
  displayName: string // Human-friendly name (e.g. 'Orpheus V1 English')
  providerId: string // Provider ID (e.g. 'groq', 'openai', 'local')
  providerGroup: string // Human-friendly provider/author group (e.g. 'Canopy Labs', 'Groq', 'Meta')
  description: string
  capabilities: string[] // e.g. ['Audio', 'English', 'Fast']
  languages: string[] // e.g. ['English', 'Arabic']
  contextWindow?: string
  type: 'local' | 'cloud'
  status: 'ready' | 'loading' | 'unavailable' | 'offline' | 'needs_key'
  speed?: 'fast' | 'standard'
  tags: string[]
  isFavorite?: boolean
  isRecommended?: boolean
}

// Known model curated metadata (to provide rich, verified details without inventing claims)
const KNOWN_METADATA: Record<string, Partial<NormalizedModel>> = {
  'extractive-grounded-v1': {
    displayName: 'Grounded Local Engine',
    providerGroup: 'Built-in Local',
    description: 'Zero-API-key local keyword & semantic passage extraction engine running on device.',
    capabilities: ['Local', 'Grounded', 'Fast'],
    languages: ['Multilingual'],
    type: 'local',
    speed: 'fast',
  },
  'allam-2-7b': {
    displayName: 'ALLAM 2 7B',
    providerGroup: 'Groq',
    description: 'High-performance Arabic and English bilingual foundation model optimized for fast responses.',
    capabilities: ['Arabic', 'English', 'Fast', 'General'],
    languages: ['Arabic', 'English'],
    contextWindow: '8k tokens',
    speed: 'fast',
  },
  'canopylabs/orpheus-v1-english': {
    displayName: 'Orpheus V1 English',
    providerGroup: 'Canopy Labs',
    description: 'Expressive neural speech & voice processing model specialized in English.',
    capabilities: ['Audio', 'English', 'Fast'],
    languages: ['English'],
    speed: 'fast',
  },
  'canopylabs/orpheus-arabic-saudi': {
    displayName: 'Orpheus Arabic Saudi',
    providerGroup: 'Canopy Labs',
    description: 'Expressive neural Arabic voice & speech synthesis model with Saudi regional nuance.',
    capabilities: ['Audio', 'Arabic'],
    languages: ['Arabic'],
  },
  'groq/compound': {
    displayName: 'Compound',
    providerGroup: 'Groq',
    description: 'Low-latency compound reasoning and inference system accelerated by Groq LPU.',
    capabilities: ['Fast', 'General', 'Reasoning'],
    languages: ['Multilingual'],
    speed: 'fast',
  },
  'groq/compound-mini': {
    displayName: 'Compound Mini',
    providerGroup: 'Groq',
    description: 'Ultra-fast lightweight compound model designed for rapid task completion and queries.',
    capabilities: ['Fast', 'General'],
    languages: ['Multilingual'],
    speed: 'fast',
  },
  'meta-llama/llama-prompt-guard-2-22m': {
    displayName: 'Llama Prompt Guard 2',
    providerGroup: 'Meta',
    description: 'Defensive safety classifier developed by Meta to safeguard against prompt injection and jailbreaks.',
    capabilities: ['Safety'],
    languages: ['Multilingual'],
    speed: 'fast',
  },
  'llama-3.3-70b-versatile': {
    displayName: 'Llama 3.3 70B Versatile',
    providerGroup: 'Meta',
    description: 'High-intelligence open weights model with strong reasoning, instruction following, and multilingual fluency.',
    capabilities: ['General', 'Reasoning', 'Fast'],
    languages: ['Multilingual'],
    contextWindow: '128k tokens',
    speed: 'fast',
  },
  'llama-3.1-8b-instant': {
    displayName: 'Llama 3.1 8B Instant',
    providerGroup: 'Meta',
    description: 'Lightweight, ultra-fast instruction-tuned model with sub-second response times.',
    capabilities: ['Fast', 'General'],
    languages: ['Multilingual'],
    contextWindow: '128k tokens',
    speed: 'fast',
  },
  'deepseek-r1-distill-llama-70b': {
    displayName: 'DeepSeek R1 Distill Llama 70B',
    providerGroup: 'DeepSeek',
    description: 'Advanced reasoning model with chain-of-thought distillation for mathematics, logic, and code.',
    capabilities: ['Reasoning', 'Coding'],
    languages: ['Multilingual'],
    contextWindow: '128k tokens',
  },
  'qwen-2.5-coder-32b': {
    displayName: 'Qwen 2.5 Coder 32B',
    providerGroup: 'Qwen',
    description: 'Expert coding model optimized for code completion, refactoring, and technical problem solving.',
    capabilities: ['Coding', 'Fast'],
    languages: ['Multilingual'],
    contextWindow: '32k tokens',
    speed: 'fast',
  },
  'gpt-4.1-mini': {
    displayName: 'GPT-4.1 Mini',
    providerGroup: 'OpenAI',
    description: 'Fast, cost-effective multimodal model for high-volume conversational tasks.',
    capabilities: ['Fast', 'General'],
    languages: ['Multilingual'],
    contextWindow: '128k tokens',
    speed: 'fast',
  },
  'gpt-4o': {
    displayName: 'GPT-4o',
    providerGroup: 'OpenAI',
    description: 'Flagship multimodal reasoning model with advanced natural language comprehension.',
    capabilities: ['Reasoning', 'General', 'Multilingual'],
    languages: ['Multilingual'],
    contextWindow: '128k tokens',
  },
  'gpt-4o-mini': {
    displayName: 'GPT-4o Mini',
    providerGroup: 'OpenAI',
    description: 'Fast, compact intelligence model balancing low latency with high accuracy.',
    capabilities: ['Fast', 'General'],
    languages: ['Multilingual'],
    contextWindow: '128k tokens',
    speed: 'fast',
  },
  'o3-mini': {
    displayName: 'o3 Mini',
    providerGroup: 'OpenAI',
    description: "OpenAI's latest high-speed reasoning model, optimized for math, science, coding, and fast logic.",
    capabilities: ['Reasoning', 'Coding', 'Fast'],
    languages: ['Multilingual'],
    contextWindow: '200k tokens',
    speed: 'fast',
  },
  'o1': {
    displayName: 'o1',
    providerGroup: 'OpenAI',
    description: "OpenAI's flagship deep reasoning model featuring full chain-of-thought problem solving.",
    capabilities: ['Reasoning', 'Coding', 'Multilingual'],
    languages: ['Multilingual'],
    contextWindow: '200k tokens',
  },
  'o1-mini': {
    displayName: 'o1 Mini',
    providerGroup: 'OpenAI',
    description: 'Fast, compact reasoning model specialized in STEM and coding at low latency.',
    capabilities: ['Reasoning', 'Fast', 'Coding'],
    languages: ['Multilingual'],
    contextWindow: '128k tokens',
    speed: 'fast',
  },
  'chatgpt-4o-latest': {
    displayName: 'ChatGPT-4o Latest',
    providerGroup: 'OpenAI',
    description: "Continuously updated dynamic GPT-4o model reflecting OpenAI's latest research enhancements.",
    capabilities: ['General', 'Reasoning', 'Fast'],
    languages: ['Multilingual'],
    contextWindow: '128k tokens',
    speed: 'fast',
  },
  'gemini-2.5-flash': {
    displayName: 'Gemini 2.5 Flash',
    providerGroup: 'Google Gemini',
    description: 'Next-generation high-speed multimodal model with expansive context processing.',
    capabilities: ['Fast', 'Multilingual', 'General'],
    languages: ['Multilingual'],
    contextWindow: '1M tokens',
    speed: 'fast',
  },
  'gemini-2.5-pro': {
    displayName: 'Gemini 2.5 Pro',
    providerGroup: 'Google Gemini',
    description: 'Highly capable reasoning model for complex multimodal problem solving and coding.',
    capabilities: ['Reasoning', 'Coding', 'Multilingual'],
    languages: ['Multilingual'],
    contextWindow: '2M tokens',
  },
  'gemini-2.0-flash': {
    displayName: 'Gemini 2.0 Flash',
    providerGroup: 'Google Gemini',
    description: 'Google next-generation frontier model delivering sub-second multimodal responses with 1M context.',
    capabilities: ['Fast', 'Multilingual', 'General'],
    languages: ['Multilingual'],
    contextWindow: '1M tokens',
    speed: 'fast',
  },
  'google/gemini-2.0-flash-001': {
    displayName: 'Gemini 2.0 Flash',
    providerGroup: 'Google',
    description: 'Google next-generation frontier model delivering sub-second multimodal responses with 1M context.',
    capabilities: ['Fast', 'Multilingual', 'General'],
    languages: ['Multilingual'],
    contextWindow: '1M tokens',
    speed: 'fast',
  },
  'deepseek/deepseek-r1': {
    displayName: 'DeepSeek R1',
    providerGroup: 'DeepSeek',
    description: 'Frontier open-weights reasoning model with state-of-the-art chain-of-thought logic.',
    capabilities: ['Reasoning', 'Coding', 'Multilingual'],
    languages: ['Multilingual'],
    contextWindow: '128k tokens',
  },
  'anthropic/claude-3.5-sonnet': {
    displayName: 'Claude 3.5 Sonnet',
    providerGroup: 'Anthropic',
    description: "Anthropic's premier intelligence model excelling at complex coding, reasoning, and visual analysis.",
    capabilities: ['Coding', 'Reasoning', 'Multilingual'],
    languages: ['Multilingual'],
    contextWindow: '200k tokens',
    speed: 'fast',
  },
  'meta-llama/llama-3.3-70b-instruct': {
    displayName: 'Llama 3.3 70B Instruct',
    providerGroup: 'Meta',
    description: 'Meta premier open weights foundation model with 70B parameters and 128k context.',
    capabilities: ['General', 'Reasoning', 'Fast'],
    languages: ['Multilingual'],
    contextWindow: '128k tokens',
    speed: 'fast',
  },
  'grok-3-mini': {
    displayName: 'Grok 3 Mini',
    providerGroup: 'xAI',
    description: 'Concise, high-efficiency reasoning model developed by xAI.',
    capabilities: ['Fast', 'Reasoning'],
    languages: ['Multilingual'],
    speed: 'fast',
  },
  'grok-2': {
    displayName: 'Grok 2',
    providerGroup: 'xAI',
    description: 'xAI frontier reasoning model with advanced understanding and broad knowledge.',
    capabilities: ['Reasoning', 'General'],
    languages: ['Multilingual'],
  },
  'grok-2-vision': {
    displayName: 'Grok 2 Vision',
    providerGroup: 'xAI',
    description: 'Multimodal vision model by xAI for diagrammatic and image comprehension.',
    capabilities: ['General', 'Fast'],
    languages: ['Multilingual'],
    speed: 'fast',
  },
  'claude-3-5-sonnet-20241022': {
    displayName: 'Claude 3.5 Sonnet',
    providerGroup: 'Anthropic',
    description: "Anthropic's premier intelligence model excelling at complex coding, reasoning, and visual analysis.",
    capabilities: ['Coding', 'Reasoning', 'Multilingual'],
    languages: ['Multilingual'],
    contextWindow: '200k tokens',
    speed: 'fast',
  },
  'claude-3-5-haiku-20241022': {
    displayName: 'Claude 3.5 Haiku',
    providerGroup: 'Anthropic',
    description: "Anthropic's ultra-fast, lightweight frontier model with high intelligence and minimal latency.",
    capabilities: ['Fast', 'Coding', 'General'],
    languages: ['Multilingual'],
    contextWindow: '200k tokens',
    speed: 'fast',
  },
  'claude-3-7-sonnet-20250219': {
    displayName: 'Claude 3.7 Sonnet',
    providerGroup: 'Anthropic',
    description: "Anthropic's hybrid reasoning flagship with dynamic thinking capabilities.",
    capabilities: ['Reasoning', 'Coding', 'Multilingual'],
    languages: ['Multilingual'],
    contextWindow: '200k tokens',
    speed: 'fast',
  },
  'claude-3-opus-20240229': {
    displayName: 'Claude 3 Opus',
    providerGroup: 'Anthropic',
    description: "Anthropic's powerhouse model for highly complex analysis and domain synthesis.",
    capabilities: ['Reasoning', 'General', 'Multilingual'],
    languages: ['Multilingual'],
    contextWindow: '200k tokens',
  },
  'deepseek-chat': {
    displayName: 'DeepSeek V3 (Chat)',
    providerGroup: 'DeepSeek',
    description: 'State-of-the-art 671B MoE architecture with ultra-high quality chat, coding, and general tasks.',
    capabilities: ['Fast', 'Coding', 'General'],
    languages: ['Multilingual'],
    contextWindow: '64k tokens',
    speed: 'fast',
  },
  'deepseek-reasoner': {
    displayName: 'DeepSeek R1 (Reasoner)',
    providerGroup: 'DeepSeek',
    description: "DeepSeek's breakthrough open reasoning model with full chain-of-thought mathematical and logic solving.",
    capabilities: ['Reasoning', 'Coding', 'Multilingual'],
    languages: ['Multilingual'],
    contextWindow: '64k tokens',
  },
  'kimi-k1.5': {
    displayName: 'Kimi k1.5',
    providerGroup: 'Moonshot Kimi',
    description: "Moonshot AI's next-generation multimodal model with advanced reasoning and long context.",
    capabilities: ['Reasoning', 'Fast', 'Multilingual'],
    languages: ['Multilingual'],
    contextWindow: '128k tokens',
    speed: 'fast',
  },
  'moonshot-v1-128k': {
    displayName: 'Moonshot v1 128k',
    providerGroup: 'Moonshot Kimi',
    description: 'Moonshot AI massive context model capable of parsing long documents and deep research.',
    capabilities: ['General', 'Multilingual'],
    languages: ['Multilingual'],
    contextWindow: '128k tokens',
  },
  'moonshot-v1-32k': {
    displayName: 'Moonshot v1 32k',
    providerGroup: 'Moonshot Kimi',
    description: 'Moonshot AI balanced conversational model for fast knowledge retrieval.',
    capabilities: ['General', 'Fast'],
    languages: ['Multilingual'],
    contextWindow: '32k tokens',
    speed: 'fast',
  },
}

// Helper to format acronyms and common model brand names nicely
const ACRONYMS: Record<string, string> = {
  gpt: 'GPT',
  llama: 'Llama',
  allam: 'ALLAM',
  qwen: 'Qwen',
  mistral: 'Mistral',
  deepseek: 'DeepSeek',
  gemini: 'Gemini',
  claude: 'Claude',
  grok: 'Grok',
  orpheus: 'Orpheus',
  v1: 'V1',
  v2: 'V2',
  v3: 'V3',
  ai: 'AI',
  r1: 'R1',
  o1: 'O1',
  o3: 'O3',
  mini: 'Mini',
  pro: 'Pro',
  flash: 'Flash',
  instant: 'Instant',
  coder: 'Coder',
  guard: 'Guard',
  compound: 'Compound',
}

function parseModelIdToDisplayName(modelId: string): string {
  // Strip author prefix if present (e.g. 'canopylabs/orpheus-v1-english' -> 'orpheus-v1-english')
  const basePart = modelId.includes('/') ? modelId.split('/')[1] : modelId

  // Remove trailing internal hashes or tiny parameter tags like -22m if redundant
  const cleaned = basePart.replace(/-22m$/i, '')

  // Split on delimiters (hyphens, underscores, dots)
  const tokens = cleaned.split(/[-_.]+/).filter(Boolean)

  const words = tokens.map((token) => {
    const lower = token.toLowerCase()
    if (ACRONYMS[lower]) {
      return ACRONYMS[lower]
    }
    // Check if it's like 7b, 70b, 8b, 32b
    if (/^\d+[bBmM]$/.test(token)) {
      return token.toUpperCase()
    }
    // Capitalize first letter
    return token.charAt(0).toUpperCase() + token.slice(1)
  })

  return words.join(' ')
}

export function parseModelDisplayName(modelId: string): string {
  const known = KNOWN_METADATA[modelId]
  if (known?.displayName) return known.displayName
  return parseModelIdToDisplayName(modelId)
}

function inferProviderGroup(modelId: string, provider: ProviderOption): string {
  if (provider.id === 'local') return 'Built-in Local'
  if (provider.id === 'ollama') return 'Ollama'
  if (provider.id === 'openai') return 'OpenAI'
  if (provider.id === 'anthropic') return 'Anthropic'
  if (provider.id === 'gemini') return 'Google Gemini'
  if (provider.id === 'deepseek') return 'DeepSeek'
  if (provider.id === 'kimi') return 'Moonshot Kimi'
  if (provider.id === 'groq') return 'Groq'
  if (provider.id === 'xai') return 'xAI'
  if (provider.id === 'openrouter') return 'OpenRouter'

  // If model ID has an author prefix (e.g. 'canopylabs/orpheus-v1-english', 'meta-llama/...')
  if (modelId.includes('/')) {
    const prefix = modelId.split('/')[0].toLowerCase()
    if (prefix.includes('canopy')) return 'Canopy Labs'
    if (prefix.includes('meta') || prefix.includes('llama')) return 'Meta'
    if (prefix.includes('deepseek')) return 'DeepSeek'
    if (prefix.includes('mistral')) return 'Mistral'
    if (prefix.includes('google')) return 'Google'
    if (prefix.includes('anthropic')) return 'Anthropic'
    if (prefix.includes('qwen')) return 'Qwen'
    if (prefix.includes('groq')) return 'Groq'
  }

  // Check model keywords
  const lower = modelId.toLowerCase()
  if (lower.startsWith('llama')) return 'Meta'
  if (lower.startsWith('deepseek')) return 'DeepSeek'
  if (lower.startsWith('qwen')) return 'Qwen'
  if (lower.startsWith('allam')) return 'Groq'
  if (lower.startsWith('grok')) return 'xAI'

  return provider.name || provider.id.toUpperCase()
}

function inferCapabilities(modelId: string, provider: ProviderOption): string[] {
  const caps: string[] = []
  const lower = modelId.toLowerCase()

  if (provider.id === 'local' || provider.id === 'ollama') {
    caps.push('Local')
  }

  // Reasoning & frontier thinking models
  if (
    lower.includes('r1') ||
    lower.includes('o1') ||
    lower.includes('o3') ||
    lower.includes('reason') ||
    lower.includes('think') ||
    lower.includes('grok-3') ||
    lower.includes('claude-3-7')
  ) {
    caps.push('Reasoning')
  }

  // Coding specialization
  if (lower.includes('code') || lower.includes('coder') || lower.includes('starcoder')) {
    caps.push('Coding')
  }

  // Speed / Fast inference
  if (
    lower.includes('fast') ||
    lower.includes('flash') ||
    lower.includes('mini') ||
    lower.includes('instant') ||
    lower.includes('turbo') ||
    provider.id === 'groq'
  ) {
    caps.push('Fast')
  }

  // Audio / Speech processing
  if (lower.includes('orpheus') || lower.includes('audio') || lower.includes('voice') || lower.includes('whisper')) {
    caps.push('Audio')
  }

  // Safety classifier
  if (lower.includes('guard') || lower.includes('safety') || lower.includes('moderation')) {
    caps.push('Safety')
  }

  // General if no specialized domain
  if (caps.length === 0 || (!caps.includes('Reasoning') && !caps.includes('Coding') && !caps.includes('Audio'))) {
    caps.push('General')
  }

  return Array.from(new Set(caps))
}

function inferLanguages(modelId: string): string[] {
  const lower = modelId.toLowerCase()
  const langs: string[] = []
  if (lower.includes('arabic') || lower.includes('saudi') || lower.includes('allam')) {
    langs.push('Arabic')
  }
  if (lower.includes('english') || lower.includes('allam')) {
    langs.push('English')
  }
  if (langs.length === 0) {
    langs.push('Multilingual')
  }
  return langs
}

export function normalizeModel(
  model: ModelOption,
  provider: ProviderOption,
  favorites: Set<string> = new Set()
): NormalizedModel {
  const known = KNOWN_METADATA[model.id] || {}

  const displayName = known.displayName || parseModelIdToDisplayName(model.name || model.id)
  const providerGroup = known.providerGroup || inferProviderGroup(model.id, provider)
  const capabilities = known.capabilities || inferCapabilities(model.id, provider)
  const languages = known.languages || inferLanguages(model.id)
  const isLocal = provider.id === 'local' || provider.id === 'ollama'
  const isConfigured = provider.configured || provider.id === 'local'

  const description =
    known.description ||
    `${displayName} provided via ${providerGroup}, suitable for ${capabilities.join(', ').toLowerCase()} tasks.`

  const speed: 'fast' | 'standard' =
    known.speed || (capabilities.includes('Fast') || provider.id === 'groq' ? 'fast' : 'standard')

  const status: NormalizedModel['status'] = isConfigured ? 'ready' : 'needs_key'

  const tags = [...capabilities, ...languages, isLocal ? 'Local' : 'Cloud']

  return {
    id: model.id,
    displayName,
    providerId: provider.id,
    providerGroup,
    description,
    capabilities,
    languages,
    contextWindow: known.contextWindow,
    type: isLocal ? 'local' : 'cloud',
    status,
    speed,
    tags,
    isFavorite: favorites.has(`${provider.id}:${model.id}`),
    isRecommended: model.id === 'allam-2-7b' || model.id === 'extractive-grounded-v1',
  }
}

export const DEFAULT_PROVIDER_PREVIEWS: Record<string, { id: string; name: string }[]> = {
  openai: [
    { id: 'gpt-4.5-preview', name: 'gpt-4.5-preview' },
    { id: 'o3-mini', name: 'o3-mini' },
    { id: 'o1', name: 'o1' },
    { id: 'gpt-4o', name: 'gpt-4o' },
    { id: 'gpt-4o-mini', name: 'gpt-4o-mini' },
    { id: 'chatgpt-4o-latest', name: 'chatgpt-4o-latest' },
  ],
  anthropic: [
    { id: 'claude-3-7-sonnet-20250219', name: 'claude-3-7-sonnet-20250219' },
    { id: 'claude-3-5-sonnet-20241022', name: 'claude-3-5-sonnet-20241022' },
    { id: 'claude-3-5-haiku-20241022', name: 'claude-3-5-haiku-20241022' },
    { id: 'claude-3-opus-20240229', name: 'claude-3-opus-20240229' },
  ],
  gemini: [
    { id: 'gemini-2.5-flash', name: 'gemini-2.5-flash' },
    { id: 'gemini-2.5-pro', name: 'gemini-2.5-pro' },
    { id: 'gemini-2.0-flash', name: 'gemini-2.0-flash' },
    { id: 'gemini-1.5-pro', name: 'gemini-1.5-pro' },
  ],
  groq: [
    { id: 'llama-3.3-70b-versatile', name: 'llama-3.3-70b-versatile' },
    { id: 'deepseek-r1-distill-llama-70b', name: 'deepseek-r1-distill-llama-70b' },
    { id: 'qwen-2.5-coder-32b', name: 'qwen-2.5-coder-32b' },
    { id: 'llama-3.1-8b-instant', name: 'llama-3.1-8b-instant' },
    { id: 'allam-2-7b', name: 'allam-2-7b' },
  ],
  xai: [
    { id: 'grok-3', name: 'grok-3' },
    { id: 'grok-3-mini', name: 'grok-3-mini' },
    { id: 'grok-2', name: 'grok-2' },
    { id: 'grok-2-vision', name: 'grok-2-vision' },
  ],
  ollama: [
    { id: 'llama3.3:latest', name: 'llama3.3:latest' },
    { id: 'deepseek-r1:latest', name: 'deepseek-r1:latest' },
    { id: 'qwen2.5-coder:latest', name: 'qwen2.5-coder:latest' },
    { id: 'mistral-small:latest', name: 'mistral-small:latest' },
  ],
  deepseek: [
    { id: 'deepseek-chat', name: 'deepseek-chat' },
    { id: 'deepseek-reasoner', name: 'deepseek-reasoner' },
  ],
  kimi: [
    { id: 'kimi-k1.5', name: 'kimi-k1.5' },
    { id: 'moonshot-v1-128k', name: 'moonshot-v1-128k' },
    { id: 'moonshot-v1-32k', name: 'moonshot-v1-32k' },
  ],
  openrouter: [
    { id: 'anthropic/claude-3.7-sonnet', name: 'anthropic/claude-3.7-sonnet' },
    { id: 'openai/o3-mini', name: 'openai/o3-mini' },
    { id: 'openai/gpt-4o', name: 'openai/gpt-4o' },
    { id: 'deepseek/deepseek-r1', name: 'deepseek/deepseek-r1' },
    { id: 'meta-llama/llama-3.3-70b-instruct', name: 'meta-llama/llama-3.3-70b-instruct' },
  ],
  custom: [
    { id: 'default', name: 'default' },
  ],
}

export function getModelRank(modelId: string): number {
  const lower = modelId.toLowerCase()
  // Tier 0: Latest reasoning & frontier flagships
  if (/o3-mini|o1-mini|o1|gpt-4o|chatgpt-4o/i.test(lower)) return 0
  if (/gemini-2\.[05]|gemini-1\.5-(pro|flash)/i.test(lower)) return 0
  if (/llama-3\.3|deepseek-r1|deepseek-chat|deepseek-reasoner|claude-3\.[57]|claude-3-[57]|kimi-k1\.5|qwen-2\.5-coder|grok-[23]/i.test(lower)) return 0
  // Tier 1: Solid current-gen models
  if (/gpt-4-turbo|gpt-4|llama-3\.1|qwen-2\.5|mistral-large|moonshot-v1|claude-3|phi4/i.test(lower)) return 1
  // Tier 9: Legacy
  if (/gpt-3\.5|legacy/i.test(lower)) return 9
  return 5
}

export function isObsoleteOrNonChat(modelId: string): boolean {
  const lower = modelId.toLowerCase()
  if (/(embedding|similarity|moderation|dall-e|whisper|tts)/i.test(lower)) return true
  if (/-(0301|0613|0314|1106|0125)$/i.test(lower)) return true
  if (/^(babbage-002|davinci-002|gpt-3\.5-turbo-instruct)$/i.test(lower)) return true
  return false
}

/**
 * Normalizes an entire catalog into a clean list of models.
 * Only includes models for already-configured providers (or built-in local engine).
 * Unconfigured providers are presented as Connect Cards so sub-models appear as soon as the key is entered.
 */
export function normalizeCatalog(
  providers: ProviderOption[],
  favorites: Set<string> = new Set()
): NormalizedModel[] {
  const list: NormalizedModel[] = []
  for (const provider of providers) {
    // Only include models for providers that have been connected (or built-in local)
    if (!provider.configured && provider.id !== 'local') continue

    for (const model of provider.models) {
      if (isObsoleteOrNonChat(model.id)) continue
      list.push(normalizeModel(model, provider, favorites))
    }
  }

  // Sort: Favorites -> Recommended -> Modern Tier 0 Flagships -> Tier 1 -> Alphabetical
  list.sort((a, b) => {
    if (a.isFavorite && !b.isFavorite) return -1
    if (!a.isFavorite && b.isFavorite) return 1
    if (a.isRecommended && !b.isRecommended) return -1
    if (!a.isRecommended && b.isRecommended) return 1
    const rankDiff = getModelRank(a.id) - getModelRank(b.id)
    if (rankDiff !== 0) return rankDiff
    return a.displayName.localeCompare(b.displayName)
  })

  return list
}

/**
 * Filter and search models based on user query and selected category chip.
 */
export function filterModels(
  models: NormalizedModel[],
  query: string,
  category: string
): NormalizedModel[] {
  const q = query.trim().toLowerCase()

  return models.filter((m) => {
    // 1. Category Filter
    if (category !== 'all') {
      if (category === 'favorites' && !m.isFavorite) return false
      if (category === 'recommended' && !m.isRecommended) return false
      if (category === 'local' && m.type !== 'local' && m.providerId !== 'local' && m.providerId !== 'ollama') return false
      if (category === 'cloud' && m.type !== 'cloud') return false
      if (category === 'fast' && !m.capabilities.includes('Fast') && m.speed !== 'fast') return false
      if (category === 'reasoning' && !m.capabilities.includes('Reasoning') && !/o1|o3|r1|reason|think|grok-3/i.test(m.id)) return false
      if (category === 'coding' && !m.capabilities.includes('Coding') && !/code|coder/i.test(m.id)) return false
      if (category === 'audio' && !m.capabilities.includes('Audio')) return false
      if (category === 'multilingual' && !m.languages.includes('Multilingual') && m.languages.length <= 1) return false
    }

    // 2. Query Search across human name, ID, provider, capabilities, languages, description
    if (!q) return true

    if (m.displayName.toLowerCase().includes(q)) return true
    if (m.id.toLowerCase().includes(q)) return true
    if (m.providerGroup.toLowerCase().includes(q)) return true
    if (m.providerId.toLowerCase().includes(q)) return true
    if (m.capabilities.some((c) => c.toLowerCase().includes(q))) return true
    if (m.languages.some((l) => l.toLowerCase().includes(q))) return true
    if (m.tags.some((t) => t.toLowerCase().includes(q))) return true
    if (m.description.toLowerCase().includes(q)) return true

    return false
  })
}

export const PROVIDER_ORDER_MAP: Record<string, number> = {
  openai: 1,
  anthropic: 2,
  gemini: 3,
  groq: 4,
  xai: 5,
  ollama: 6,
  deepseek: 7,
  kimi: 8,
  openrouter: 9,
  custom: 10,
  local: 11,
}

/**
 * Group models by their AI Provider so each connected provider forms a single dropdown accordion.
 * Sorted in user-preferred priority order: OpenAI -> Anthropic -> Gemini -> Groq -> xAI -> Meta/Ollama -> DeepSeek -> Kimi -> OpenRouter -> Custom -> Local.
 */
export function groupModelsByProvider(models: NormalizedModel[]): {
  groupName: string
  providerId: string
  models: NormalizedModel[]
}[] {
  const map = new Map<string, { groupName: string; providerId: string; models: NormalizedModel[] }>()

  const PROVIDER_TITLES: Record<string, string> = {
    openai: 'OpenAI',
    anthropic: 'Anthropic Claude',
    gemini: 'Google Gemini',
    groq: 'Groq LPUs',
    xai: 'xAI Grok',
    ollama: 'Ollama (Meta Llama & Local)',
    deepseek: 'DeepSeek',
    kimi: 'Moonshot Kimi',
    openrouter: 'OpenRouter',
    custom: 'Custom Compatible API',
    local: 'Built-in Local',
  }

  for (const model of models) {
    const provId = model.providerId
    const title = PROVIDER_TITLES[provId] || model.providerGroup || provId.toUpperCase()

    if (!map.has(provId)) {
      map.set(provId, { groupName: title, providerId: provId, models: [] })
    }
    map.get(provId)!.models.push(model)
  }

  return Array.from(map.values()).sort(
    (a, b) => (PROVIDER_ORDER_MAP[a.providerId] ?? 99) - (PROVIDER_ORDER_MAP[b.providerId] ?? 99)
  )
}

/**
 * Available filter categories dynamically filtered to only those with matching models.
 */
export function getAvailableCategories(models: NormalizedModel[]): { id: string; label: string }[] {
  const candidates = [
    { id: 'all', label: 'All' },
    { id: 'reasoning', label: 'Reasoning' },
    { id: 'fast', label: 'Fast' },
    { id: 'coding', label: 'Coding' },
    { id: 'local', label: 'Local' },
    { id: 'recommended', label: 'Recommended' },
    { id: 'favorites', label: 'Favorites' },
    { id: 'audio', label: 'Audio' },
    { id: 'multilingual', label: 'Multilingual' },
    { id: 'cloud', label: 'Cloud' },
  ]

  return candidates.filter((c) => {
    if (c.id === 'all') return true
    // Only return category if at least 1 model in the catalog matches it
    return models.some((m) => {
      if (c.id === 'favorites') return Boolean(m.isFavorite)
      if (c.id === 'recommended') return Boolean(m.isRecommended)
      if (c.id === 'local') return m.type === 'local' || m.providerId === 'local' || m.providerId === 'ollama'
      if (c.id === 'cloud') return m.type === 'cloud'
      if (c.id === 'fast') return m.capabilities.includes('Fast') || m.speed === 'fast'
      if (c.id === 'reasoning') return m.capabilities.includes('Reasoning') || /o1|o3|r1|reason|think|grok-3/i.test(m.id)
      if (c.id === 'coding') return m.capabilities.includes('Coding') || /code|coder/i.test(m.id)
      if (c.id === 'audio') return m.capabilities.includes('Audio')
      if (c.id === 'multilingual') return m.languages.includes('Multilingual') || m.languages.length > 1
      return false
    })
  })
}
