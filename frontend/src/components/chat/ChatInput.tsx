import {
  useRef,
  useEffect,
  useState,
  useMemo,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import {
  ArrowUp,
  BrainCircuit,
  Filter,
  LoaderCircle,
  Mic,
  MicOff,
  Plus,
  Square,
  Wand2,
} from 'lucide-react'
import { PROMPT_COMMANDS, type PromptCommand } from '../../lib/promptCommands'

interface SpeechRecognitionItem {
  transcript: string
}

interface SpeechRecognitionResultItem {
  0: SpeechRecognitionItem
}

interface SpeechRecognitionEventLike {
  resultIndex: number
  results: {
    length: number
    [index: number]: SpeechRecognitionResultItem
  }
}

interface SpeechRecognitionLike {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

export interface ChatInputProps {
  value: string
  onChange: (value: string) => void
  onSend: () => void
  onStop?: () => void
  isSending: boolean
  isBusy: boolean
  canSend: boolean
  scopeLabel: string
  onOpenScopeModal?: () => void
  placeholder?: string
  maxLength?: number
  activeModelName?: string
}

export default function ChatInput({
  value,
  onChange,
  onSend,
  onStop,
  isSending,
  isBusy,
  canSend,
  scopeLabel,
  onOpenScopeModal,
  placeholder = 'Ask anything about your documents...',
  maxLength = 12000,
  activeModelName,
}: ChatInputProps) {
  const formRef = useRef<HTMLFormElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const valueRef = useRef(value)
  const onChangeRef = useRef(onChange)
  valueRef.current = value
  onChangeRef.current = onChange

  const [showCommandsMenu, setShowCommandsMenu] = useState(false)
  const [slashQuery, setSlashQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [isListening, setIsListening] = useState(false)
  const [speechSupported, setSpeechSupported] = useState(false)
  const [dictationEnabled, setDictationEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('rag_pref_enable_dictation')
      return saved === null ? true : saved === 'true'
    } catch {
      return true
    }
  })
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)

  // Listen for settings preference changes
  useEffect(() => {
    const syncPrefs = () => {
      try {
        const saved = localStorage.getItem('rag_pref_enable_dictation')
        setDictationEnabled(saved === null ? true : saved === 'true')
      } catch {
        // ignore
      }
    }
    window.addEventListener('rag:preferences-changed', syncPrefs)
    window.addEventListener('storage', syncPrefs)
    return () => {
      window.removeEventListener('rag:preferences-changed', syncPrefs)
      window.removeEventListener('storage', syncPrefs)
    }
  }, [])

  // Close slash commands menu on click outside
  useEffect(() => {
    if (!showCommandsMenu) return
    const handleClickOutside = (e: MouseEvent) => {
      if (formRef.current && !formRef.current.contains(e.target as Node)) {
        setShowCommandsMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showCommandsMenu])

  // Auto-grow textarea height
  useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    textarea.style.height = 'auto'
    const newHeight = Math.min(Math.max(textarea.scrollHeight, 52), 220)
    textarea.style.height = `${newHeight}px`
  }, [value])

  // Detect slash command typing
  useEffect(() => {
    if (value.startsWith('/')) {
      const query = value.slice(1).split(/\s+/)[0]
      setSlashQuery(query)
      setShowCommandsMenu(true)
      setSelectedIndex(0)
    } else {
      setShowCommandsMenu(false)
    }
  }, [value])

  // Speech Recognition / Voice Dictation setup (initialized once on mount)
  useEffect(() => {
    const speechWindow = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike
      webkitSpeechRecognition?: new () => SpeechRecognitionLike
    }
    const SpeechRecognitionClass =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition
    if (SpeechRecognitionClass) {
      setSpeechSupported(true)
      const recognition = new SpeechRecognitionClass()
      recognition.continuous = true
      recognition.interimResults = true
      recognition.lang = 'en-US'

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let transcript = ''
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript
        }
        if (transcript) {
          const current = valueRef.current
          onChangeRef.current(current ? `${current} ${transcript}` : transcript)
        }
      }

      recognition.onerror = () => {
        setIsListening(false)
      }

      recognition.onend = () => {
        setIsListening(false)
      }

      recognitionRef.current = recognition
      return () => {
        try {
          recognition.stop()
        } catch {
          // ignore
        }
        recognitionRef.current = null
      }
    }
  }, [])

  const toggleDictation = () => {
    if (!recognitionRef.current) return
    if (isListening) {
      recognitionRef.current.stop()
      setIsListening(false)
    } else {
      try {
        recognitionRef.current.start()
        setIsListening(true)
      } catch {
        setIsListening(false)
      }
    }
  }

  const matchingCommands = useMemo(() => {
    if (!slashQuery) return PROMPT_COMMANDS.slice(0, 8)
    const q = slashQuery.toLowerCase()
    return PROMPT_COMMANDS.filter(
      (c) =>
        c.command.toLowerCase().includes(q) ||
        c.label.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
    ).slice(0, 8)
  }, [slashQuery])

  const selectCommand = (cmd: PromptCommand) => {
    onChange(cmd.template)
    setShowCommandsMenu(false)
    requestAnimationFrame(() => textareaRef.current?.focus())
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (showCommandsMenu && matchingCommands.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIndex((prev) => (prev + 1) % matchingCommands.length)
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedIndex((prev) => (prev - 1 + matchingCommands.length) % matchingCommands.length)
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        selectCommand(matchingCommands[selectedIndex])
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        setShowCommandsMenu(false)
        return
      }
    }

    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      if (canSend && value.trim()) {
        onSend()
      }
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (canSend && value.trim()) {
      onSend()
    }
  }

  const isReasoningActive =
    activeModelName && /o1|o3|r1|reason|think|grok-3/i.test(activeModelName)

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="relative w-full mx-auto">
      {/* Floating Slash Commands Menu */}
      {showCommandsMenu && matchingCommands.length > 0 && (
        <div className="absolute bottom-full left-0 right-0 z-40 mb-2 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xl dark:border-[#30363d] dark:bg-[#1e1e1e] dark:text-slate-100 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-100 dark:border-[#2a2a2a]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider dark:text-slate-400 min-w-0">
              <Wand2 size={12} className="text-teal-500 shrink-0" />
              <span className="truncate">AI Prompt Commands</span>
            </div>
            <span className="hidden sm:inline text-[10px] text-slate-400 shrink-0">
              Use ↑ ↓ to navigate · Enter to select
            </span>
          </div>

          <div className="max-h-60 overflow-y-auto space-y-0.5 p-1">
            {matchingCommands.map((cmd, idx) => {
              const isSelected = idx === selectedIndex
              return (
                <button
                  key={cmd.command}
                  type="button"
                  onClick={() => selectCommand(cmd)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                    isSelected
                      ? 'bg-teal-50 text-teal-900 dark:bg-teal-950/40 dark:text-teal-200 font-medium'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#282828]'
                  }`}
                >
                  <div className="min-w-0 pr-3">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className="font-mono font-bold text-teal-600 dark:text-teal-400">
                        {cmd.command}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {cmd.label}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-500 dark:bg-[#303030] dark:text-slate-400">
                        {cmd.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {cmd.description}
                    </p>
                  </div>

                  <span className="text-[10px] text-slate-400 shrink-0 font-mono">
                    ↵
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* ChatGPT-style Floating Capsule Composer */}
      <div className="relative rounded-3xl border border-slate-200/90 bg-white p-3 shadow-md transition-all focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-500/15 dark:border-[#30363d] dark:bg-[#212121] dark:focus-within:border-teal-500">
        {/* Top Pills Row (Scope + Deep Think Badge) */}
        <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5 px-1">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
            {onOpenScopeModal && (
              <button
                type="button"
                onClick={onOpenScopeModal}
                className="inline-flex max-w-[190px] sm:max-w-xs items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-[#363636] dark:bg-[#2a2a2a] dark:text-slate-300 dark:hover:bg-[#333]"
                title="Filter document scope"
              >
                <Filter size={11} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="truncate">Scope: {scopeLabel}</span>
              </button>
            )}

            {isReasoningActive && (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
                <BrainCircuit size={11} />
                <span>Think Mode</span>
              </span>
            )}
          </div>

          <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
            {value.length > 0 && `${value.length}/${maxLength}`}
          </span>
        </div>

        {/* Text Area */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={maxLength}
          disabled={isSending || isBusy}
          rows={1}
          placeholder={placeholder}
          className="block w-full resize-none bg-transparent px-2 py-1.5 text-base sm:text-sm leading-relaxed text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-neutral-500"
        />

        {/* Bottom Tools & Action Bar (Matching Photo 2 ChatGPT Layout) */}
        <div className="mt-2 flex items-center justify-between pt-1 border-t border-slate-100 dark:border-[#2b2b2b]">
          {/* Left Quick Helpers: (+) Document attach and (/) Prompt commands */}
          <div className="flex items-center gap-1.5">
            {onOpenScopeModal && (
              <button
                type="button"
                onClick={onOpenScopeModal}
                className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#2e2e2e] dark:hover:text-slate-200 transition"
                title="Attach or filter documents"
                aria-label="Filter documents"
              >
                <Plus size={16} />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (value.startsWith('/')) {
                  setShowCommandsMenu(!showCommandsMenu)
                } else {
                  onChange('/' + value)
                  setShowCommandsMenu(true)
                  requestAnimationFrame(() => textareaRef.current?.focus())
                }
              }}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-[#2e2e2e] dark:hover:text-slate-200 transition"
              title="Browse prompt commands (e.g. /summarize, /deepdive, /table, /code)"
            >
              <Wand2 size={13} className="text-teal-500" />
              <span>Prompts</span>
            </button>
          </div>

          {/* Right Controls: Dictation Mic + Circular Send Button */}
          <div className="flex items-center gap-2">
            {/* Voice Dictation Button */}
            {dictationEnabled && speechSupported && (
              <button
                type="button"
                onClick={toggleDictation}
                className={`grid h-8 w-8 place-items-center rounded-full transition ${
                  isListening
                    ? 'bg-rose-500 text-white animate-pulse'
                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#2e2e2e] dark:hover:text-slate-200'
                }`}
                title={isListening ? 'Listening... click to stop' : 'Dictate with voice'}
                aria-label={isListening ? 'Stop dictation' : 'Start voice dictation'}
              >
                {isListening ? <MicOff size={15} /> : <Mic size={15} />}
              </button>
            )}

            {/* Stop Generating or Circular Send Button */}
            {isSending && onStop ? (
              <button
                type="button"
                onClick={onStop}
                className="grid h-8 w-8 place-items-center rounded-full bg-rose-600 text-white shadow-md transition-all duration-150 hover:bg-rose-500 active:scale-95"
                title="Stop generating"
                aria-label="Stop generating"
              >
                <Square size={12} className="fill-current" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!value.trim() || !canSend || isSending || isBusy}
                className={`grid h-8 w-8 place-items-center rounded-full transition-all duration-150 ${
                  isSending || isBusy
                    ? 'bg-slate-200 text-slate-400 dark:bg-[#333] dark:text-slate-500 cursor-not-allowed'
                    : value.trim() && canSend
                    ? 'bg-emerald-600 text-white shadow-md hover:bg-emerald-500 hover:scale-105 active:scale-95 dark:bg-white dark:text-black dark:hover:bg-slate-100'
                    : 'bg-slate-100 text-slate-300 dark:bg-[#2a2a2a] dark:text-neutral-600 cursor-not-allowed'
                }`}
                aria-label="Send query"
              >
                {isSending ? (
                  <LoaderCircle size={15} className="animate-spin text-teal-500" />
                ) : (
                  <ArrowUp size={16} className="stroke-[2.5]" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      <p className="mt-2 text-center text-[11px] text-slate-400 dark:text-neutral-500">
        Grounded in workspace documents. Type <kbd className="rounded bg-slate-200 px-1 py-0.5 font-mono text-[9px] dark:bg-[#2a2a2a] dark:text-slate-400">/</kbd> to access AI prompt commands.
      </p>
    </form>
  )
}
