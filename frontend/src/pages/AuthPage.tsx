import { useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import {
  AlertCircle,
  ArrowRight,
  BookOpenText,
  Cpu,
  Eye,
  EyeOff,
  FileText,
  LoaderCircle,
  LockKeyhole,
  Mail,
  Moon,
  Quote,
  Users,
  Sparkles,
  Sun,
  User as UserIcon,
} from 'lucide-react'
import { api } from '../lib/api'
import { useTheme } from '../context/ThemeContext'
import type { User } from '../types'
import './AuthPage.css'

interface Props { onAuthenticated: (user: User, token: string) => Promise<void> }
type AuthMode = 'login' | 'register'
type FieldName = 'name' | 'email' | 'password'
type FieldErrors = Partial<Record<FieldName, string>>

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function AuthPage({ onAuthenticated }: Props) {
  const { theme, toggleTheme } = useTheme()
  const [mode, setMode] = useState<AuthMode>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [capsLockOn, setCapsLockOn] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  const getFieldError = (field: FieldName, value: string): string => {
    const trimmedValue = value.trim()
    if (field === 'name' && mode === 'register') {
      if (!trimmedValue) return 'Enter your full name.'
      if (trimmedValue.length < 2) return 'Name must contain at least 2 characters.'
    }
    if (field === 'email') {
      if (!trimmedValue) return 'Enter your email address.'
      if (!emailPattern.test(trimmedValue)) return 'Enter a valid email address, such as name@company.com.'
    }
    if (field === 'password') {
      if (!value) return 'Enter your password.'
      if (mode === 'register' && value.length < 8) return 'Password must contain at least 8 characters.'
    }
    return ''
  }

  const updateFieldError = (field: FieldName, value: string) => {
    setFieldErrors((current) => ({ ...current, [field]: getFieldError(field, value) }))
  }

  const markTouched = (field: FieldName, value: string) => {
    if (!value && !touched[field]) return
    setTouched((current) => ({ ...current, [field]: true }))
    updateFieldError(field, value)
  }

  const validateForm = (): FieldErrors => {
    const errors: FieldErrors = {
      email: getFieldError('email', email),
      password: getFieldError('password', password),
    }
    if (mode === 'register') errors.name = getFieldError('name', name)
    return Object.fromEntries(Object.entries(errors).filter(([, value]) => Boolean(value))) as FieldErrors
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return

    const errors = validateForm()
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      setTouched({ name: true, email: true, password: true })
      if (errors.name) nameRef.current?.focus()
      else if (errors.email) emailRef.current?.focus()
      else passwordRef.current?.focus()
      return
    }

    setBusy(true)
    setError('')
    let accountCreated = false
    try {
      const normalizedEmail = email.trim().toLowerCase()
      const result = mode === 'login'
        ? await api.login(normalizedEmail, password)
        : await api.register(name.trim(), normalizedEmail, password)
      accountCreated = mode === 'register'
      await onAuthenticated(result.user, result.access_token)
    } catch (reason) {
      if (accountCreated) {
        setMode('login')
        setPassword('')
        setShowPassword(false)
        setCapsLockOn(false)
        setFieldErrors({})
        setTouched({})
        setError('Your account was created, but we could not open your workspace. Please sign in to try again.')
        requestAnimationFrame(() => passwordRef.current?.focus())
      } else {
        setError(reason instanceof Error ? reason.message : 'We could not complete that request. Please try again.')
      }
    } finally {
      setBusy(false)
    }
  }

  const handlePasswordKey = (event: KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(event.getModifierState('CapsLock'))
  }

  const switchMode = () => {
    const nextMode: AuthMode = mode === 'login' ? 'register' : 'login'
    setMode(nextMode)
    setPassword('')
    setShowPassword(false)
    setCapsLockOn(false)
    setFieldErrors({})
    setTouched({})
    setError('')
    requestAnimationFrame(() => (nextMode === 'register' ? nameRef.current : emailRef.current)?.focus())
  }

  const passwordDescription = [
    fieldErrors.password && 'password-error',
    mode === 'register' && 'password-help',
    capsLockOn && 'caps-lock-message',
  ].filter(Boolean).join(' ') || undefined

  return (
    <div className="auth-page">
      <a className="auth-skip-link" href="#auth-form">{mode === 'login' ? 'Skip to sign in' : 'Skip to create account'}</a>
      <header className="auth-header">
        <div className="auth-brand">
          <span className="auth-brand-mark"><BookOpenText aria-hidden="true" size={23} strokeWidth={1.8} /></span>
          <span>Knowledge Hub</span>
        </div>
        <div className="auth-header-actions">
          <span className="auth-header-note">Your AI document workspace</span>
          <button
            type="button"
            className="auth-theme-toggle"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>

      <main className="auth-main">
        <section className="auth-intro" aria-labelledby="auth-headline">
          <p className="auth-eyebrow"><span aria-hidden="true" />KNOWLEDGE, WITH CONTEXT</p>
          <h1 id="auth-headline">Your documents.<br /><span>Clear answers.</span></h1>
          <p className="auth-description">Ask questions across your files. Get answers with sources you can check.</p>

          <figure className="auth-example">
            <figcaption className="auth-example-heading">
              <span><Sparkles aria-hidden="true" size={15} />Answers grounded in your files</span>
              <span className="auth-example-label">Example</span>
            </figcaption>
            <div className="auth-example-body">
              <p className="auth-example-question">What’s our remote work policy?</p>
              <div className="auth-example-answer">
                <span className="auth-answer-icon"><BookOpenText aria-hidden="true" size={17} /></span>
                <div>
                  <p>Team members can work remotely up to <strong>three days a week.</strong></p>
                  <span className="auth-source"><FileText aria-hidden="true" size={13} /><span>Team handbook.pdf<span className="auth-source-page"> · p. 12</span></span></span>
                </div>
              </div>
            </div>
          </figure>

          <ul className="auth-benefits" aria-label="Workspace features">
            <li><Quote aria-hidden="true" size={16} />Source citations</li>
            <li><Users aria-hidden="true" size={16} />Team workspaces</li>
            <li><Cpu aria-hidden="true" size={16} />Local & cloud models</li>
          </ul>
        </section>

        <section className="auth-card" aria-labelledby="auth-title">
          <div className="auth-card-heading">
            <h2 id="auth-title">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
            <p>{mode === 'login' ? 'Sign in to your knowledge workspace.' : 'One place for your files, questions, and answers.'}</p>
          </div>

          <form id="auth-form" onSubmit={submit} className="auth-form" aria-label={mode === 'login' ? 'Sign in' : 'Create account'} aria-busy={busy} tabIndex={-1} noValidate>
            {mode === 'register' && (
              <div>
                <label className="auth-field-label" htmlFor="auth-name">Full name</label>
                <div className="auth-input-wrap">
                  <UserIcon aria-hidden="true" className="auth-input-icon" size={17} />
                  <input
                    ref={nameRef}
                    id="auth-name"
                    name="name"
                    className="auth-input auth-has-icon"
                    value={name}
                    onChange={(event) => { setName(event.target.value); setError(''); if (touched.name) updateFieldError('name', event.target.value) }}
                    onBlur={() => markTouched('name', name)}
                    autoComplete="name"
                    maxLength={120}
                    required
                    disabled={busy}
                    aria-invalid={Boolean(fieldErrors.name)}
                    aria-describedby={fieldErrors.name ? 'name-error' : undefined}
                    placeholder="Your full name"
                  />
                  {fieldErrors.name && <AlertCircle aria-hidden="true" className="auth-field-error-icon" size={17} />}
                </div>
                {fieldErrors.name && <p id="name-error" className="auth-field-error" aria-live="polite">{fieldErrors.name}</p>}
              </div>
            )}

            <div>
              <label className="auth-field-label" htmlFor="auth-email">Email address</label>
              <div className="auth-input-wrap">
                <Mail aria-hidden="true" className="auth-input-icon" size={17} />
                <input
                  ref={emailRef}
                  id="auth-email"
                  name="email"
                  className="auth-input auth-has-icon"
                  value={email}
                  onChange={(event) => { setEmail(event.target.value); setError(''); if (touched.email) updateFieldError('email', event.target.value) }}
                  onBlur={() => markTouched('email', email)}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={254}
                  required
                  disabled={busy}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? 'email-error' : undefined}
                  placeholder="you@company.com"
                />
                {fieldErrors.email && <AlertCircle aria-hidden="true" className="auth-field-error-icon" size={17} />}
              </div>
              {fieldErrors.email && <p id="email-error" className="auth-field-error" aria-live="polite">{fieldErrors.email}</p>}
            </div>

            <div>
              <label className="auth-field-label" htmlFor="auth-password">Password</label>
              <div className="auth-input-wrap">
                <LockKeyhole aria-hidden="true" className="auth-input-icon" size={17} />
                <input
                  ref={passwordRef}
                  id="auth-password"
                  name="password"
                  className="auth-input auth-has-icon auth-password-input"
                  value={password}
                  onChange={(event) => { setPassword(event.target.value); setError(''); if (touched.password) updateFieldError('password', event.target.value) }}
                  onBlur={() => { markTouched('password', password); setCapsLockOn(false) }}
                  onKeyDown={handlePasswordKey}
                  onKeyUp={handlePasswordKey}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={mode === 'register' ? 128 : undefined}
                  required
                  minLength={mode === 'register' ? 8 : undefined}
                  disabled={busy}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={passwordDescription}
                  placeholder={mode === 'login' ? 'Enter your password' : 'At least 8 characters'}
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  aria-controls="auth-password"
                  disabled={busy}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
                </button>
              </div>
              {fieldErrors.password && <p id="password-error" className="auth-field-error" aria-live="polite">{fieldErrors.password}</p>}
              {capsLockOn && <p id="caps-lock-message" className="auth-caps-lock" role="status">Caps Lock is on.</p>}
              {mode === 'register' && <p id="password-help" className="auth-field-help">Use at least 8 characters.</p>}
            </div>

            {error && (
              <div role="alert" className="auth-error">
                <AlertCircle aria-hidden="true" size={17} />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" className="auth-submit" disabled={busy}>
              {busy ? <><LoaderCircle className="auth-spinner" aria-hidden="true" size={18} />{mode === 'login' ? 'Signing in…' : 'Creating account…'}</> : <>{mode === 'login' ? 'Sign in' : 'Create account'}<ArrowRight aria-hidden="true" size={17} /></>}
            </button>
            <span className="sr-only" role="status">{busy ? (mode === 'login' ? 'Signing in. Please wait.' : 'Creating your account. Please wait.') : ''}</span>
          </form>

          <p className="auth-switch">
            {mode === 'login' ? 'New to Knowledge Hub?' : 'Already have an account?'}{' '}
            <button type="button" disabled={busy} onClick={switchMode}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button>
          </p>
          <div className="auth-card-footer"><BookOpenText aria-hidden="true" size={15} />{mode === 'login' ? 'Your files and conversations, together.' : 'Includes a personal workspace to get started.'}</div>
        </section>
      </main>

      <footer className="auth-footer">
        <span>Your knowledge. All in one place.</span>
        <span className="auth-file-formats"><FileText aria-hidden="true" size={14} />PDF, DOCX, TXT, Markdown & CSV</span>
      </footer>
    </div>
  )
}
