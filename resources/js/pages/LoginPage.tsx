import axios from 'axios'
import { Network } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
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
  error?: 'invalid_credentials' | 'account_locked'
  remaining_attempts?: number | null
  locked_until?: string
}

export function LoginPage() {
  const { t, i18n } = useTranslation()
  const setSession = useAuth((s) => s.setSession)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const { data } = await api.post<LoginResponse>('/auth/login', { email, password })
      setSession(data.access_token, data.user)
    } catch (err) {
      setError(describe(err))
    } finally {
      setBusy(false)
    }
  }

  function describe(err: unknown): string {
    if (!axios.isAxiosError<LoginError>(err) || !err.response) return t('login.network')
    const body = err.response.data
    if (body.error === 'account_locked' && body.locked_until) {
      const time = new Date(body.locked_until).toLocaleTimeString(i18n.language, {
        hour: '2-digit',
        minute: '2-digit',
      })
      return t('login.locked', { time })
    }
    const remaining =
      typeof body.remaining_attempts === 'number'
        ? ` ${t('login.remaining', { count: body.remaining_attempts })}`
        : ''
    return t('login.invalid') + remaining
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <div className="flex justify-end gap-1 p-2">
        <TopBarActions />
      </div>
      <main className="flex flex-1 items-center justify-center p-4">
        <form
          onSubmit={submit}
          className="w-full max-w-sm space-y-4 rounded-xl border bg-card p-6 shadow-sm"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-lg font-semibold">
              <Network className="size-5" />
              {t('app.name')}
            </div>
            <p className="text-sm text-muted-foreground">{t('app.tagline')}</p>
          </div>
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
          <div className="space-y-2">
            <Label htmlFor="password">{t('login.password')}</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {t('login.submit')}
          </Button>
        </form>
      </main>
    </div>
  )
}
