import { BookOpen } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BrandLogo } from '@/components/Brands'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTopology } from '@/stores/topology'
import { useUi } from '@/stores/ui'
import { CATALOG_SECTIONS, portSummary } from '@/topology/types'
import type { DeviceKind, DeviceModel } from '@/topology/types'

export const MODEL_MIME = 'application/x-netarchitect-model'

/** Catalog search: every word must appear in the brand, model or description (e.g. "cisco 24p"). */
function matchesQuery(model: DeviceModel, query: string): boolean {
  const text = `${model.vendor} ${model.model} ${model.description ?? ''}`.toLocaleLowerCase('tr')
  return query
    .toLocaleLowerCase('tr')
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => text.includes(word))
}

export function Catalog({ onAdd }: { onAdd: (model: DeviceModel) => void }) {
  const { t } = useTranslation()
  const catalog = useTopology((s) => s.catalog)
  const [query, setQuery] = useState('')
  const [section, setSection] = useState<DeviceKind | ''>('')

  const matches = catalog
    .filter((m) => (section === '' || m.kind === section) && matchesQuery(m, query))
    .sort((a, b) => a.vendor.localeCompare(b.vendor, 'tr') || a.model.localeCompare(b.model, 'tr', { numeric: true }))

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{t('catalog.title')}</h2>
        <Button
          variant="outline"
          size="xs"
          onClick={() => useUi.getState().open({ type: 'catalog', kind: section || undefined })}
        >
          <BookOpen />
          {t('catalog.manage')}
        </Button>
      </div>
      <Input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('catalog.searchHint')}
        aria-label={t('catalog.search')}
      />
      <select
        value={section}
        onChange={(e) => setSection(e.target.value as DeviceKind | '')}
        aria-label={t('catalog.sections')}
        className="h-8 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <option value="">{t('catalog.all')}</option>
        {CATALOG_SECTIONS.map((kind) => (
          <option key={kind} value={kind}>
            {t(`kind.${kind}`)}
          </option>
        ))}
      </select>
      <p className="text-xs text-muted-foreground">{t('catalog.hint')}</p>

      <div className="-mx-1 min-h-0 flex-1 space-y-3 overflow-y-auto px-1">
        {matches.length === 0 && <p className="text-sm text-muted-foreground">{t('catalog.none')}</p>}
        {CATALOG_SECTIONS.map((kind) => {
          const models = matches.filter((m) => m.kind === kind)
          if (models.length === 0) return null
          return (
            <section key={kind}>
              <h3 className="mb-1 text-xs font-semibold">
                {t(`kind.${kind}`)} <span className="font-normal text-muted-foreground">({models.length})</span>
              </h3>
              <ul className="space-y-1">
                {models.map((model) => (
                  <li key={model.id}>
                    {/* Not a <button>: Firefox does not start a drag on button elements. */}
                    <div
                      role="button"
                      tabIndex={0}
                      draggable
                      title={model.description ?? undefined}
                      onDragStart={(event) => {
                        event.dataTransfer.setData(MODEL_MIME, String(model.id))
                        event.dataTransfer.effectAllowed = 'copy'
                      }}
                      onClick={() => onAdd(model)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          onAdd(model)
                        }
                      }}
                      className="w-full cursor-grab select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none rounded-md border bg-background px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground active:cursor-grabbing"
                    >
                      <span className="block truncate font-medium">
                        <BrandLogo vendor={model.vendor} className="mr-1.5 -mt-0.5 h-3.5 max-w-12 align-middle" />
                        {model.vendor === 'Generic' ? '' : `${model.vendor} `}
                        {model.model}
                        {model.user_id !== null && (
                          <span className="ml-1 rounded bg-primary/10 px-1 text-[10px] font-normal text-primary">
                            {t('catalog.mine')}
                          </span>
                        )}
                      </span>
                      <span className="block truncate font-mono text-[11px] text-muted-foreground">
                        {portSummary(model.ports)}
                        {model.poe_budget ? ` · ${model.poe_budget} W` : ''}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}
