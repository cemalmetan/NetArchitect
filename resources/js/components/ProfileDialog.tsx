import axios from 'axios'
import { Building2, ImagePlus, KeyRound, LogOut, RotateCcw, UserRound, UsersRound } from 'lucide-react'
import { useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal } from '@/components/Modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { UsersPanel } from '@/components/UsersPanel'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { DEFAULT_LOGO, useAuth } from '@/stores/auth'
import type { User } from '@/stores/auth'

type Tab = 'user' | 'company' | 'password' | 'users'

/** All fields are plain text in the form; empty text becomes null on save. */
type Form = Record<Exclude<keyof User, 'id' | 'is_admin'>, string>

const toForm = (user: User | null): Form => ({
  name: user?.name ?? '',
  email: user?.email ?? '',
  phone: user?.phone ?? '',
  title: user?.title ?? '',
  company_name: user?.company_name ?? '',
  company_address: user?.company_address ?? '',
  company_phone: user?.company_phone ?? '',
  company_email: user?.company_email ?? '',
  company_website: user?.company_website ?? '',
  company_tax: user?.company_tax ?? '',
  company_logo: user?.company_logo ?? '',
})

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block space-y-1 text-xs text-muted-foreground', className)}>
      <span>{label}</span>
      {children}
    </label>
  )
}

/** Turns validation errors into a single line of text. */
function errorText(err: unknown, fallback: string): string {
  const errors = axios.isAxiosError(err) ? (err.response?.data?.errors as Record<string, string[]> | undefined) : undefined
  return errors ? Object.values(errors).flat().join(' ') : fallback
}

/** User details, company details / logo used in outputs, and password change. */
export function ProfileDialog({ onClose, onLogout }: { onClose: () => void; onLogout: () => void }) {
  const { t } = useTranslation()
  const user = useAuth((s) => s.user)
  const [tab, setTab] = useState<Tab>('user')
  const [form, setForm] = useState<Form>(() => toForm(user))
  const [passwords, setPasswords] = useState({ current_password: '', password: '', password_confirmation: '' })
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const logoInput = useRef<HTMLInputElement>(null)
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }))

  async function save(event?: FormEvent) {
    event?.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() || null]))
      const { data } = await api.put<User>('/profile', body)
      const token = useAuth.getState().token
      if (token) useAuth.getState().setSession(token, data)
      setForm(toForm(data))
      setMessage({ text: t('profile.saved'), error: false })
    } catch (err) {
      setMessage({ text: errorText(err, t('profile.failed')), error: true })
    } finally {
      setBusy(false)
    }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      await api.put('/profile/password', passwords)
      setPasswords({ current_password: '', password: '', password_confirmation: '' })
      setMessage({ text: t('profile.passwordChanged'), error: false })
    } catch (err) {
      setMessage({ text: errorText(err, t('profile.failed')), error: true })
    } finally {
      setBusy(false)
    }
  }

  async function uploadLogo(file: File | undefined) {
    if (!file) return
    const body = new FormData()
    body.append('image', file)
    try {
      const { data } = await api.post<{ url: string }>('/uploads', body)
      set({ company_logo: data.url })
      setMessage({ text: t('profile.logoHint'), error: false })
    } catch {
      setMessage({ text: t('images.failed'), error: true })
    }
  }

  const tabs: { id: Tab; icon: ReactNode }[] = [
    { id: 'user', icon: <UserRound /> },
    { id: 'company', icon: <Building2 /> },
    { id: 'password', icon: <KeyRound /> },
    // User management is only offered to administrators.
    ...(user?.is_admin ? [{ id: 'users' as const, icon: <UsersRound /> }] : []),
  ]

  return (
    <Modal title={t('profile.title')} onClose={onClose} className={tab === 'users' ? 'max-w-3xl' : 'max-w-2xl'}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1" role="tablist">
          {tabs.map(({ id, icon }) => (
            <Button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              size="sm"
              variant={tab === id ? 'secondary' : 'ghost'}
              onClick={() => {
                setTab(id)
                setMessage(null)
              }}
            >
              {icon}
              {t(`profile.tab.${id}`)}
            </Button>
          ))}
          <Button type="button" size="sm" variant="ghost" className="ml-auto" onClick={onLogout}>
            <LogOut />
            {t('actions.logout')}
          </Button>
        </div>

        {tab === 'user' && (
          <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
            <Field label={t('profile.name')}>
              <Input required value={form.name} onChange={(e) => set({ name: e.target.value })} autoComplete="name" />
            </Field>
            <Field label={t('profile.email')}>
              <Input required type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} autoComplete="email" />
            </Field>
            <Field label={t('profile.phone')}>
              <Input type="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} autoComplete="tel" />
            </Field>
            <Field label={t('profile.jobTitle')}>
              <Input value={form.title} placeholder={t('profile.jobTitleHint')} onChange={(e) => set({ title: e.target.value })} />
            </Field>
            <p className="text-xs text-muted-foreground sm:col-span-2">
              {user?.is_admin ? t('profile.admin') : t('profile.user')}
            </p>
            <div className="sm:col-span-2">
              <Button type="submit" size="sm" disabled={busy}>
                {t('profile.save')}
              </Button>
            </div>
          </form>
        )}

        {tab === 'company' && (
          <form onSubmit={save} className="space-y-3">
            <div className="flex flex-wrap items-center gap-4 rounded-lg border p-3">
              <div className="flex h-20 w-56 items-center justify-center rounded-md border bg-white p-2">
                <img src={form.company_logo || DEFAULT_LOGO} alt={t('profile.logo')} className="max-h-full max-w-full object-contain" />
              </div>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  {form.company_logo ? t('profile.logoOwn') : t('profile.logoDefault')}
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={logoInput}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    hidden
                    onChange={(e) => void uploadLogo(e.target.files?.[0])}
                  />
                  <Button type="button" size="sm" variant="outline" onClick={() => logoInput.current?.click()}>
                    <ImagePlus />
                    {t('profile.uploadLogo')}
                  </Button>
                  {form.company_logo && (
                    <Button type="button" size="sm" variant="ghost" onClick={() => set({ company_logo: '' })}>
                      <RotateCcw />
                      {t('profile.defaultLogo')}
                    </Button>
                  )}
                </div>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('profile.companyName')} className="sm:col-span-2">
                <Input value={form.company_name} onChange={(e) => set({ company_name: e.target.value })} autoComplete="organization" />
              </Field>
              <Field label={t('profile.address')} className="sm:col-span-2">
                <Input value={form.company_address} onChange={(e) => set({ company_address: e.target.value })} autoComplete="street-address" />
              </Field>
              <Field label={t('profile.phone')}>
                <Input type="tel" value={form.company_phone} onChange={(e) => set({ company_phone: e.target.value })} />
              </Field>
              <Field label={t('profile.email')}>
                <Input type="email" value={form.company_email} onChange={(e) => set({ company_email: e.target.value })} />
              </Field>
              <Field label={t('profile.website')}>
                <Input value={form.company_website} placeholder="www.example.com" onChange={(e) => set({ company_website: e.target.value })} />
              </Field>
              <Field label={t('profile.tax')}>
                <Input value={form.company_tax} placeholder={t('profile.taxHint')} onChange={(e) => set({ company_tax: e.target.value })} />
              </Field>
            </div>
            <p className="text-xs text-muted-foreground">{t('profile.companyHint')}</p>
            <Button type="submit" size="sm" disabled={busy}>
              {t('profile.save')}
            </Button>
          </form>
        )}

        {tab === 'password' && (
          <form onSubmit={changePassword} className="grid max-w-sm gap-3">
            <Field label={t('profile.currentPassword')}>
              <Input
                required
                type="password"
                autoComplete="current-password"
                value={passwords.current_password}
                onChange={(e) => setPasswords({ ...passwords, current_password: e.target.value })}
              />
            </Field>
            <Field label={t('profile.newPassword')}>
              <Input
                required
                type="password"
                minLength={8}
                autoComplete="new-password"
                value={passwords.password}
                onChange={(e) => setPasswords({ ...passwords, password: e.target.value })}
              />
            </Field>
            <Field label={t('profile.confirmPassword')}>
              <Input
                required
                type="password"
                minLength={8}
                autoComplete="new-password"
                value={passwords.password_confirmation}
                onChange={(e) => setPasswords({ ...passwords, password_confirmation: e.target.value })}
              />
            </Field>
            <div>
              <Button type="submit" size="sm" disabled={busy}>
                {t('profile.changePassword')}
              </Button>
            </div>
          </form>
        )}

        {tab === 'users' && <UsersPanel />}

        {message && (
          <p role="status" className={cn('text-sm', message.error ? 'text-destructive' : 'text-muted-foreground')}>
            {message.text}
          </p>
        )}
      </div>
    </Modal>
  )
}
