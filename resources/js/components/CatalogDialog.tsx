import axios from 'axios'
import { ExternalLink, ImagePlus, Pencil, Plus, Search, Tags, Trash2, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { BrandLogo, BrandsPanel } from '@/components/Brands'
import { Modal } from '@/components/Modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useAuth } from '@/stores/auth'
import { useTopology } from '@/stores/topology'
import { CATALOG_SECTIONS, DEVICE_KINDS, PORT_SPEEDS, brandKey, expandPorts, findBrand, portSummary } from '@/topology/types'
import type { DeviceKind, DeviceModel, PortGroup, PortKind, PortSpeed } from '@/topology/types'

const selectClass =
  'h-8 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

const SECTIONS = CATALOG_SECTIONS
const PORT_KINDS: PortKind[] = ['rj45', 'sfp', 'sfp+', 'wan']

type Source = 'all' | 'master' | 'mine'
/** Product sections in the left menu, with brands at the bottom. */
type Section = DeviceKind | 'all' | 'brands'

/** The product being edited in the form. */
interface Draft {
  id?: number
  kind: DeviceKind
  vendor: string
  model: string
  description: string
  ports: PortGroup[]
  poe_budget: string
  datasheet_url: string
  image: string | null
  shared: boolean
}

const emptyDraft = (kind: DeviceKind): Draft => ({
  kind,
  vendor: '',
  model: '',
  description: '',
  ports: [{ prefix: kind === 'switch' ? '' : 'ETH', count: kind === 'switch' ? 24 : 1, kind: 'rj45', speed: '1G' }],
  poe_budget: '',
  datasheet_url: '',
  image: null,
  shared: false,
})

const toDraft = (m: DeviceModel): Draft => ({
  id: m.id,
  kind: m.kind,
  vendor: m.vendor,
  model: m.model,
  description: m.description ?? '',
  ports: m.ports.map((p) => ({ ...p })),
  poe_budget: m.poe_budget === null ? '' : String(m.poe_budget),
  datasheet_url: m.datasheet_url ?? '',
  image: m.image,
  shared: m.user_id === null,
})

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block space-y-1 text-xs text-muted-foreground', className)}>
      <span>{label}</span>
      {children}
    </label>
  )
}

/** Port group editor: each row is consecutive ports of the same type (e.g. 24 copper PoE). */
function PortGroups({ groups, onChange }: { groups: PortGroup[]; onChange: (groups: PortGroup[]) => void }) {
  const { t } = useTranslation()
  const set = (index: number, patch: Partial<PortGroup>) =>
    onChange(groups.map((g, i) => (i === index ? { ...g, ...patch } : g)))

  // Preview: the port names that will be created (the first and last few).
  const names = expandPorts(groups).map((p) => p.name)
  const preview = names.length > 10 ? [...names.slice(0, 6), '…', ...names.slice(-3)] : names

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-[4rem_8rem_5.5rem_3rem_5rem_4rem_1.75rem] gap-1.5 text-[11px] text-muted-foreground">
        <span>{t('catalog.form.count')}</span>
        <span>{t('catalog.form.type')}</span>
        <span>{t('port.speed')}</span>
        <span>PoE</span>
        <span>{t('catalog.form.prefix')}</span>
        <span>{t('catalog.form.start')}</span>
        <span />
      </div>
      {groups.map((group, index) => (
        <div key={index} className="grid grid-cols-[4rem_8rem_5.5rem_3rem_5rem_4rem_1.75rem] items-center gap-1.5">
          <Input
            type="number"
            min={1}
            max={96}
            value={group.count}
            onChange={(e) => set(index, { count: Math.max(1, Math.min(96, Number(e.target.value) || 1)) })}
            aria-label={t('catalog.form.count')}
            className="h-8 font-mono"
          />
          <select
            value={group.kind}
            onChange={(e) => set(index, { kind: e.target.value as PortKind })}
            aria-label={t('catalog.form.type')}
            className={selectClass}
          >
            {PORT_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`catalog.portKind.${k}`)}
              </option>
            ))}
          </select>
          <select
            value={group.speed ?? ''}
            onChange={(e) => set(index, { speed: (e.target.value || undefined) as PortSpeed | undefined })}
            aria-label={t('port.speed')}
            className={cn(selectClass, 'font-mono')}
          >
            <option value="">—</option>
            {PORT_SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            type="checkbox"
            checked={Boolean(group.poe)}
            onChange={(e) => set(index, { poe: e.target.checked || undefined })}
            aria-label="PoE"
            className="size-4 justify-self-center"
          />
          <Input
            value={group.prefix ?? ''}
            onChange={(e) => set(index, { prefix: e.target.value })}
            placeholder="LAN"
            aria-label={t('catalog.form.prefix')}
            className="h-8 font-mono"
          />
          <Input
            type="number"
            min={0}
            max={999}
            value={group.start ?? ''}
            placeholder="1"
            onChange={(e) => set(index, { start: e.target.value === '' ? undefined : Number(e.target.value) })}
            aria-label={t('catalog.form.start')}
            className="h-8 font-mono"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={groups.length === 1}
            aria-label={t('workflow.delete')}
            title={t('workflow.delete')}
            onClick={() => onChange(groups.filter((_, i) => i !== index))}
          >
            <X />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="xs"
        onClick={() => {
          // A new group is numbered continuing from the previous one (e.g. 24 copper → SFP25).
          const total = groups.reduce((sum, g) => sum + g.count, 0)
          onChange([...groups, { prefix: 'SFP', count: 2, kind: 'sfp', speed: '1G', start: total + 1 }])
        }}
      >
        <Plus />
        {t('catalog.form.addGroup')}
      </Button>
      <p className="font-mono text-[11px] text-muted-foreground">
        {t('catalog.form.preview', { count: names.length })}: {preview.join(', ')}
      </p>
    </div>
  )
}

function ProductForm({
  initial,
  vendors,
  onDone,
}: {
  initial: Draft
  vendors: string[]
  onDone: (saved: DeviceModel | null) => void
}) {
  const { t } = useTranslation()
  const isAdmin = useAuth((s) => s.user?.is_admin ?? false)
  const saveProduct = useTopology((s) => s.saveProduct)
  const [draft, setDraft] = useState<Draft>(initial)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const imageInput = useRef<HTMLInputElement>(null)
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))

  async function uploadImage(file: File | undefined) {
    if (!file) return
    const body = new FormData()
    body.append('image', file)
    try {
      const { data } = await api.post<{ url: string }>('/uploads', body)
      set({ image: data.url })
    } catch {
      setError(t('images.failed'))
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const saved = await saveProduct(
        {
          id: draft.id,
          kind: draft.kind,
          vendor: draft.vendor.trim(),
          model: draft.model.trim(),
          description: draft.description.trim() || null,
          ports: draft.ports.map((p) => ({ ...p, prefix: p.prefix ?? '' })),
          poe_budget: draft.poe_budget === '' ? null : Number(draft.poe_budget),
          datasheet_url: draft.datasheet_url.trim() || null,
          image: draft.image,
        },
        draft.shared,
      )
      onDone(saved)
    } catch (err) {
      const errors = axios.isAxiosError(err) ? err.response?.data?.errors : null
      setError(
        axios.isAxiosError(err) && err.response?.status === 403
          ? t('catalog.form.forbidden')
          : errors
            ? Object.values(errors).flat().join(' ')
            : t('catalog.form.failed'),
      )
    } finally {
      setBusy(false)
    }
  }

  const editingShared = draft.id !== undefined && draft.shared

  return (
    <form onSubmit={submit} className="space-y-3">
      <h3 className="text-sm font-semibold">
        {draft.id ? t('catalog.form.edit') : t('catalog.form.new')}
        {editingShared && <span className="ml-2 text-xs font-normal text-muted-foreground">({t('catalog.master')})</span>}
      </h3>
      <div className="grid gap-2 sm:grid-cols-3">
        <Field label={t('catalog.form.section')}>
          <select value={draft.kind} onChange={(e) => set({ kind: e.target.value as DeviceKind })} className={cn(selectClass, 'w-full')}>
            {SECTIONS.map((k) => (
              <option key={k} value={k}>
                {t(`kind.${k}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('device.vendor')}>
          <Input required list="catalog-vendors" value={draft.vendor} onChange={(e) => set({ vendor: e.target.value })} className="h-8" />
          <datalist id="catalog-vendors">
            {vendors.map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
        </Field>
        <Field label={t('device.model')}>
          <Input required value={draft.model} onChange={(e) => set({ model: e.target.value })} className="h-8" />
        </Field>
      </div>
      <Field label={t('catalog.form.description')}>
        <Input value={draft.description} onChange={(e) => set({ description: e.target.value })} className="h-8" />
      </Field>

      <div className="space-y-1">
        <span className="text-xs text-muted-foreground">{t('catalog.form.ports')}</span>
        <PortGroups groups={draft.ports} onChange={(ports) => set({ ports })} />
      </div>

      <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
        <Field label={t('catalog.form.poeBudget')}>
          <Input
            type="number"
            min={0}
            max={10000}
            value={draft.poe_budget}
            onChange={(e) => set({ poe_budget: e.target.value })}
            placeholder="W"
            className="h-8 font-mono"
          />
        </Field>
        <Field label={t('catalog.form.datasheet')}>
          <Input
            type="url"
            value={draft.datasheet_url}
            onChange={(e) => set({ datasheet_url: e.target.value })}
            placeholder="https://"
            className="h-8"
          />
        </Field>
      </div>

      <div className="flex items-center gap-3">
        {draft.image ? (
          <div className="relative">
            <img src={draft.image} alt="" className="size-16 rounded-md border object-contain" />
            <Button
              type="button"
              variant="destructive"
              size="icon-xs"
              className="absolute -top-1.5 -right-1.5"
              aria-label={t('images.remove')}
              onClick={() => set({ image: null })}
            >
              <X />
            </Button>
          </div>
        ) : null}
        <input ref={imageInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => void uploadImage(e.target.files?.[0])} />
        <Button type="button" variant="outline" size="sm" onClick={() => imageInput.current?.click()}>
          <ImagePlus />
          {t('catalog.form.image')}
        </Button>
      </div>

      {isAdmin && draft.id === undefined && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={draft.shared} onChange={(e) => set({ shared: e.target.checked })} />
          {t('catalog.form.shared')}
        </label>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy}>
          {t('catalog.form.save')}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => onDone(null)}>
          {t('actions.cancel')}
        </Button>
      </div>
    </form>
  )
}

/**
 * Product catalog: the main list and the user's own products by section (switch, camera, WiFi…),
 * search by brand / model, and adding and editing products.
 */
export function CatalogDialog({ kind, onClose }: { kind?: string; onClose: () => void }) {
  const { t } = useTranslation()
  const catalog = useTopology((s) => s.catalog)
  const removeProduct = useTopology((s) => s.removeProduct)
  const userId = useAuth((s) => s.user?.id)
  const isAdmin = useAuth((s) => s.user?.is_admin ?? false)

  const brands = useTopology((s) => s.brands)
  const [section, setSection] = useState<Section>(
    kind === 'brands' ? 'brands' : (DEVICE_KINDS as readonly string[]).includes(kind ?? '') ? (kind as DeviceKind) : 'all',
  )
  const [query, setQuery] = useState('')
  /** Brand filter (brand name; all when empty). */
  const [brand, setBrand] = useState('')
  const [source, setSource] = useState<Source>('all')
  const [editing, setEditing] = useState<Draft | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const vendors = useMemo(() => [...new Set(catalog.map((m) => m.vendor))].sort((a, b) => a.localeCompare(b, 'tr')), [catalog])
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const m of catalog) map.set(m.kind, (map.get(m.kind) ?? 0) + 1)
    return map
  }, [catalog])

  // Search: every word must appear in the brand, model or description (e.g. "cisco 24p").
  const words = query.toLocaleLowerCase('tr').split(/\s+/).filter(Boolean)
  const rows = catalog
    .filter((m) => section === 'all' || section === 'brands' || m.kind === section)
    .filter((m) => brand === '' || brandKey(m.vendor) === brandKey(brand))
    .filter((m) => source === 'all' || (source === 'master' ? m.user_id === null : m.user_id !== null))
    .filter((m) => {
      const text = `${m.vendor} ${m.model} ${m.description ?? ''}`.toLocaleLowerCase('tr')
      return words.every((w) => text.includes(w))
    })
    .sort(
      (a, b) =>
        a.vendor.localeCompare(b.vendor, 'tr') || a.model.localeCompare(b.model, 'tr', { numeric: true }),
    )

  const canEdit = (m: DeviceModel) => (m.user_id === null ? isAdmin : m.user_id === userId)

  async function remove(m: DeviceModel) {
    if (!window.confirm(t('catalog.confirmDelete', { name: `${m.vendor} ${m.model}` }))) return
    try {
      await removeProduct(m.id)
      setMessage(t('catalog.deleted', { name: `${m.vendor} ${m.model}` }))
    } catch {
      setMessage(t('catalog.form.failed'))
    }
  }

  return (
    <Modal title={t('catalog.title')} onClose={onClose} className="max-w-[min(96vw,1200px)]">
      <div className="flex h-[70vh] gap-4">
        {/* Sections */}
        <nav className="hidden w-44 shrink-0 space-y-0.5 overflow-y-auto sm:block" aria-label={t('catalog.sections')}>
          {(['all', ...SECTIONS] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setSection(k)}
              className={cn(
                'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent',
                section === k && 'bg-accent font-medium',
              )}
            >
              <span>{k === 'all' ? t('catalog.all') : t(`kind.${k}`)}</span>
              <span className="font-mono text-xs text-muted-foreground">
                {k === 'all' ? catalog.length : (counts.get(k) ?? 0)}
              </span>
            </button>
          ))}
          <div className="my-1.5 border-t" />
          <button
            type="button"
            onClick={() => setSection('brands')}
            className={cn(
              'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent',
              section === 'brands' && 'bg-accent font-medium',
            )}
          >
            <span className="inline-flex items-center gap-1.5">
              <Tags className="size-3.5" />
              {t('brands.title')}
            </span>
            <span className="font-mono text-xs text-muted-foreground">{brands.length}</span>
          </button>
        </nav>

        <div className="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto">
          {editing ? (
            <ProductForm
              initial={editing}
              vendors={vendors}
              onDone={(saved) => {
                setEditing(null)
                if (saved) {
                  // Make the saved product visible in the list: clear the search, switch to the product's section.
                  setQuery('')
                  setBrand('')
                  setSection(saved.kind)
                  setMessage(t('catalog.saved', { name: `${saved.vendor} ${saved.model}` }))
                }
              }}
            />
          ) : section === 'brands' ? (
            <>
              <select
                value={section}
                onChange={(e) => setSection(e.target.value as Section)}
                aria-label={t('catalog.sections')}
                className={cn(selectClass, 'sm:hidden')}
              >
                <option value="all">{t('catalog.all')}</option>
                {SECTIONS.map((k) => (
                  <option key={k} value={k}>
                    {t(`kind.${k}`)}
                  </option>
                ))}
                <option value="brands">{t('brands.title')}</option>
              </select>
              <BrandsPanel
                onShowProducts={(vendor) => {
                  setBrand(vendor)
                  setQuery('')
                  setSection('all')
                }}
              />
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {/* A dropdown instead of the section list on narrow screens. */}
                <select
                  value={section}
                  onChange={(e) => setSection(e.target.value as Section)}
                  aria-label={t('catalog.sections')}
                  className={cn(selectClass, 'sm:hidden')}
                >
                  <option value="all">{t('catalog.all')}</option>
                  {SECTIONS.map((k) => (
                    <option key={k} value={k}>
                      {t(`kind.${k}`)}
                    </option>
                  ))}
                  <option value="brands">{t('brands.title')}</option>
                </select>
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('catalog.searchHint')}
                    aria-label={t('catalog.search')}
                    className="h-8 pl-7"
                  />
                </div>
                <select value={brand} onChange={(e) => setBrand(e.target.value)} className={cn(selectClass, 'max-w-40')} aria-label={t('brands.filter')}>
                  <option value="">{t('brands.all')}</option>
                  {vendors
                    .filter((v) => v !== 'Generic')
                    .map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                </select>
                <select value={source} onChange={(e) => setSource(e.target.value as Source)} className={selectClass} aria-label={t('catalog.source')}>
                  <option value="all">{t('catalog.sourceAll')}</option>
                  <option value="master">{t('catalog.master')}</option>
                  <option value="mine">{t('catalog.mine')}</option>
                </select>
                <span className="text-xs text-muted-foreground">{t('catalog.count', { count: rows.length })}</span>
                <Button size="sm" className="ml-auto" onClick={() => setEditing(emptyDraft(section === 'all' ? 'switch' : section))}>
                  <Plus />
                  {t('catalog.add')}
                </Button>
              </div>
              {message && <p role="status" className="text-xs text-muted-foreground">{message}</p>}

              <div className="min-h-0 flex-1 overflow-auto rounded-md border">
                {rows.length === 0 ? (
                  <p className="p-6 text-center text-sm text-muted-foreground">{t('catalog.none')}</p>
                ) : (
                  <table className="w-full border-collapse text-sm">
                    <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
                      <tr className="border-b">
                        <th className="hidden w-12 px-2 py-1.5 sm:table-cell" />
                        <th className="px-2 py-1.5">{t('device.vendor')} / {t('device.model')}</th>
                        <th className="hidden px-2 py-1.5 md:table-cell">{t('catalog.form.section')}</th>
                        <th className="px-2 py-1.5">{t('catalog.form.ports')}</th>
                        <th className="hidden px-2 py-1.5 md:table-cell">PoE</th>
                        <th className="px-2 py-1.5">{t('catalog.source')}</th>
                        <th className="w-24 px-2 py-1.5" />
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((m) => (
                        <tr key={m.id} className="border-b align-top last:border-b-0 hover:bg-muted/40">
                          <td className="hidden px-2 py-1.5 sm:table-cell">
                            {m.image ? (
                              <img src={m.image} alt="" loading="lazy" className="size-9 rounded border object-contain" />
                            ) : findBrand(brands, m.vendor)?.logo ? (
                              <div className="flex size-9 items-center justify-center rounded border bg-white p-0.5">
                                <BrandLogo vendor={m.vendor} className="max-h-full max-w-full" />
                              </div>
                            ) : (
                              <div className="size-9 rounded border bg-muted" />
                            )}
                          </td>
                          <td className="px-2 py-1.5">
                            <div className="font-medium">
                              {m.vendor === 'Generic' ? t('catalog.generic') : m.vendor}{' '}
                              <span className="font-mono">{m.model}</span>
                            </div>
                            {m.description && <div className="text-xs text-muted-foreground">{m.description}</div>}
                          </td>
                          <td className="hidden px-2 py-1.5 text-xs whitespace-nowrap md:table-cell">{t(`kind.${m.kind}`)}</td>
                          <td className="px-2 py-1.5 font-mono text-xs">{portSummary(m.ports)}</td>
                          <td className="hidden px-2 py-1.5 font-mono text-xs whitespace-nowrap md:table-cell">
                            {m.poe_budget ? `${m.poe_budget} W` : ''}
                          </td>
                          <td className="px-2 py-1.5 text-xs whitespace-nowrap">
                            <span
                              className={cn(
                                'rounded px-1.5 py-0.5',
                                m.user_id === null ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary',
                              )}
                            >
                              {m.user_id === null ? t('catalog.master') : t('catalog.mine')}
                            </span>
                          </td>
                          <td className="px-2 py-1.5">
                            <div className="flex justify-end gap-0.5">
                              {m.datasheet_url && (
                                <a
                                  href={m.datasheet_url}
                                  target="_blank"
                                  rel="noreferrer noopener"
                                  className="inline-flex size-6 items-center justify-center rounded hover:bg-accent"
                                  title={t('catalog.form.datasheet')}
                                  aria-label={t('catalog.form.datasheet')}
                                >
                                  <ExternalLink className="size-3.5" />
                                </a>
                              )}
                              {canEdit(m) && (
                                <>
                                  <Button variant="ghost" size="icon-xs" aria-label={t('inventory.edit')} title={t('inventory.edit')} onClick={() => setEditing(toDraft(m))}>
                                    <Pencil />
                                  </Button>
                                  <Button variant="ghost" size="icon-xs" aria-label={t('workflow.delete')} title={t('workflow.delete')} onClick={() => void remove(m)}>
                                    <Trash2 />
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">{t(isAdmin ? 'catalog.hintAdmin' : 'catalog.hintUser')}</p>
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}
