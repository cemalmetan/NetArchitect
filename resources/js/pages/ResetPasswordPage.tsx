import axios from 'axios'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api } from '@/lib/api'
import { AuthCard } from '@/pages/LoginPage'

/** Opened from the "reset your password" email: /reset-password?token=…&email=… */
export function ResetPasswordPage({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const { t } = useTranslation()
  const params = new URLSearchParams(window.location.search)
  const token = params.get('token') ?? ''
  const email = params.get('email') ?? ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(token && email ? null : t('reset.invalid'))
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (password !== confirm) {
      setError(t('reset.mismatch'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.post('/auth/reset-password', { token, email, password, password_confirmation: confirm })
      onDone()
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined
      const body = axios.isAxiosError<{ error?: string }>(err) ? err.response?.data : undefined
      setError(
        body?.error === 'invalid_token'
          ? t('reset.invalid')
          : status === 429
            ? t('login.tooMany')
            : status === 422
              ? t('reset.weak')
              : t('login.network'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard onSubmit={submit}>
      <div className="space-y-1">
        <p className="font-medium">{t('reset.title')}</p>
        {email && <p className="text-sm text-muted-foreground">{email}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="new-password">{t('reset.password')}</Label>
        <Input
          id="new-password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm-password">{t('reset.confirm')}</Label>
        <Input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={busy || !token || !email}>
        {t('reset.submit')}
      </Button>
      <Button type="button" variant="ghost" className="w-full" onClick={onCancel}>
        {t('login.backToLogin')}
      </Button>
    </AuthCard>
  )
}
