import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  Building2,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  FileText,
  LoaderCircle,
  LockKeyhole,
  Mail,
  Moon,
  Quote,
  Sparkles,
  Sun,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react'
import { api } from '../lib/api'
import { useTheme } from '../context/ThemeContext'
import type { SSOLookupResult, User } from '../types'
import './AuthPage.css'

interface Props {
  onAuthenticated: (user: User, token: string) => Promise<void>
  sessionNotice?: string
}

type AuthMode = 'login' | 'register'
type FieldName = 'name' | 'email' | 'password'
type FieldErrors = Partial<Record<FieldName, string>>

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function GoogleIcon() {
  return (
    <svg className="auth-social-icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.24v3.15C3.26 21.36 7.33 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.24C.45 8.15 0 9.92 0 12s.45 3.85 1.24 5.42l4.04-3.15z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.24 6.58l4.04 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
      />
    </svg>
  )
}

export default function AuthPage({ onAuthenticated, sessionNotice }: Props) {
  const { theme, toggleTheme } = useTheme()
  const [mode, setMode] = useState<AuthMode>('login')
  const [view, setView] = useState<'main' | 'sso'>('main')

  // Standard email/password form state
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [capsLockOn, setCapsLockOn] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // SSO state
  const [ssoEmail, setSsoEmail] = useState('')
  const [ssoName, setSsoName] = useState('')
  const [ssoLookupResult, setSsoLookupResult] = useState<SSOLookupResult | null>(null)
  const [ssoChecking, setSsoChecking] = useState(false)
  const [ssoError, setSsoError] = useState('')

  // Google quick sign-in modal state
  const [showGoogleModal, setShowGoogleModal] = useState(false)
  const [googleEmail, setGoogleEmail] = useState('')
  const [googleName, setGoogleName] = useState('')
  const [googleBusy, setGoogleBusy] = useState(false)
  const [googleError, setGoogleError] = useState('')

  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const ssoEmailRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!showGoogleModal) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && !googleBusy) setShowGoogleModal(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [showGoogleModal, googleBusy])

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

  // Handle Google Sign-in flow
  const handleGoogleClick = () => {
    setError('')
    setGoogleError('')
    // If user already entered an email on the form, prefill Google modal with it
    if (email && email.includes('@')) {
      setGoogleEmail(email)
      setGoogleName(name || email.split('@')[0].replace('.', ' ').replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase()))
    } else {
      setGoogleEmail('alex.developer@gmail.com')
      setGoogleName('Alex Developer')
    }
    setShowGoogleModal(true)
  }

  const submitGoogleAuth = async (event?: FormEvent) => {
    if (event) event.preventDefault()
    if (googleBusy) return
    const normalizedEmail = googleEmail.trim().toLowerCase()
    if (!normalizedEmail || !emailPattern.test(normalizedEmail)) {
      setGoogleError('Please enter a valid Google account email.')
      return
    }

    setGoogleBusy(true)
    setGoogleError('')
    try {
      const result = await api.googleAuth({
        email: normalizedEmail,
        name: googleName.trim() || undefined,
      })
      setShowGoogleModal(false)
      await onAuthenticated(result.user, result.access_token)
    } catch (reason) {
      setGoogleError(reason instanceof Error ? reason.message : 'Google authentication failed. Please try again.')
    } finally {
      setGoogleBusy(false)
    }
  }

  // Handle Organisation SSO lookup & submission
  const handleSsoLookup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (ssoChecking) return
    const trimmed = ssoEmail.trim().toLowerCase()
    if (!trimmed) {
      setSsoError('Enter your work email or company domain (e.g. user@apple.com or google.com)')
      return
    }

    setSsoChecking(true)
    setSsoError('')
    try {
      const result = await api.ssoLookup(trimmed)
      setSsoLookupResult(result)
      if (!result.exists) {
        setSsoError(`No organization workspace found matching domain "@${result.domain}". Check with your administrator or use personal sign-in.`)
      }
    } catch (reason) {
      setSsoError(reason instanceof Error ? reason.message : 'Unable to verify organization domain.')
    } finally {
      setSsoChecking(false)
    }
  }

  const submitSsoLogin = async () => {
    if (busy || !ssoEmail) return
    const trimmed = ssoEmail.trim().toLowerCase()
    if (!trimmed.includes('@')) {
      setSsoError('Please provide your full company work email to sign in.')
      return
    }

    setBusy(true)
    setSsoError('')
    try {
      const result = await api.ssoLogin(trimmed, ssoName.trim() || undefined)
      await onAuthenticated(result.user, result.access_token)
    } catch (reason) {
      setSsoError(reason instanceof Error ? reason.message : 'SSO authentication failed.')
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
          <span className="auth-header-note">Enterprise AI document workspace</span>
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
          <span className="auth-eyebrow"><span className="auth-eyebrow-dot" aria-hidden="true" />Enterprise Knowledge Hub</span>
          <h1 id="auth-headline">Your documents.<br /><span>Instant answers.</span></h1>
          <p className="auth-description">
            Ask questions across company files with verifiable source citations, isolated team workspaces, and flexible AI models.
          </p>

          <figure className="auth-example">
            <figcaption className="auth-example-heading">
              <span><Sparkles aria-hidden="true" size={15} />Answers grounded in your files</span>
              <span className="auth-example-label">Example</span>
            </figcaption>
            <div className="auth-example-body">
              <p className="auth-example-question">What’s our remote work & travel policy?</p>
              <div className="auth-example-answer">
                <span className="auth-answer-icon"><BookOpenText aria-hidden="true" size={17} /></span>
                <div>
                  <p>Team members can work remotely up to <strong>three days a week.</strong> Travel expenses are reimbursed through the finance portal.</p>
                  <span className="auth-source"><FileText aria-hidden="true" size={13} /><span>Company handbook.pdf<span className="auth-source-page"> · p. 12</span></span></span>
                </div>
              </div>
            </div>
          </figure>

          <ul className="auth-benefits" aria-label="Workspace features">
            <li><Quote aria-hidden="true" size={16} />Source citations</li>
            <li><Users aria-hidden="true" size={16} />Organization workspaces</li>
            <li><Cpu aria-hidden="true" size={16} />Google & SSO authentication</li>
          </ul>
        </section>

        <section className="auth-card" aria-labelledby="auth-title">
          {view === 'sso' ? (
            /* Organisation SSO View */
            <div className="auth-sso-container">
              <button
                type="button"
                className="auth-back-link"
                onClick={() => { setView('main'); setSsoError(''); setSsoLookupResult(null) }}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                Back to all sign-in options
              </button>

              <div className="auth-card-heading">
                <div className="auth-sso-badge">
                  <Building2 size={16} />
                  <span>Enterprise SSO</span>
                </div>
                <h2 id="auth-title">Organisation Sign-In</h2>
                <p>Enter your company work email or organization domain to access your workspace.</p>
              </div>

              {!ssoLookupResult?.exists ? (
                <form onSubmit={handleSsoLookup} className="auth-form" noValidate>
                  <div>
                    <label className="auth-field-label" htmlFor="sso-email">Company email or domain</label>
                    <div className="auth-input-wrap">
                      <Mail aria-hidden="true" className="auth-input-icon" size={17} />
                      <input
                        ref={ssoEmailRef}
                        id="sso-email"
                        type="text"
                        className="auth-input auth-has-icon"
                        value={ssoEmail}
                        onChange={(e) => { setSsoEmail(e.target.value); setSsoError('') }}
                        placeholder="you@company.com or company.com"
                        disabled={ssoChecking}
                        required
                        autoFocus
                      />
                    </div>
                  </div>

                  {ssoError && (
                    <div role="alert" className="auth-error">
                      <AlertCircle aria-hidden="true" size={17} />
                      <span>{ssoError}</span>
                    </div>
                  )}

                  <button type="submit" className="auth-submit" disabled={ssoChecking}>
                    {ssoChecking ? (
                      <><LoaderCircle className="auth-spinner" aria-hidden="true" size={18} />Verifying organisation…</>
                    ) : (
                      <>Continue with SSO <ArrowRight aria-hidden="true" size={17} /></>
                    )}
                  </button>
                </form>
              ) : (
                /* Verified Organisation Card */
                <div className="auth-sso-verified">
                  <div className="auth-sso-org-card">
                    <div className="auth-sso-org-icon">
                      <Building2 size={24} />
                    </div>
                    <div className="auth-sso-org-info">
                      <span className="auth-sso-org-name">{ssoLookupResult.organization_name}</span>
                      <span className="auth-sso-org-domain">
                        <CheckCircle2 size={13} className="text-success" /> @{ssoLookupResult.domain} verified workspace
                      </span>
                    </div>
                  </div>

                  {!ssoEmail.includes('@') && (
                    <div>
                      <label className="auth-field-label" htmlFor="sso-work-email">Your Work Email</label>
                      <div className="auth-input-wrap">
                        <Mail aria-hidden="true" className="auth-input-icon" size={17} />
                        <input
                          id="sso-work-email"
                          type="email"
                          className="auth-input auth-has-icon"
                          value={ssoEmail}
                          onChange={(e) => setSsoEmail(e.target.value)}
                          placeholder={`name@${ssoLookupResult.domain}`}
                          required
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="auth-field-label" htmlFor="sso-full-name">Full name (optional)</label>
                    <div className="auth-input-wrap">
                      <UserIcon aria-hidden="true" className="auth-input-icon" size={17} />
                      <input
                        id="sso-full-name"
                        type="text"
                        className="auth-input auth-has-icon"
                        value={ssoName}
                        onChange={(e) => setSsoName(e.target.value)}
                        placeholder="Your full name"
                      />
                    </div>
                  </div>

                  {ssoError && (
                    <div role="alert" className="auth-error">
                      <AlertCircle aria-hidden="true" size={17} />
                      <span>{ssoError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    className="auth-submit"
                    disabled={busy}
                    onClick={submitSsoLogin}
                  >
                    {busy ? (
                      <><LoaderCircle className="auth-spinner" aria-hidden="true" size={18} />Connecting to {ssoLookupResult.organization_name}…</>
                    ) : (
                      <>Enter {ssoLookupResult.organization_name} <ArrowRight aria-hidden="true" size={17} /></>
                    )}
                  </button>

                  <button
                    type="button"
                    className="auth-btn-ghost"
                    onClick={() => { setSsoLookupResult(null); setSsoError('') }}
                  >
                    Use a different domain
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* Main Authentication Flow */
            <>
              <div className="auth-card-heading">
                <h2 id="auth-title">{mode === 'login' ? 'Welcome back' : 'Get started with Knowledge Hub'}</h2>
                <p>{mode === 'login' ? 'Sign in to access your workspaces.' : 'Connect your team files and chat with AI.'}</p>
              </div>

              {/* Fast Sign-In Options: Google & Organisation SSO */}
              <div className="auth-social-group">
                <button
                  type="button"
                  className="auth-social-btn auth-btn-google"
                  onClick={handleGoogleClick}
                  disabled={busy}
                  id="auth-google-btn"
                >
                  <GoogleIcon />
                  <span>Continue with Google</span>
                </button>

                <button
                  type="button"
                  className="auth-social-btn auth-btn-sso"
                  onClick={() => { setView('sso'); setError('') }}
                  disabled={busy}
                  id="auth-sso-btn"
                >
                  <Building2 size={18} aria-hidden="true" className="auth-sso-icon" />
                  <span>Continue with Organisation (SSO)</span>
                </button>
              </div>

              {/* Divider */}
              <div className="auth-divider">
                <span className="auth-divider-line" />
                <span className="auth-divider-text">or continue with email</span>
                <span className="auth-divider-line" />
              </div>

              {/* Traditional Email & Password Form */}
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

                {(error || sessionNotice) && (
                  <div role="alert" className="auth-error">
                    <AlertCircle aria-hidden="true" size={17} />
                    <span>{error || sessionNotice}</span>
                  </div>
                )}

                <button type="submit" className="auth-submit" disabled={busy}>
                  {busy ? (
                    <><LoaderCircle className="auth-spinner" aria-hidden="true" size={18} />{mode === 'login' ? 'Signing in…' : 'Creating account…'}</>
                  ) : (
                    <>{mode === 'login' ? 'Sign in with Password' : 'Create account'}<ArrowRight aria-hidden="true" size={17} /></>
                  )}
                </button>
                <span className="sr-only" role="status">
                  {busy ? (mode === 'login' ? 'Signing in. Please wait.' : 'Creating your account. Please wait.') : ''}
                </span>
              </form>

              <p className="auth-switch">
                {mode === 'login' ? 'New to Knowledge Hub?' : 'Already have an account?'}{' '}
                <button type="button" disabled={busy} onClick={switchMode}>
                  {mode === 'login' ? 'Create an account' : 'Sign in'}
                </button>
              </p>
              <div className="auth-card-footer">
                <BookOpenText aria-hidden="true" size={14} />
                <span>{mode === 'login' ? 'Private files & enterprise workspaces' : 'Includes a personal workspace out of the box'}</span>
              </div>
            </>
          )}
        </section>
      </main>

      {/* Google Sign-In Interactive Modal */}
      {showGoogleModal && (
        <div className="auth-modal-backdrop" onClick={() => !googleBusy && setShowGoogleModal(false)}>
          <div className="auth-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="auth-modal-header">
              <div className="auth-modal-brand">
                <GoogleIcon />
                <h3>Sign in with Google</h3>
              </div>
              <button
                type="button"
                className="auth-modal-close"
                onClick={() => setShowGoogleModal(false)}
                disabled={googleBusy}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <p className="auth-modal-sub">
              Choose or confirm the Google Account you would like to use with Knowledge Hub.
            </p>

            <form onSubmit={submitGoogleAuth} className="auth-modal-form">
              <div>
                <label className="auth-field-label" htmlFor="google-email">Google Email Address</label>
                <div className="auth-input-wrap">
                  <Mail aria-hidden="true" className="auth-input-icon" size={17} />
                  <input
                    id="google-email"
                    type="email"
                    className="auth-input auth-has-icon"
                    value={googleEmail}
                    onChange={(e) => setGoogleEmail(e.target.value)}
                    required
                    disabled={googleBusy}
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <label className="auth-field-label" htmlFor="google-name">Display Name</label>
                <div className="auth-input-wrap">
                  <UserIcon aria-hidden="true" className="auth-input-icon" size={17} />
                  <input
                    id="google-name"
                    type="text"
                    className="auth-input auth-has-icon"
                    value={googleName}
                    onChange={(e) => setGoogleName(e.target.value)}
                    disabled={googleBusy}
                  />
                </div>
              </div>

              {googleError && (
                <div role="alert" className="auth-error">
                  <AlertCircle aria-hidden="true" size={17} />
                  <span>{googleError}</span>
                </div>
              )}

              <div className="auth-modal-actions">
                <button
                  type="button"
                  className="auth-btn-ghost"
                  onClick={() => setShowGoogleModal(false)}
                  disabled={googleBusy}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="auth-submit auth-modal-submit"
                  disabled={googleBusy}
                >
                  {googleBusy ? (
                    <><LoaderCircle className="auth-spinner" aria-hidden="true" size={18} />Signing in…</>
                  ) : (
                    <>Continue to Workspace <ArrowRight aria-hidden="true" size={16} /></>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <footer className="auth-footer">
        <span>Your enterprise knowledge. All in one place.</span>
        <span className="auth-file-formats"><FileText aria-hidden="true" size={14} />PDF, DOCX, TXT, Markdown & CSV</span>
      </footer>
    </div>
  )
}
