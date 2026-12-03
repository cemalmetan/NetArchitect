import { CopyPlus, FileText, ListChecks, MonitorSmartphone, Pencil, Plus, Replace, Tags, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { DeviceColorPicker } from '@/components/DeviceColorPicker'
import { ImageList } from '@/components/ImageList'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { duplicateSelection } from '@/lib/editActions'
import { cn } from '@/lib/utils'
import { useTopology } from '@/stores/topology'
import { useUi } from '@/stores/ui'
import {
  CLIENT_GROUPS,
  GROUP_COLORS,
  LINK_TYPES,
  PORT_SPEEDS,
} from '@/topology/types'
import type {
  DeviceNode,
  InventoryItem,
  ItemGroup,
  LinkEdge,
  LocationNode,
  PortMode,
  PortSpeed,
} from '@/topology/types'

const fieldClass =
  'w-full rounded-md border bg-background px-2 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</h2>
      {children}
    </section>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-xs text-muted-foreground">
      <span>{label}</span>
      {children}
    </label>
  )
}

function VlanSelect({
  value,
  onChange,
}: {
  value: number | null
  onChange: (vlan: number | null) => void
}) {
  const vlans = useTopology((s) => s.vlans)
  return (
    <select
      className={fieldClass}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
    >
      <option value="">—</option>
      {vlans.map((v) => (
        <option key={v.id} value={v.id}>
          {v.id} · {v.name}
        </option>
      ))}
    </select>
  )
}

function LocationEditor({ location }: { location: LocationNode }) {
  const { t } = useTranslation()
  const { updateLocation, removeLocation } = useTopology.getState()
  const itemCount = useTopology((s) => s.items.filter((i) => i.locationId === location.id).length)

  function remove() {
    const message =
      itemCount > 0
        ? t('location.confirmDeleteItems', { name: location.data.name, count: itemCount })
        : t('location.confirmDelete', { name: location.data.name })
    if (window.confirm(message)) removeLocation(location.id)
  }

  return (
    <Section title={t('location.title')}>
      <Field label={t('location.name')}>
        <Input
          value={location.data.name}
          onChange={(e) => updateLocation(location.id, { name: e.target.value })}
        />
      </Field>
      <Field label={t('location.description')}>
        <textarea
          rows={3}
          value={location.data.description}
          placeholder={t('location.descriptionPlaceholder')}
          className={fieldClass}
          onChange={(e) => updateLocation(location.id, { description: e.target.value })}
        />
      </Field>
      <ImageList
        images={location.data.images}
        onChange={(images) => updateLocation(location.id, { images })}
      />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={duplicateSelection} title={t('clipboard.duplicateHint')}>
          <CopyPlus />
          {t('clipboard.duplicate')}
        </Button>
        <Button variant="destructive" size="sm" onClick={remove}>
          <Trash2 />
          {t('location.delete')}
        </Button>
      </div>
    </Section>
  )
}

function ItemEditor({ item }: { item: InventoryItem }) {
  const { t } = useTranslation()
  const nodes = useTopology((s) => s.nodes)
  const items = useTopology((s) => s.items)
  const edges = useTopology((s) => s.edges)
  const { updateItem, removeItem, assignItem } = useTopology.getState()

  // Assignable ports: the empty copper ports of switches (including this device's own port).
  const used = new Set<string>()
  for (const other of items) {
    if (other.id !== item.id && other.nodeId) used.add(`${other.nodeId}/${other.portId}`)
  }
  for (const e of edges) {
    used.add(`${e.source}/${e.sourceHandle}`)
    used.add(`${e.target}/${e.targetHandle}`)
  }
  const switches = nodes
    .filter((n) => n.data.kind === 'switch')
    // First the switches in the device's own location.
    .sort((a, b) => Number(b.parentId === item.locationId) - Number(a.parentId === item.locationId))
    .map((n) => ({
      node: n,
      ports: n.data.ports.filter(
        (p) => p.kind === 'rj45' && p.mode !== 'trunk' && !used.has(`${n.id}/${p.id}`),
      ),
    }))
    .filter((s) => s.ports.length > 0)

  // If attached to a port, the port also becomes access on the same VLAN (the store does this itself).
  const setVlan = (vlan: number | null) => updateItem(item.id, { vlan })
  const detailCount =
    [item.vendor, item.serial, item.mac, item.username, item.password].filter(Boolean).length +
    item.images.length

  return (
    <Section title={t('inventory.title')}>
      <Field label={t('inventory.name')}>
        <Input value={item.name} onChange={(e) => updateItem(item.id, { name: e.target.value })} />
      </Field>
      <Field label={t('inventory.group')}>
        <select
          className={fieldClass}
          value={item.group}
          onChange={(e) => updateItem(item.id, { group: e.target.value as ItemGroup })}
        >
          {CLIENT_GROUPS.map((g) => (
            <option key={g} value={g}>
              {t(`group.${g}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('inventory.port')}>
        <select
          className={fieldClass}
          value={item.nodeId ? `${item.nodeId}/${item.portId}` : ''}
          onChange={(e) => {
            const [nodeId, portId] = e.target.value.split('/')
            assignItem(item.id, nodeId || null, portId || null)
          }}
        >
          <option value="">{t('inventory.unassigned')}</option>
          {switches.map(({ node, ports }) => (
            <optgroup key={node.id} label={node.data.name}>
              {ports.map((p) => (
                <option key={p.id} value={`${node.id}/${p.id}`}>
                  {node.data.name} · {p.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </Field>
      <Field label={t('inventory.ip')}>
        <Input
          value={item.ip}
          placeholder="192.168.2.10"
          className="font-mono"
          onChange={(e) => updateItem(item.id, { ip: e.target.value })}
        />
      </Field>
      <Field label={t('port.vlan')}>
        <VlanSelect value={item.vlan} onChange={setVlan} />
      </Field>
      <Field label={t('device.model')}>
        <Input value={item.model} onChange={(e) => updateItem(item.id, { model: e.target.value })} />
      </Field>
      <Field label={t('inventory.description')}>
        <textarea
          rows={2}
          value={item.description}
          placeholder={t('inventory.descriptionPlaceholder')}
          className={fieldClass}
          onChange={(e) => updateItem(item.id, { description: e.target.value })}
        />
      </Field>
      <Button
        variant="outline"
        size="sm"
        className="w-full"
        onClick={() => useUi.getState().open({ type: 'item', itemId: item.id })}
      >
        <FileText />
        {t('device.details')}
        {detailCount > 0 && <span className="font-mono text-muted-foreground">({detailCount})</span>}
      </Button>
      <p className="text-[11px] text-muted-foreground">{t('inventory.detailsHint')}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => useUi.getState().open({ type: 'clients', locationId: item.locationId })}
        >
          <MonitorSmartphone />
          {t('clients.openTable')}
        </Button>
        <Button variant="destructive" size="sm" onClick={() => removeItem(item.id)}>
          <Trash2 />
          {t('inventory.delete')}
        </Button>
      </div>
    </Section>
  )
}

function DeviceEditor({ node }: { node: DeviceNode }) {
  const { t } = useTranslation()
  const locations = useTopology((s) => s.locations)
  const { updateDevice, removeSelected, reparent, addPort } = useTopology.getState()
  const { data } = node
  // Number of fields filled in the details dialog; shown next to the button.
  const detailCount =
    [data.vendor, data.serial, data.username, data.password, data.note].filter(Boolean).length +
    data.images.length
  const [sfpSpeed, setSfpSpeed] = useState<PortSpeed>('10G')

  return (
    <Section title={`${t('device.title')} · ${t(`kind.${data.kind}`)}`}>
      <Field label={t('device.name')}>
        <Input value={data.name} onChange={(e) => updateDevice(node.id, { name: e.target.value })} />
      </Field>
      <Field label={t('location.title')}>
        <select
          className={fieldClass}
          value={node.parentId ?? ''}
          onChange={(e) => reparent(node.id, e.target.value || null)}
        >
          <option value="">—</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.data.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('device.model')}>
        <div className="flex gap-1.5">
          <Input value={data.model} onChange={(e) => updateDevice(node.id, { model: e.target.value })} />
          <Button
            variant="outline"
            size="icon"
            className="shrink-0"
            aria-label={t('device.changeModel')}
            title={t('device.changeModel')}
            onClick={() => useUi.getState().open({ type: 'model', nodeId: node.id })}
          >
            <Replace />
          </Button>
        </div>
      </Field>
      <Field label={t('device.ip')}>
        <Input
          value={data.ip}
          placeholder="192.168.1.1"
          className="font-mono"
          onChange={(e) => updateDevice(node.id, { ip: e.target.value })}
        />
      </Field>
      <Field label={t('device.vlan')}>
        <VlanSelect value={data.vlan} onChange={(vlan) => updateDevice(node.id, { vlan })} />
      </Field>
      {/* Not a label: so a click is not forwarded to the first button inside it (default color). */}
      <div role="group" aria-label={t('device.color')} className="space-y-1 text-xs text-muted-foreground">
        <span>{t('device.color')}</span>
        <DeviceColorPicker value={data.color} onChange={(color) => updateDevice(node.id, { color })} />
      </div>
      <Button
        variant="outline"
        size="sm"
        className="w-full"
        onClick={() => useUi.getState().open({ type: 'device', nodeId: node.id })}
      >
        <FileText />
        {t('device.details')}
        {detailCount > 0 && <span className="font-mono text-muted-foreground">({detailCount})</span>}
      </Button>
      <p className="text-[11px] text-muted-foreground">{t('device.detailsHint')}</p>
      <div className="space-y-1 text-xs text-muted-foreground">
        <span>
          {t('device.ports', {
            lan: data.ports.filter((p) => p.kind === 'rj45').length,
            wan: data.ports.filter((p) => p.kind === 'wan').length,
            sfp: data.ports.filter((p) => p.kind === 'sfp' || p.kind === 'sfp+').length,
          })}
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          <Button variant="outline" size="sm" onClick={() => addPort(node.id, 'rj45')}>
            <Plus />
            {t('device.addLan')}
          </Button>
          <Button variant="outline" size="sm" onClick={() => addPort(node.id, 'wan')}>
            <Plus />
            {t('device.addWan')}
          </Button>
          <Button variant="outline" size="sm" onClick={() => addPort(node.id, 'sfp', sfpSpeed)}>
            <Plus />
            {t('device.addSfp')}
          </Button>
          <select
            value={sfpSpeed}
            onChange={(e) => setSfpSpeed(e.target.value as PortSpeed)}
            aria-label={t('port.speed')}
            title={t('port.speed')}
            className={cn(fieldClass, 'h-7 py-0 font-mono')}
          >
            {PORT_SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            useTopology.setState({
              selectedPorts: { nodeId: node.id, portIds: data.ports.map((p) => p.id) },
            })
          }
        >
          {t('device.selectAll')}
        </Button>
        <Button variant="outline" size="sm" onClick={duplicateSelection} title={t('clipboard.duplicateHint')}>
          <CopyPlus />
          {t('clipboard.duplicate')}
        </Button>
        <Button variant="destructive" size="sm" onClick={removeSelected}>
          <Trash2 />
          {t('device.delete')}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{t('device.portHint')}</p>
      <DeviceLinks node={node} />
    </Section>
  )
}

function PortEditor({ node, portIds }: { node: DeviceNode; portIds: string[] }) {
  const { t } = useTranslation()
  const vlans = useTopology((s) => s.vlans)
  const attached = useTopology((s) =>
    portIds.length === 1
      ? s.items.find((i) => i.nodeId === node.id && i.portId === portIds[0])
      : undefined,
  )
  const { updatePorts, selectItem, removePorts, connectPorts } = useTopology.getState()
  const allNodes = useTopology((s) => s.nodes)
  const locations = useTopology((s) => s.locations)
  const edges = useTopology((s) => s.edges)
  const items = useTopology((s) => s.items)

  const ports = node.data.ports.filter((p) => portIds.includes(p.id))
  if (ports.length === 0) return null
  const first = ports[0]
  const single = ports.length === 1
  const patch = (change: Parameters<typeof updatePorts>[2]) => updatePorts(node.id, portIds, change)

  function setMode(mode: PortMode) {
    const kept = first.vlans.filter((id) => vlans.some((v) => v.id === id))
    patch({
      mode,
      vlans: mode === 'unset' ? [] : mode === 'access' ? kept.slice(0, 1) : kept,
    })
  }

  return (
    <Section
      title={
        single ? `${t('port.title')} · ${first.name}` : t('port.titleMany', { count: ports.length })
      }
    >
      {attached && (
        <button
          type="button"
          onClick={() => selectItem(attached.id)}
          title={t('inventory.edit')}
          className="group flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-sm hover:border-ring hover:bg-accent"
        >
          <span
            className="size-3 shrink-0 rounded-sm"
            style={{ background: GROUP_COLORS[attached.group] }}
          />
          <span className="min-w-0 flex-1 truncate font-mono">{attached.name}</span>
          <span className="text-xs text-muted-foreground">{t(`group.${attached.group}`)}</span>
          <Pencil
            aria-label={t('inventory.edit')}
            className="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground"
          />
        </button>
      )}

      {single && (
        <Field label={t('port.name')}>
          <Input value={first.name} onChange={(e) => patch({ name: e.target.value })} />
        </Field>
      )}

      <Field label={t('port.speed')}>
        <select
          className={cn(fieldClass, 'font-mono')}
          value={first.speed ?? ''}
          onChange={(e) => patch({ speed: e.target.value as PortSpeed })}
        >
          <option value="">—</option>
          {PORT_SPEEDS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </Field>

      {single && !attached && (
        <PortLink
          node={node}
          portId={first.id}
          nodes={allNodes}
          locations={locations}
          edges={edges}
          items={items}
          onChange={(target) => connectPorts(node.id, first.id, target)}
        />
      )}

      <div className="space-y-1 text-xs text-muted-foreground">
        <span>{t('port.mode')}</span>
        <div className="grid grid-cols-3 gap-1" role="group" aria-label={t('port.mode')}>
          {(['unset', 'access', 'trunk'] as const).map((mode) => (
            <Button
              key={mode}
              size="sm"
              variant={first.mode === mode ? 'default' : 'outline'}
              aria-pressed={first.mode === mode}
              onClick={() => setMode(mode)}
            >
              {t(`port.${mode}`)}
            </Button>
          ))}
        </div>
      </div>

      {first.mode !== 'unset' && vlans.length === 0 && (
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          onClick={() => useUi.getState().open({ type: 'vlans' })}
        >
          <Tags />
          {t('port.needVlan')}
        </Button>
      )}

      {first.mode === 'access' && vlans.length > 0 && (
        <Field label={t('port.vlan')}>
          <VlanSelect
            value={first.vlans[0] ?? null}
            onChange={(vlan) => patch({ vlans: vlan === null ? [] : [vlan] })}
          />
        </Field>
      )}

      {first.mode === 'trunk' && vlans.length > 0 && (
        <fieldset className="space-y-1">
          <legend className="text-xs text-muted-foreground">{t('port.vlans')}</legend>
          {vlans.map((v) => (
            <label key={v.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={first.vlans.includes(v.id)}
                onChange={(e) =>
                  patch({
                    vlans: e.target.checked
                      ? [...first.vlans, v.id]
                      : first.vlans.filter((id) => id !== v.id),
                  })
                }
              />
              <span className="size-3 rounded-sm" style={{ background: v.color }} />
              <span className="font-mono">{v.id}</span>
              <span className="truncate">{v.name}</span>
            </label>
          ))}
        </fieldset>
      )}

      {single && (
        <Field label={t('port.note')}>
          <Input value={first.note} onChange={(e) => patch({ note: e.target.value })} />
        </Field>
      )}

      <Button
        variant="outline"
        size="sm"
        title={t('port.deleteHint')}
        onClick={() => removePorts(node.id, portIds)}
      >
        <Trash2 />
        {t('port.delete', { count: ports.length })}
      </Button>
    </Section>
  )
}

/**
 * On boxes with few ports (AP, modem, server…) each port's far end is chosen directly here; there is
 * no need to click the port first. Not shown on multi-port switches because the list would be long.
 */
function DeviceLinks({ node }: { node: DeviceNode }) {
  const { t } = useTranslation()
  const nodes = useTopology((s) => s.nodes)
  const locations = useTopology((s) => s.locations)
  const edges = useTopology((s) => s.edges)
  const items = useTopology((s) => s.items)
  const connectPorts = useTopology((s) => s.connectPorts)

  if (node.data.ports.length > 8) return null
  // Ports that have a client device recorded on them cannot be used for a link.
  const ports = node.data.ports.filter(
    (p) => !items.some((i) => i.nodeId === node.id && i.portId === p.id),
  )
  if (ports.length === 0) return null

  return (
    <div className="space-y-1.5 rounded-md border p-2">
      <h3 className="text-xs font-semibold">{t('device.links')}</h3>
      {ports.map((port) => (
        <PortLink
          key={port.id}
          label={port.name}
          node={node}
          portId={port.id}
          nodes={nodes}
          locations={locations}
          edges={edges}
          items={items}
          onChange={(target) => connectPorts(node.id, port.id, target)}
        />
      ))}
    </div>
  )
}

/** The far end of a port: "where does it go". The list equivalent of dragging out a link. */
function PortLink({
  node,
  portId,
  nodes,
  locations,
  edges,
  items,
  onChange,
  label,
}: {
  node: DeviceNode
  portId: string
  nodes: DeviceNode[]
  locations: LocationNode[]
  edges: LinkEdge[]
  items: InventoryItem[]
  onChange: (target: { nodeId: string; portId: string } | null) => void
  /** When given, this is written as the field title (e.g. port name); otherwise "Goes to". */
  label?: string
}) {
  const { t } = useTranslation()
  const key = (nodeId: string, id: string | null | undefined) => nodeId + '/' + (id ?? '')

  const edge = edges.find(
    (e) =>
      (e.source === node.id && e.sourceHandle === portId) ||
      (e.target === node.id && e.targetHandle === portId),
  )
  const current = edge
    ? edge.source === node.id && edge.sourceHandle === portId
      ? key(edge.target, edge.targetHandle)
      : key(edge.source, edge.sourceHandle)
    : ''

  // Free ports (and the far end currently connected).
  const used = new Set<string>()
  for (const e of edges) {
    used.add(key(e.source, e.sourceHandle))
    used.add(key(e.target, e.targetHandle))
  }
  for (const i of items) if (i.nodeId) used.add(key(i.nodeId, i.portId))

  const locationName = (id: string | undefined) =>
    locations.find((l) => l.id === id)?.data.name ?? ''

  const targets = nodes
    .filter((n) => n.id !== node.id)
    .map((n) => ({
      node: n,
      ports: n.data.ports.filter((p) => key(n.id, p.id) === current || !used.has(key(n.id, p.id))),
    }))
    .filter((x) => x.ports.length > 0)

  return (
    <Field label={label ?? t('port.goesTo')}>
      <select
        className={fieldClass}
        value={current}
        onChange={(e) => {
          const [nodeId, targetPort] = e.target.value.split('/')
          onChange(nodeId && targetPort ? { nodeId, portId: targetPort } : null)
        }}
      >
        <option value="">{t('port.notConnected')}</option>
        {targets.map(({ node: n, ports }) => (
          <optgroup
            key={n.id}
            label={[locationName(n.parentId), n.data.name].filter(Boolean).join(' › ')}
          >
            {ports.map((p) => (
              <option key={p.id} value={key(n.id, p.id)}>
                {n.data.name} · {p.name}
                {p.speed ? ' (' + p.speed + ')' : ''}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </Field>
  )
}

function LinkEditor({ edge }: { edge: LinkEdge }) {
  const { t } = useTranslation()
  const { updateEdge, removeSelected } = useTopology.getState()

  return (
    <Section title={t('link.title')}>
      <Field label={t('link.type')}>
        <select
          className={fieldClass}
          value={edge.data?.linkType ?? 'primary'}
          onChange={(e) =>
            updateEdge(edge.id, { linkType: e.target.value as (typeof LINK_TYPES)[number] })
          }
        >
          {LINK_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`link.${type}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('link.label')}>
        <Input
          value={edge.data?.label ?? ''}
          placeholder={t('link.labelPlaceholder')}
          onChange={(e) => updateEdge(edge.id, { label: e.target.value })}
        />
      </Field>
      <p className="text-[11px] text-muted-foreground">{t('link.routeHint')}</p>
      <div className="flex flex-wrap gap-2">
        {(edge.data?.points?.length ?? 0) > 0 && (
          <Button variant="outline" size="sm" onClick={() => updateEdge(edge.id, { points: [] })}>
            {t('link.reset')}
          </Button>
        )}
        <Button variant="destructive" size="sm" onClick={removeSelected}>
          <Trash2 />
          {t('link.delete')}
        </Button>
      </div>
    </Section>
  )
}

/** Shortcuts to project-wide dialogs: the VLAN list and the workflow. */
function PanelShortcuts() {
  const { t } = useTranslation()
  const vlanCount = useTopology((s) => s.vlans.length)
  const taskCount = useTopology((s) => s.tasks.length)
  const doneCount = useTopology((s) => s.tasks.filter((x) => x.done).length)
  const ruleCount = useTopology((s) => s.rules.length)
  const open = useUi((s) => s.open)

  return (
    <div className="grid grid-cols-2 gap-1.5 border-t pt-3">
      <Button variant="outline" size="sm" onClick={() => open({ type: 'vlans' })}>
        <Tags />
        {t('vlan.title')}
        <span className="font-mono text-muted-foreground">{vlanCount}</span>
      </Button>
      <Button variant="outline" size="sm" onClick={() => open({ type: 'workflow' })}>
        <ListChecks />
        {t('workflow.title')}
        {taskCount + ruleCount > 0 && (
          <span className="font-mono text-muted-foreground">
            {taskCount > 0 ? doneCount + '/' + taskCount : ruleCount}
          </span>
        )}
      </Button>
    </div>
  )
}

export function Inspector({ className }: { className?: string }) {
  const { t } = useTranslation()
  const item = useTopology((s) => s.items.find((i) => i.id === s.selectedItemId))
  const node = useTopology((s) => s.nodes.find((n) => n.selected))
  const location = useTopology((s) => s.locations.find((l) => l.selected))
  const edge = useTopology((s) => s.edges.find((e) => e.selected))
  const selectedPorts = useTopology((s) => s.selectedPorts)

  return (
    <div className={cn('space-y-5', className)}>
      {item ? (
        <ItemEditor item={item} />
      ) : node ? (
        <>
          {selectedPorts?.nodeId === node.id && (
            <PortEditor node={node} portIds={selectedPorts.portIds} />
          )}
          <DeviceEditor node={node} />
        </>
      ) : location ? (
        <LocationEditor location={location} />
      ) : edge ? (
        <LinkEditor edge={edge} />
      ) : (
        <Section title={t('panel.title')}>
          <p className="text-sm text-muted-foreground">{t('panel.empty')}</p>
        </Section>
      )}
      <PanelShortcuts />
    </div>
  )
}
