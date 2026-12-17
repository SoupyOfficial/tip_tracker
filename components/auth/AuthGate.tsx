'use client'

import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth'
import { firebaseAuth } from '@/lib/firebase'
import { loadUserSettings, clearUserSettings } from '@/lib/settings'
import LoadingSpinner from '@/components/shared/LoadingSpinner'

interface AuthContextValue {
  user: User
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthGate')
  return ctx
}

function friendlyError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? ''
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email or password is incorrect.'
    case 'auth/email-already-in-use':
      return 'That email already has an account. Sign in instead.'
    case 'auth/weak-password':
      return 'Use at least 6 characters for the password.'
    case 'auth/invalid-email':
      return 'That email address doesn’t look right.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a minute and try again.'
    case 'auth/operation-not-allowed':
      return 'This sign-in method isn’t turned on for the app yet.'
    case 'auth/unauthorized-domain':
      return 'This web address isn’t approved for sign-in yet.'
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return ''
    default:
      return err instanceof Error ? err.message : 'Sign-in failed.'
  }
}

function SignInScreen() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const handleGoogle = async () => {
    setError('')
    setBusy(true)
    const provider = new GoogleAuthProvider()
    provider.setCustomParameters({ prompt: 'select_account' })
    try {
      await signInWithPopup(firebaseAuth(), provider)
    } catch (err) {
      const code = (err as { code?: string })?.code
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(firebaseAuth(), provider)
        return
      }
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  const handleEmail = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      if (mode === 'signin') {
        await signInWithEmailAndPassword(firebaseAuth(), email.trim(), password)
      } else {
        await createUserWithEmailAndPassword(firebaseAuth(), email.trim(), password)
      }
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  const handleReset = async () => {
    setError('')
    setNotice('')
    if (!email.trim()) {
      setError('Enter your email first, then tap “Forgot password”.')
      return
    }
    try {
      await sendPasswordResetEmail(firebaseAuth(), email.trim())
      setNotice('Check your email for a reset link.')
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  const inputClass =
    'w-full rounded-lg border border-input bg-background px-3 py-2.5 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring'

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 pt-[env(safe-area-inset-top)]">
      <div className="w-full max-w-sm space-y-6 rounded-xl border border-border bg-card p-6 shadow-sm">
        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-bold text-card-foreground">Tip Tracker</h1>
          <p className="text-sm text-muted-foreground">
            {mode === 'signin' ? 'Sign in to see your tips' : 'Create your account'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-50"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4">
            <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.6 3.8-5.4 3.8-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
          </svg>
          Continue with Google
        </button>

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <div className="h-px flex-1 bg-border" />
          or
          <div className="h-px flex-1 bg-border" />
        </div>

        <form onSubmit={handleEmail} className="space-y-3">
          <input
            type="email"
            autoComplete="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
            required
          />
          <input
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
            minLength={6}
            required
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {notice && <p className="text-sm text-green-600">{notice}</p>}

        <div className="flex justify-between text-sm">
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin')
              setError('')
            }}
            className="text-primary underline-offset-2 hover:underline"
          >
            {mode === 'signin' ? 'Create an account' : 'I already have an account'}
          </button>
          {mode === 'signin' && (
            <button type="button" onClick={handleReset} className="text-muted-foreground underline-offset-2 hover:underline">
              Forgot password
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default function AuthGate({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)
  const [configError, setConfigError] = useState('')

  useEffect(() => {
    let unsub: (() => void) | undefined
    try {
      unsub = onAuthStateChanged(firebaseAuth(), async (u) => {
        if (u) {
          try {
            await loadUserSettings(u.uid)
          } catch (err) {
            console.error('Failed to load settings', err)
          }
        } else {
          clearUserSettings()
        }
        setUser(u)
        setReady(true)
      })
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : String(err))
      setReady(true)
    }
    return () => unsub?.()
  }, [])

  if (configError) {
    return <div className="p-6 text-sm text-red-600">{configError}</div>
  }
  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <LoadingSpinner />
      </div>
    )
  }
  if (!user) return <SignInScreen />

  return (
    <AuthContext.Provider value={{ user, signOut: () => fbSignOut(firebaseAuth()) }}>
      {children}
    </AuthContext.Provider>
  )
}
