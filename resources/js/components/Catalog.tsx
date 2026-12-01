import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'
import { useTopology } from '@/stores/topology'
import { DEVICE_KINDS } from '@/topology/types'
import type { DeviceModel } from '@/topology/types'

export const MODEL_MIME = 'application/x-netarchitect-model'

export function Catalog({ onAdd }: { onAdd: (model: DeviceModel) => void }) {
  const { t } = useTranslation()
  const catalog = useTopology((s) => s.catalog)
  const [query, setQuery] = useState('')

  const needle = query.trim().toLowerCase()
  const matches = catalog.filter((m) => `${m.vendor} ${m.model}`.toLowerCase().includes(needle))

  return (
    <div className="flex h-full flex-col gap-2">
      <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {t('catalog.title')}
      </h2>
      <Input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('catalog.search')}
        aria-label={t('catalog.search')}
      />
      <p className="text-xs text-muted-foreground">{t('catalog.hint')}</p>

      <div className="-mx-1 min-h-0 flex-1 space-y-3 overflow-y-auto px-1">
        {matches.length === 0 && <p className="text-sm text-muted-foreground">{t('catalog.none')}</p>}
        {DEVICE_KINDS.map((kind) => {
          const models = matches.filter((m) => m.kind === kind)
          if (models.length === 0) return null
          return (
            <section key={kind}>
              <h3 className="mb-1 text-xs font-semibold">{t(`kind.${kind}`)}</h3>
              <ul className="space-y-1">
                {models.map((model) => (
                  <li key={model.id}>
                    {/* <button> değil: Firefox, button öğelerinde sürüklemeyi başlatmaz. */}
                    <div
                      role="button"
                      tabIndex={0}
                      draggable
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
                      <span className="block truncate font-medium">{model.model}</span>
                      <span className="block text-xs text-muted-foreground">
                        {model.vendor} ·{' '}
                        {t('catalog.ports', {
                          count: model.ports.reduce((sum, g) => sum + g.count, 0),
                        })}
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
