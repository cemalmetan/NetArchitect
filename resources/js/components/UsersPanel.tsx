import axios from 'axios'
import { KeyRound, LockOpen, Plus, ShieldCheck, UserCheck, UserX } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useAuth } from '@/stores/auth'

export interface ManagedUser {
  id: number
  name: string
  email: string
  is_admin: boolean
  disabled: boolean
  /** Locked after failed logins; ISO time the lock ends, or null. */
  locked_until: string | null
  projects_count: number
  created_at: string | null
}

const fieldClass =
  'w-full rounded-md border bg-background px-2 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** First validation message from a Laravel 422 response, if any. */
function firstError(err: unknown): string | null {
  if (!axios.isAxiosError<{ errors?: Record<string, string[]>; message?: string }>(err)) return null
  const body = err.response?.data
  return (body?.errors && Object.values(body.errors)[0]?.[0]) ?? body?.message ?? null
}

/**
 * User management for administrators: add users, set a new password, unlock, disable / re-enable
 * and grant or remove administrator rights. Users are never deleted, so their projects stay safe.
 */
export function UsersPanel() {
  const { t, i18n } = useTranslation()
  const me = useAuth((s) => s.user)
  const [users, setUsers] = useState<ManagedUser[] | null>(null)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState({ name: '', email: '', password: '', is_admin: false })
  /** User whose new password is being typed. */
  const [resetting, setResetting] = useState<number | null>(null)
  const [newPassword, setNewPassword] = useState('')

  useEffect(() => {
    api
      .get<ManagedUser[]>('/users')
      .then(({ data }) => setUsers(data))
      .catch(() => setMessage({ text: t('users.loadFailed'), error: true }))
  }, [t])

  const replace = (user: ManagedUser) => setUsers((list) => list?.map((u) => (u.id === user.id ? user : u)) ?? null)

  async function update(user: ManagedUser, patch: Record<string, unknown>, done: string) {
    setMessage(null)
    try {
      const { data } = await api.put<ManagedUser>(`/users/${user.id}`, patch)
      replace(data)
      setMessage({ text: t(done, { name: data.name }), error: false })
      return true
    } catch (err) {
      setMessage({ text: firstError(err) ?? t('users.failed'), error: true })
      return false
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault()
    setMessage(null)
    try {
      const { data } = await api.post<ManagedUser>('/users', draft)
      setUsers((list) => [...(list ?? []), data].sort((a, b) => a.name.localeCompare(b.name)))
      setDraft({ name: '', email: '', password: '', is_admin: false })
      setAdding(false)
      setMessage({ text: t('users.added', { name: data.name }), error: false })
    } catch (err) {
      setMessage({ text: firstError(err) ?? t('users.failed'), error: true })
    }
  }

  async function savePassword(event: FormEvent, user: ManagedUser) {
    event.preventDefault()
    if (await update(user, { password: newPassword }, 'users.passwordSet')) {
      setResetting(null)
      setNewPassword('')
    }
  }

  const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(i18n.language) : '—')
  const time = (iso: string) => new Date(iso).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 text-xs text-muted-foreground">{t('users.hint')}</p>
        <Button type="button" size="sm" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
          <Plus />
          {t('users.add')}
        </Button>
      </div>

      {adding && (
        <form onSubmit={add} className="grid gap-2 rounded-md border p-3 sm:grid-cols-2">
          <Input
            required
            placeholder={t('profile.name')}
            aria-label={t('profile.name')}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
          <Input
            required
            type="email"
            placeholder={t('profile.email')}
            aria-label={t('profile.email')}
            value={draft.email}
            onChange={(e) => setDraft({ ...draft, email: e.target.value })}
          />
          <Input
            required
            type="password"
            minLength={8}
            autoComplete="new-password"
            placeholder={t('users.password')}
            aria-label={t('users.password')}
            value={draft.password}
            onChange={(e) => setDraft({ ...draft, password: e.target.value })}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.is_admin}
              onChange={(e) => setDraft({ ...draft, is_admin: e.target.checked })}
            />
            {t('users.admin')}
          </label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setAdding(false)}>
              {t('actions.cancel')}
            </Button>
            <Button type="submit" size="sm">
              {t('users.create')}
            </Button>
          </div>
        </form>
      )}

      {message && (
        <p role="status" className={cn('text-sm', message.error ? 'text-destructive' : 'text-emerald-600')}>
          {message.text}
        </p>
      )}

      {users === null ? (
        !message && <p className="text-sm text-muted-foreground">{t('users.loading')}</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {users.map((u) => {
            const self = u.id === me?.id
            return (
              <li key={u.id} className={cn('space-y-2 p-3', u.disabled && 'bg-muted/50')}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <div className="min-w-0 flex-1">
                    <p className={cn('truncate text-sm font-medium', u.disabled && 'text-muted-foreground line-through')}>
                      {u.name}
                      {self && <span className="ml-1 text-xs font-normal text-muted-foreground">({t('users.you')})</span>}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {u.email} · {t('users.projects', { count: u.projects_count })} · {t('users.since', { date: date(u.created_at) })}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1 text-[11px]">
                    {u.is_admin && <span className="rounded bg-primary/10 px-1.5 py-0.5 font-medium text-primary">{t('users.admin')}</span>}
                    {u.disabled && <span className="rounded bg-muted px-1.5 py-0.5 font-medium">{t('users.disabled')}</span>}
                    {u.locked_until && (
                      <span className="rounded bg-destructive/10 px-1.5 py-0.5 font-medium text-destructive">
                        {t('users.locked', { time: time(u.locked_until) })}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setResetting(resetting === u.id ? null : u.id)
                      setNewPassword('')
                    }}
                  >
                    <KeyRound />
                    {t('users.setPassword')}
                  </Button>
                  {u.locked_until && (
                    <Button type="button" variant="outline" size="sm" onClick={() => void update(u, { unlock: true }, 'users.unlocked')}>
                      <LockOpen />
                      {t('users.unlock')}
                    </Button>
                  )}
                  {!self && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void update(u, { is_admin: !u.is_admin }, u.is_admin ? 'users.adminRemoved' : 'users.adminGranted')}
                      >
                        <ShieldCheck />
                        {u.is_admin ? t('users.removeAdmin') : t('users.makeAdmin')}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className={cn(!u.disabled && 'text-destructive')}
                        onClick={() => {
                          if (!u.disabled && !window.confirm(t('users.disableConfirm', { name: u.name }))) return
                          void update(u, { disabled: !u.disabled }, u.disabled ? 'users.enabledDone' : 'users.disabledDone')
                        }}
                      >
                        {u.disabled ? <UserCheck /> : <UserX />}
                        {u.disabled ? t('users.enable') : t('users.disable')}
                      </Button>
                    </>
                  )}
                </div>

                {resetting === u.id && (
                  <form onSubmit={(e) => void savePassword(e, u)} className="flex flex-wrap gap-2">
                    <input
                      required
                      type="password"
                      minLength={8}
                      autoComplete="new-password"
                      autoFocus
                      className={cn(fieldClass, 'max-w-60 flex-1')}
                      placeholder={t('users.password')}
                      aria-label={t('users.password')}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                    <Button type="submit" size="sm">
                      {t('profile.save')}
                    </Button>
                  </form>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
