/**
 * Sign-in screen. First-time visitors choose "Sign up" or "Log in"; both use a
 * 6-digit email code (no passwords). Sign up creates the account if it is
 * new; Log in only works for an existing account and offers "Sign up instead"
 * when there is none. On a device where someone has signed in before, the
 * screen opens straight on "Welcome back".
 */
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { GlobeHero } from '../components/GlobeHero'
import { supabase } from '../lib/supabase'

const CODE_LENGTH = 6
const RESEND_SECONDS = 60
const SEEN_KEY = 'tk.hasSignedIn'

type Mode = 'choose' | 'signup' | 'login'

interface AuthErrorLike {
  code?: string
  status?: number
  message: string
}

/** Supabase refused because the email has no account (Log in) or new accounts are closed (Sign up). */
function isNoAccount(err: AuthErrorLike): boolean {
  const code = err.code ?? ''
  return code === 'otp_disabled' || code === 'signup_disabled' || err.message.toLowerCase().includes('signups not allowed')
}

/** Turns Supabase's error into a plain sentence. */
function friendlyError(err: AuthErrorLike, stage: 'send' | 'verify', mode: Mode): string {
  const code = err.code ?? ''
  const msg = err.message.toLowerCase()
  if (code.startsWith('over_') || err.status === 429 || msg.includes('security purposes')) {
    return 'Too many tries. Wait a minute, then try again.'
  }
  if (isNoAccount(err)) {
    return mode === 'login' ? 'There is no account for this email yet.' : 'New accounts are not open right now.'
  }
  if (msg.includes('fetch') || msg.includes('network')) {
    return 'No internet connection. Check it and try again.'
  }
  if (stage === 'send') {
    return code === 'email_address_invalid' || msg.includes('invalid')
      ? 'That email address does not look right.'
      : 'The code could not be sent. Please try again.'
  }
  return 'That code is wrong or has expired. Use the newest email, or send a new code.'
}

function hasSignedInHere(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1'
  } catch {
    return false
  }
}

function rememberSignedIn() {
  try {
    localStorage.setItem(SEEN_KEY, '1')
  } catch {
    /* private browsing: just ask again next time */
  }
}

const COPY: Record<Exclude<Mode, 'choose'>, { title: string; text: string; button: string }> = {
  signup: {
    title: 'Create your account',
    text: "Enter your email and we'll send you a 6-digit code. No password needed.",
    button: 'Sign up',
  },
  login: {
    title: 'Welcome back',
    text: "Enter your email and we'll send you a 6-digit code to log in.",
    button: 'Log in',
  },
}

export default function SignIn() {
  const [mode, setMode] = useState<Mode>(() => (hasSignedInHere() ? 'login' : 'choose'))
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errorDetail, setErrorDetail] = useState<string | null>(null)
  const [noAccount, setNoAccount] = useState(false)
  const [resendIn, setResendIn] = useState(0)
  const codeInput = useRef<HTMLInputElement>(null)
  const emailInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (resendIn <= 0) return
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendIn])

  useEffect(() => {
    if (step === 'code') codeInput.current?.focus()
  }, [step])

  function clearErrors() {
    setError(null)
    setErrorDetail(null)
    setNoAccount(false)
  }

  function goTo(next: Mode) {
    clearErrors()
    setStep('email')
    setCode('')
    setMode(next)
    if (next !== 'choose') setTimeout(() => emailInput.current?.focus(), 0)
  }

  async function sendCode(event?: FormEvent) {
    event?.preventDefault()
    if (!supabase || busy || mode === 'choose') return
    setBusy(true)
    clearErrors()
    const { error: err } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      // Log in never creates an account; Sign up does (or just logs in if it already exists).
      options: { shouldCreateUser: mode === 'signup' },
    })
    setBusy(false)
    if (err) {
      setError(friendlyError(err, 'send', mode))
      setErrorDetail([err.code, err.message].filter(Boolean).join(': '))
      setNoAccount(mode === 'login' && isNoAccount(err))
      return
    }
    setCode('')
    setStep('code')
    setResendIn(RESEND_SECONDS)
  }

  async function verify(token: string) {
    if (!supabase || busy) return
    setBusy(true)
    clearErrors()
    const { error: err } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'email' })
    setBusy(false)
    if (err) {
      setError(friendlyError(err, 'verify', mode))
      setErrorDetail([err.code, err.message].filter(Boolean).join(': '))
      setCode('')
      codeInput.current?.focus()
      return
    }
    rememberSignedIn()
    // The session changes and the app swaps this screen out.
  }

  function onCodeChange(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, CODE_LENGTH)
    setCode(digits)
    if (digits.length === CODE_LENGTH) void verify(digits)
  }

  const backButton = (label: string, onClick: () => void) => (
    <button type="button" onClick={onClick} className="flex items-center gap-1 text-sm font-bold text-brand">
      <span aria-hidden="true" className="material-symbols-outlined !text-[18px]">
        arrow_back
      </span>
      {label}
    </button>
  )

  return (
    <div className="mx-auto min-h-dvh max-w-md pb-8">
      <GlobeHero />

      {mode === 'choose' ? (
        <>
          <div className="mt-6 px-6 text-center">
            <h2 className="text-2xl font-bold text-ink">Welcome</h2>
            <p className="mt-1.5 text-ink-soft">
              Schengen, UK and Ireland day counts, city plans and contacts, all in one place.
            </p>
          </div>
          <div className="mx-4 mt-6 space-y-3">
            <button
              type="button"
              onClick={() => goTo('signup')}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-brand py-3.5 font-bold text-white"
            >
              Sign up
            </button>
            <button
              type="button"
              onClick={() => goTo('login')}
              className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-brand bg-card py-3 font-bold text-brand"
            >
              Log in
            </button>
            <p className="pt-1 text-center text-sm text-ink-soft">
              New here? Sign up. Already have an account? Log in.
            </p>
          </div>
        </>
      ) : (
        <>
          <div className="mt-6 px-6 text-center">
            <h2 className="text-2xl font-bold text-ink">{COPY[mode].title}</h2>
            <p className="mt-1.5 text-ink-soft">{COPY[mode].text}</p>
          </div>

          <section className="mx-4 mt-5 rounded-3xl border border-line bg-card p-6">
            {step === 'email' ? (
              <form onSubmit={sendCode} className="space-y-4">
                {backButton('Back', () => goTo('choose'))}
                <label className="block">
                  <span className="text-sm font-bold text-ink">Email</span>
                  <span className="mt-2 flex items-center gap-3 rounded-2xl border border-line bg-cream/60 px-4 focus-within:border-brand">
                    <span aria-hidden="true" className="material-symbols-outlined text-ink-soft">
                      mail
                    </span>
                    <input
                      ref={emailInput}
                      type="email"
                      required
                      autoComplete="email"
                      inputMode="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full bg-transparent py-3.5 text-base text-ink outline-none placeholder:text-ink-soft/60"
                    />
                  </span>
                </label>
                <button
                  type="submit"
                  disabled={busy || !email.trim()}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-brand py-3.5 font-bold text-white disabled:opacity-50"
                >
                  {busy ? 'Sending…' : 'Send code'}
                  <span aria-hidden="true" className="material-symbols-outlined">
                    arrow_forward
                  </span>
                </button>
                {mode === 'login' ? (
                  <p className="text-center text-sm text-ink-soft">
                    New here?{' '}
                    <button type="button" onClick={() => goTo('signup')} className="font-bold text-brand">
                      Sign up
                    </button>
                  </p>
                ) : (
                  <p className="text-center text-sm text-ink-soft">
                    Already have an account?{' '}
                    <button type="button" onClick={() => goTo('login')} className="font-bold text-brand">
                      Log in
                    </button>
                  </p>
                )}
              </form>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 text-sm text-ink-soft">
                    Code sent to <span className="font-bold break-all text-ink">{email.trim()}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('email')
                      clearErrors()
                    }}
                    className="flex shrink-0 items-center gap-1 text-sm font-bold text-brand"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined !text-[18px]">
                      arrow_back
                    </span>
                    Change
                  </button>
                </div>

                <label className="block">
                  <span className="text-sm font-bold text-ink">Enter the 6-digit code</span>
                  <span className="relative mt-2 grid grid-cols-6 gap-2">
                    {Array.from({ length: CODE_LENGTH }, (_, i) => {
                      const filled = i < code.length
                      const current = i === Math.min(code.length, CODE_LENGTH - 1)
                      return (
                        <span
                          key={i}
                          aria-hidden="true"
                          className={`flex h-14 items-center justify-center rounded-2xl border text-2xl font-bold text-ink ${
                            current && !busy ? 'border-brand ring-2 ring-highlight' : 'border-line'
                          } ${filled ? 'bg-card' : 'bg-cream/60'}`}
                        >
                          {code[i] ?? ''}
                        </span>
                      )
                    })}
                    <input
                      ref={codeInput}
                      value={code}
                      onChange={(e) => onCodeChange(e.target.value)}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]*"
                      maxLength={CODE_LENGTH}
                      aria-label="6-digit code"
                      disabled={busy}
                      className="absolute inset-0 h-full w-full cursor-text bg-transparent text-transparent caret-transparent opacity-0"
                    />
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => verify(code)}
                  disabled={busy || code.length !== CODE_LENGTH}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-brand py-3.5 font-bold text-white disabled:opacity-50"
                >
                  {busy ? 'Checking…' : COPY[mode].button}
                  <span aria-hidden="true" className="material-symbols-outlined">
                    arrow_forward
                  </span>
                </button>

                <p className="text-center text-sm text-ink-soft">
                  {resendIn > 0 ? (
                    <>No email? You can send a new code in {resendIn}s.</>
                  ) : (
                    <button type="button" onClick={() => sendCode()} disabled={busy} className="font-bold text-brand">
                      Send a new code
                    </button>
                  )}
                </p>
              </div>
            )}

            {error && (
              <div role="alert" className="mt-4 rounded-2xl bg-over-bg p-3 text-sm font-medium text-over">
                <p className="flex items-start gap-2">
                  <span aria-hidden="true" className="material-symbols-outlined !text-[20px]">
                    error
                  </span>
                  <span>
                    {error}
                    {errorDetail && (
                      <span className="mt-1 block text-xs font-normal opacity-80">Details: {errorDetail}</span>
                    )}
                  </span>
                </p>
                {noAccount && (
                  <button
                    type="button"
                    onClick={() => goTo('signup')}
                    className="mt-3 w-full rounded-full bg-brand py-2.5 font-bold text-white"
                  >
                    Sign up instead
                  </button>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
