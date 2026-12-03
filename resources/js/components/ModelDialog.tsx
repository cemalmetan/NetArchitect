import { ArrowRight, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BrandLogo } from '@/components/Brands'
import { Modal } from '@/components/Modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useTopology } from '@/stores/topology'
import { planModelChange } from '@/topology/modelChange'
import { CATALOG_SECTIONS, portSummary } from '@/topology/types'
import type { DeviceKind } from '@/topology/types'

const selectClass =
  'rounded-md border bg-background px-2 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

/**
 * Replaces the model of a device on the canvas with another product from the catalog. For the selected
 * product, which links will be kept and which will be removed is shown before applying.
 */
export function ModelDialog({ nodeId, onClose }: { nodeId: string; onClose: () => void }) {
  const { t } = useTranslation()
  const node = useTopology((s) => s.nodes.find((n) => n.id === nodeId))
  const catalog = useTopology((s) => s.catalog)
  const edges = useTopology((s) => s.edges)
  const items = useTopology((s) => s.items)
  const [section, setSection] = useState<DeviceKind | 'all'>(node?.data.kind ?? 'all')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<number | null>(null)
  const [ports, setPorts] = useState(true)

  const list = useMemo(() => {
    const words = query.toLocaleLowerCase('tr').split(/\s+/).filter(Boolean)
    return catalog
      .filter((m) => section === 'all' || m.kind === section)
      .filter((m) => {
        const text = `${m.vendor} ${m.model} ${m.description ?? ''}`.toLocaleLowerCase('tr')
        return words.every((w) => text.includes(w))
      })
      .sort((a, b) => a.vendor.localeCompare(b.vendor) || a.model.localeCompare(b.model, undefined, { numeric: true }))
  }, [catalog, section, query])

  const product = catalog.find((m) => m.id === selected) ?? null
  const plan = useMemo(
    () => (node && product ? planModelChange(nodeId, node.data.ports, product, edges, items) : null),
    [node, product, nodeId, edges, items],
  )

  if (!node) return null
  const { data } = node
  const current = [data.vendor, data.model].filter(Boolean).join(' ') || t('modelChange.none')
  const lost = plan ? plan.lostEdges.length + plan.lostItems.length : 0

  const apply = () => {
    if (!product) return
    useTopology.getState().changeModel(nodeId, product, ports)
    onClose()
  }

  return (
    <Modal title={`${t('modelChange.title')} · ${data.name}`} onClose={onClose} className="max-w-3xl">
      <div className="space-y-3">
        <p className="text-sm">
          <span className="text-muted-foreground">{t('modelChange.current')}: </span>
          <span className="font-medium">{current}</span>
          <span className="text-muted-foreground"> · {t('modelChange.portCount', { count: data.ports.length })}</span>
        </p>

        <div className="flex flex-wrap gap-2">
          <select
            value={section}
            onChange={(e) => setSection(e.target.value as DeviceKind | 'all')}
            className={selectClass}
            aria-label={t('modelChange.kind')}
          >
            <option value="all">{t('catalog.all')}</option>
            {CATALOG_SECTIONS.map((k) => (
              <option key={k} value={k}>
                {t(`kind.${k}`)}
              </option>
            ))}
          </select>
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('catalog.searchHint')}
            aria-label={t('catalog.search')}
            className="min-w-48 flex-1"
            autoFocus
          />
        </div>

        <div className="max-h-72 overflow-y-auto rounded-md border" role="listbox" aria-label={t('modelChange.products')}>
          {list.length === 0 && <p className="p-3 text-sm text-muted-foreground">{t('modelChange.empty')}</p>}
          {list.map((m) => (
            <button
              key={m.id}
              type="button"
              role="option"
              aria-selected={m.id === selected}
              onClick={() => setSelected(m.id)}
              className={cn(
                'flex w-full items-center gap-2 border-b px-2 py-1.5 text-left text-sm last:border-b-0 hover:bg-muted',
                m.id === selected && 'bg-primary/10 hover:bg-primary/15',
              )}
            >
              <span className="flex w-16 shrink-0 justify-center">
                <BrandLogo vendor={m.vendor} className="h-4 max-w-16" />
              </span>
              <span className="min-w-0 flex-1 truncate">
                <span className="text-muted-foreground">{m.vendor}</span> <span className="font-medium">{m.model}</span>
              </span>
              <span className="hidden shrink-0 font-mono text-xs text-muted-foreground sm:inline">{portSummary(m.ports)}</span>
            </button>
          ))}
        </div>

        {product && plan && (
          <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-sm">
            <p className="flex flex-wrap items-center gap-1.5 font-medium">
              {current}
              <ArrowRight className="size-4 text-muted-foreground" />
              {product.vendor} {product.model}
            </p>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={ports} onChange={(e) => setPorts(e.target.checked)} />
              {t('modelChange.replacePorts')}
            </label>
            {ports ? (
              <>
                <p className="text-muted-foreground">
                  {t('modelChange.portChange', { from: data.ports.length, to: plan.ports.length })}{' '}
                  {t('modelChange.kept', { count: plan.keptLinks })}
                </p>
                {plan.dropped.length > 0 && (
                  <p className="text-muted-foreground">
                    {t('modelChange.dropped')}: <span className="font-mono">{plan.dropped.map((p) => p.name).join(', ')}</span>
                  </p>
                )}
                {lost > 0 && (
                  <div className="flex gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 p-2 text-amber-900 dark:text-amber-200">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                    <div>
                      <p>{t('modelChange.lost', { edges: plan.lostEdges.length, items: plan.lostItems.length })}</p>
                      <ul className="mt-1 list-disc pl-4 text-xs">
                        {plan.lostEdges.map((e) => (
                          <li key={e.id}>{describeEdge(e, nodeId)}</li>
                        ))}
                        {plan.lostItems.map((i) => (
                          <li key={i.id}>{i.name}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p className="text-muted-foreground">{t('modelChange.keepPorts')}</p>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button onClick={apply} disabled={!product}>
            {t('modelChange.apply')}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

/** Describes the link to be removed as "port → remote device". */
function describeEdge(edge: { source: string; target: string; sourceHandle?: string | null; targetHandle?: string | null }, nodeId: string) {
  const { nodes } = useTopology.getState()
  const mine = edge.source === nodeId ? edge.sourceHandle : edge.targetHandle
  const otherId = edge.source === nodeId ? edge.target : edge.source
  const self = nodes.find((n) => n.id === nodeId)
  const other = nodes.find((n) => n.id === otherId)
  const port = self?.data.ports.find((p) => p.id === mine)?.name ?? mine
  return `${port ?? '?'} → ${other?.data.name ?? otherId}`
}
