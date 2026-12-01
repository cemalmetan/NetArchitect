import { ChevronDown, ChevronRight, Plus, Wand2 } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useTopology } from '@/stores/topology'
import {
  DEFAULT_PORTS,
  GROUP_COLORS,
  GROUP_PREFIX,
  ITEM_GROUPS,
  isNodeGroup,
  planSwitches,
} from '@/topology/types'
import type { ItemGroup, LocationNode } from '@/topology/types'

const fieldClass =
  'h-8 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

function AddLocation({ onAdd }: { onAdd: (name: string) => void }) {
  const { t } = useTranslation()
  const [name, setName] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    const value = name.trim()
    if (!value) return
    onAdd(value)
    setName('')
  }

  return (
    <form onSubmit={submit} className="flex gap-1.5">
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={t('location.namePlaceholder')}
        aria-label={t('location.add')}
      />
      <Button type="submit" size="icon" aria-label={t('location.add')} title={t('location.add')}>
        <Plus />
      </Button>
    </form>
  )
}

function AddDevices({ locationId }: { locationId: string }) {
  const { t } = useTranslation()
  const addInventory = useTopology((s) => s.addInventory)
  const [group, setGroup] = useState<ItemGroup>('camera')
  const [name, setName] = useState('')
  const [count, setCount] = useState('1')
  // Server, santral gibi cihazlar isteğe bağlı olarak portlu kutu olur; modem, switch vb. her zaman.
  const [asBox, setAsBox] = useState(false)
  const [lan, setLan] = useState('1')
  const [wan, setWan] = useState('0')

  const forced = isNodeGroup(group)
  const box = forced || asBox

  function changeGroup(next: ItemGroup) {
    setGroup(next)
    setLan(String(DEFAULT_PORTS[next].lan))
    setWan(String(DEFAULT_PORTS[next].wan))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    addInventory(
      locationId,
      group,
      name,
      Number(count),
      box ? { lan: Number(lan), wan: Number(wan) } : null,
    )
    setName('')
    setCount('1')
  }

  return (
    <form onSubmit={submit} className="space-y-1.5 rounded-md border p-2">
      <select
        value={group}
        onChange={(e) => changeGroup(e.target.value as ItemGroup)}
        aria-label={t('inventory.group')}
        className={cn(fieldClass, 'w-full')}
      >
        {ITEM_GROUPS.map((g) => (
          <option key={g} value={g}>
            {t(`group.${g}`)}
          </option>
        ))}
      </select>
      <div className="flex gap-1.5">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('inventory.namePlaceholder', { prefix: GROUP_PREFIX[group] })}
          aria-label={t('inventory.name')}
          className="h-8 min-w-0 flex-1"
        />
        <Input
          type="number"
          min={1}
          max={200}
          value={count}
          onChange={(e) => setCount(e.target.value)}
          aria-label={t('inventory.count')}
          title={t('inventory.count')}
          className="h-8 w-16 font-mono"
        />
      </div>
      {!forced && (
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={asBox} onChange={(e) => setAsBox(e.target.checked)} />
          {t('inventory.asBox')}
        </label>
      )}
      {box && (
        <div className="grid grid-cols-2 gap-1.5">
          <label className="space-y-0.5 text-[11px] text-muted-foreground">
            <span>{t('inventory.lanPorts')}</span>
            <Input
              type="number"
              min={0}
              max={96}
              value={lan}
              onChange={(e) => setLan(e.target.value)}
              className="h-8 font-mono"
            />
          </label>
          <label className="space-y-0.5 text-[11px] text-muted-foreground">
            <span>{t('inventory.wanPorts')}</span>
            <Input
              type="number"
              min={0}
              max={16}
              value={wan}
              onChange={(e) => setWan(e.target.value)}
              className="h-8 font-mono"
            />
          </label>
        </div>
      )}
      <Button type="submit" size="sm" variant="outline" className="w-full">
        <Plus />
        {t('inventory.add')}
      </Button>
      <p className="text-[11px] text-muted-foreground">
        {t(box ? 'inventory.hintNode' : 'inventory.hintItem')}
      </p>
    </form>
  )
}

function LocationDevices({ location }: { location: LocationNode }) {
  const { t } = useTranslation()
  const nodes = useTopology((s) => s.nodes)
  const allItems = useTopology((s) => s.items)
  const selectedItemId = useTopology((s) => s.selectedItemId)
  const { autoAssign, selectItem } = useTopology.getState()

  const boxes = nodes.filter((n) => n.parentId === location.id)
  const items = allItems.filter((i) => i.locationId === location.id)
  const pending = items.filter((i) => !i.nodeId).length

  // Mevcut switch'lerdeki boş portlar düşüldükten sonra eklenecek switch'ler.
  const used = new Set(allItems.filter((i) => i.nodeId).map((i) => `${i.nodeId}/${i.portId}`))
  const edges = useTopology.getState().edges
  for (const e of edges) {
    used.add(`${e.source}/${e.sourceHandle}`)
    used.add(`${e.target}/${e.targetHandle}`)
  }
  const free = boxes
    .filter((n) => n.data.kind === 'switch')
    .reduce(
      (sum, n) =>
        sum +
        n.data.ports.filter(
          (p) => p.kind === 'rj45' && p.mode !== 'trunk' && !used.has(`${n.id}/${p.id}`),
        ).length,
      0,
    )
  const plan = planSwitches(Math.max(0, pending - free))

  function selectBox(nodeId: string) {
    useTopology.setState((state) => ({
      selectedItemId: null,
      selectedPorts: null,
      locations: state.locations.map((l) => ({ ...l, selected: false })),
      nodes: state.nodes.map((n) => ({ ...n, selected: n.id === nodeId })),
      edges: state.edges.map((e) => ({ ...e, selected: false })),
    }))
  }

  function portLabel(nodeId: string | null, portId: string | null) {
    const node = nodes.find((n) => n.id === nodeId)
    const port = node?.data.ports.find((p) => p.id === portId)
    return node && port ? `${node.data.name} · ${port.name}` : null
  }

  return (
    <div className="space-y-2 pt-1">
      <AddDevices locationId={location.id} />

      {pending > 0 && (
        <div className="space-y-1">
          <Button size="sm" className="w-full" onClick={() => autoAssign(location.id)}>
            <Wand2 />
            {t('inventory.auto', { count: pending })}
          </Button>
          <p className="text-[11px] text-muted-foreground">
            {plan.length
              ? t('inventory.autoPlan', { sizes: plan.map((s) => `${s}`).join(' + ') })
              : t('inventory.autoFits')}
          </p>
        </div>
      )}

      {boxes.length + items.length === 0 && (
        <p className="text-xs text-muted-foreground">{t('inventory.empty')}</p>
      )}

      {boxes.length > 0 && (
        <ul className="space-y-0.5">
          {boxes.map((node) => (
            <li key={node.id}>
              <button
                type="button"
                onClick={() => selectBox(node.id)}
                className={cn(
                  'flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-sm hover:bg-accent',
                  node.selected && 'bg-accent',
                )}
              >
                <span className="font-mono font-medium">{node.data.name}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {t(`kind.${node.data.kind}`)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {ITEM_GROUPS.map((group) => {
        const rows = items.filter((i) => i.group === group)
        if (rows.length === 0) return null
        return (
          <section key={group}>
            <h4 className="flex items-center gap-1.5 text-xs font-semibold">
              <span className="size-2.5 rounded-sm" style={{ background: GROUP_COLORS[group] }} />
              {t(`group.${group}`)}
              <span className="font-mono font-normal text-muted-foreground">×{rows.length}</span>
            </h4>
            <ul className="space-y-0.5">
              {rows.map((item) => {
                const port = portLabel(item.nodeId, item.portId)
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => selectItem(item.id)}
                      className={cn(
                        'flex w-full items-baseline gap-2 rounded px-1.5 py-1 text-left text-sm hover:bg-accent',
                        item.id === selectedItemId && 'bg-accent',
                      )}
                    >
                      <span className="min-w-0 truncate font-mono">{item.name}</span>
                      <span
                        className={cn(
                          'ml-auto shrink-0 font-mono text-[11px]',
                          port ? 'text-muted-foreground' : 'text-destructive',
                        )}
                      >
                        {port ?? t('inventory.unassigned')}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

/** Sol panel: lokasyonlar ve her lokasyondaki cihaz listesi. */
export function Locations({ onAddLocation }: { onAddLocation: (name: string) => void }) {
  const { t } = useTranslation()
  const locations = useTopology((s) => s.locations)
  const activeId = useTopology((s) => s.activeLocationId)
  const itemCounts = useTopology((s) => s.items)
  const setActive = useTopology((s) => s.setActiveLocation)

  return (
    <div className="flex h-full flex-col gap-2">
      <AddLocation onAdd={onAddLocation} />
      {locations.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('location.empty')}</p>
      )}
      <div className="-mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto px-1">
        {locations.map((location) => {
          const open = location.id === activeId
          const count = itemCounts.filter((i) => i.locationId === location.id).length
          return (
            <section key={location.id} className="rounded-md border bg-background">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setActive(open ? null : location.id)}
                className="flex w-full items-center gap-1.5 px-2 py-1.5 text-left text-sm font-semibold"
              >
                {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                <span className="min-w-0 flex-1 truncate">{location.data.name}</span>
                {count > 0 && (
                  <span className="font-mono text-xs font-normal text-muted-foreground">{count}</span>
                )}
              </button>
              {open && (
                <div className="border-t px-2 pb-2">
                  <LocationDevices location={location} />
                </div>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}
