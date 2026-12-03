import axios from 'axios'
import { ExternalLink, ImagePlus, List, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useAuth } from '@/stores/auth'
import { useTopology } from '@/stores/topology'
import { brandKey, findBrand } from '@/topology/types'
import type { Brand } from '@/topology/types'

/** Logo of the product's brand; nothing is rendered when there is no logo. */
export function BrandLogo({ vendor, className }: { vendor: string; className?: string }) {
  const brands = useTopology((s) => s.brands)
  const logo = findBrand(brands, vendor)?.logo
  if (!logo) return null
  return <img src={logo} alt={vendor} loading="lazy" className={cn('inline-block object-contain', className)} />
}

/** Brand card: a saved brand, or a manufacturer that appears in the catalog but has no record yet. */
interface Entry {
  name: string
  brand?: Brand
  count: number
}

const initials = (name: string) =>
  name
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toLocaleUpperCase('tr'))
    .join('')

/**
 * Brands section: all brands with logo, website and product count. Administrators upload logos, edit
 * the website, and add / delete brands; everyone can jump to a brand's products.
 */
export function BrandsPanel({ onShowProducts }: { onShowProducts: (vendor: string) => void }) {
  const { t } = useTranslation()
  const catalog = useTopology((s) => s.catalog)
  const brands = useTopology((s) => s.brands)
  const saveBrand = useTopology((s) => s.saveBrand)
  const removeBrand = useTopology((s) => s.removeBrand)
  const isAdmin = useAuth((s) => s.user?.is_admin ?? false)

  const [query, setQuery] = useState('')
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const [editing, setEditing] = useState<{ key: string; website: string } | null>(null)
  const [newName, setNewName] = useState('')
  const logoInput = useRef<HTMLInputElement>(null)
  const logoTarget = useRef<Entry | null>(null)

  const entries = useMemo<Entry[]>(() => {
    const counts = new Map<string, { name: string; count: number }>()
    for (const m of catalog) {
      if (m.vendor === 'Generic') continue
      const key = brandKey(m.vendor)
      const entry = counts.get(key) ?? { name: m.vendor, count: 0 }
      entry.count++
      counts.set(key, entry)
    }
    const list: Entry[] = brands.map((brand) => ({ name: brand.name, brand, count: counts.get(brandKey(brand.name))?.count ?? 0 }))
    for (const [key, { name, count }] of counts) if (!brands.some((b) => brandKey(b.name) === key)) list.push({ name, count })
    return list.sort((a, b) => a.name.localeCompare(b.name, 'tr'))
  }, [catalog, brands])

  const shown = entries.filter((e) => e.name.toLocaleLowerCase('tr').includes(query.trim().toLocaleLowerCase('tr')))

  function fail(err: unknown) {
    const errors = axios.isAxiosError(err) ? (err.response?.data?.errors as Record<string, string[]> | undefined) : undefined
    setMessage({ text: errors ? Object.values(errors).flat().join(' ') : t('brands.failed'), error: true })
  }

  /** The first change on a brand without a record also creates the record. */
  async function save(entry: Entry, patch: Partial<Omit<Brand, 'id'>>) {
    setMessage(null)
    try {
      await saveBrand({
        id: entry.brand?.id,
        name: entry.name,
        logo: entry.brand?.logo ?? null,
        website: entry.brand?.website ?? null,
        ...patch,
      })
      setMessage({ text: t('brands.saved', { name: entry.name }), error: false })
      return true
    } catch (err) {
      fail(err)
      return false
    }
  }

  async function uploadLogo(file: File | undefined) {
    const entry = logoTarget.current
    if (!file || !entry) return
    const body = new FormData()
    body.append('image', file)
    try {
      const { data } = await api.post<{ url: string }>('/uploads', body)
      await save(entry, { logo: data.url })
    } catch {
      setMessage({ text: t('images.failed'), error: true })
    } finally {
      if (logoInput.current) logoInput.current.value = ''
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault()
    const name = newName.trim()
    if (!name) return
    if (await save({ name, count: 0 }, {})) setNewName('')
  }

  async function remove(entry: Entry) {
    if (!entry.brand || !window.confirm(t('brands.confirmDelete', { name: entry.name }))) return
    try {
      await removeBrand(entry.brand.id)
      setMessage({ text: t('brands.deleted', { name: entry.name }), error: false })
    } catch (err) {
      fail(err)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('brands.search')}
            aria-label={t('brands.search')}
            className="h-8 pl-7"
          />
        </div>
        <span className="text-xs text-muted-foreground">{t('brands.count', { count: shown.length })}</span>
        {isAdmin && (
          <form onSubmit={add} className="flex gap-1.5 sm:ml-auto">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t('brands.newName')}
              aria-label={t('brands.newName')}
              maxLength={80}
              className="h-8 w-44"
            />
            <Button type="submit" size="sm" disabled={!newName.trim()}>
              <Plus />
              {t('brands.add')}
            </Button>
          </form>
        )}
      </div>
      {message && (
        <p role="status" className={cn('text-xs', message.error ? 'text-destructive' : 'text-muted-foreground')}>
          {message.text}
        </p>
      )}

      <input
        ref={logoInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={(e) => void uploadLogo(e.target.files?.[0])}
      />

      <div className="min-h-0 flex-1 overflow-y-auto">
        {shown.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">{t('brands.none')}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((entry) => {
              const key = brandKey(entry.name)
              const logo = entry.brand?.logo
              const website = entry.brand?.website
              return (
                <li key={key} className={cn('flex flex-col gap-2 rounded-lg border p-2.5', !entry.brand && 'border-dashed')}>
                  <div className="flex h-16 items-center justify-center rounded-md border bg-white p-2">
                    {logo ? (
                      <img src={logo} alt={entry.name} className="max-h-full max-w-full object-contain" />
                    ) : (
                      <span className="text-xl font-semibold tracking-wide text-neutral-400">{initials(entry.name)}</span>
                    )}
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-medium">{entry.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{t('brands.products', { count: entry.count })}</span>
                  </div>

                  {editing?.key === key ? (
                    <form
                      className="flex gap-1"
                      onSubmit={(e) => {
                        e.preventDefault()
                        void save(entry, { website: editing.website.trim() || null }).then((ok) => ok && setEditing(null))
                      }}
                    >
                      <Input
                        type="url"
                        autoFocus
                        value={editing.website}
                        onChange={(e) => setEditing({ key, website: e.target.value })}
                        placeholder="https://"
                        aria-label={t('brands.website')}
                        className="h-7 text-xs"
                      />
                      <Button type="submit" size="xs">
                        {t('brands.save')}
                      </Button>
                      <Button type="button" variant="ghost" size="icon-xs" aria-label={t('actions.cancel')} onClick={() => setEditing(null)}>
                        <X />
                      </Button>
                    </form>
                  ) : website ? (
                    <a href={website} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 truncate text-xs text-muted-foreground hover:underline">
                      <ExternalLink className="size-3 shrink-0" />
                      {website.replace(/^https?:\/\//, '')}
                    </a>
                  ) : (
                    <span className="text-xs text-muted-foreground">{entry.brand ? t('brands.noWebsite') : t('brands.unregistered')}</span>
                  )}

                  <div className="mt-auto flex flex-wrap items-center gap-0.5">
                    {entry.count > 0 && (
                      <Button variant="outline" size="xs" onClick={() => onShowProducts(entry.name)}>
                        <List />
                        {t('brands.showProducts')}
                      </Button>
                    )}
                    {isAdmin && (
                      <div className="ml-auto flex gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          title={t('brands.uploadLogo')}
                          aria-label={t('brands.uploadLogo')}
                          onClick={() => {
                            logoTarget.current = entry
                            logoInput.current?.click()
                          }}
                        >
                          <ImagePlus />
                        </Button>
                        {logo && (
                          <Button variant="ghost" size="icon-xs" title={t('brands.removeLogo')} aria-label={t('brands.removeLogo')} onClick={() => void save(entry, { logo: null })}>
                            <X />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          title={t('brands.editWebsite')}
                          aria-label={t('brands.editWebsite')}
                          onClick={() => setEditing({ key, website: website ?? '' })}
                        >
                          <Pencil />
                        </Button>
                        {entry.brand && (
                          <Button variant="ghost" size="icon-xs" title={t('brands.delete')} aria-label={t('brands.delete')} onClick={() => void remove(entry)}>
                            <Trash2 />
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <p className="text-[11px] text-muted-foreground">{t(isAdmin ? 'brands.hintAdmin' : 'brands.hintUser')}</p>
    </div>
  )
}
