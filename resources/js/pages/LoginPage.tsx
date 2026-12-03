import axios from 'axios'
import { Network } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { TopBarActions } from '@/components/TopBarActions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api } from '@/lib/api'
import { useAuth } from '@/stores/auth'
import type { User } from '@/stores/auth'

interface LoginResponse {
  access_token: string
  user: User
}

interface LoginError {
  error?: 'invalid_credentials' | 'account_locked' | 'ip_locked' | 'account_disabled'
  remaining_attempts?: number | null
  locked_until?: string
}

/** Shared frame of the login and password reset pages: language / theme buttons and a centred card. */
export function AuthCard({ onSubmit, children }: { onSubmit: (event: FormEvent) => void; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <div className="flex justify-end gap-1 p-2">
        <TopBarActions />
      </div>
      <main className="flex flex-1 items-center justify-center p-4">
        <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4 rounded-xl border bg-card p-6 shadow-sm">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-lg font-semibold">
              <Network className="size-5" />
              {t('app.name')}
            </div>
            <p className="text-sm text-muted-foreground">{t('app.tagline')}</p>
          </div>
          {children}
        </form>
      </main>
    </div>
  )
}

/** Sign in, or request a password reset link ("Forgot password"). */
export function LoginPage({ notice }: { notice?: string | null }) {
  const { t, i18n } = useTranslation()
  const setSession = useAuth((s) => s.setSession)
  const [mode, setMode] = useState<'login' | 'forgot'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(notice ?? null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      if (mode === 'forgot') {
        await api.post('/auth/forgot-password', { email })
        setInfo(t('login.resetSent'))
        setMode('login')
      } else {
        const { data } = await api.post<LoginResponse>('/auth/login', { email, password })
        setSession(data.access_token, data.user)
      }
    } catch (err) {
      setError(describe(err))
    } finally {
      setBusy(false)
    }
  }

  function describe(err: unknown): string {
    if (!axios.isAxiosError<LoginError>(err) || !err.response) return t('login.network')
    if (err.response.status === 429) return t('login.tooMany')
    const body = err.response.data
    if (body.error === 'account_disabled') return t('login.disabled')
    if ((body.error === 'account_locked' || body.error === 'ip_locked') && body.locked_until) {
      const time = new Date(body.locked_until).toLocaleTimeString(i18n.language, {
        hour: '2-digit',
        minute: '2-digit',
      })
      return t(body.error === 'ip_locked' ? 'login.ipLocked' : 'login.locked', { time })
    }
    if (mode === 'forgot') return t('login.network')
    const remaining =
      typeof body.remaining_attempts === 'number'
        ? ` ${t('login.remaining', { count: body.remaining_attempts })}`
        : ''
    return t('login.invalid') + remaining
  }

  function switchMode(next: 'login' | 'forgot') {
    setMode(next)
    setError(null)
    setInfo(null)
  }

  return (
    <AuthCard onSubmit={submit}>
      {mode === 'forgot' && <p className="text-sm">{t('login.forgotHint')}</p>}
      <div className="space-y-2">
        <Label htmlFor="email">{t('login.email')}</Label>
        <Input
          id="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      {mode === 'login' && (
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor="password">{t('login.password')}</Label>
            <button
              type="button"
              className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
              onClick={() => switchMode('forgot')}
            >
              {t('login.forgot')}
            </button>
          </div>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {info && (
        <p role="status" className="text-sm text-emerald-600">
          {info}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={busy}>
        {mode === 'forgot' ? t('login.sendLink') : t('login.submit')}
      </Button>
      {mode === 'forgot' && (
        <Button type="button" variant="ghost" className="w-full" onClick={() => switchMode('login')}>
          {t('login.backToLogin')}
        </Button>
      )}
    </AuthCard>
  )
}
