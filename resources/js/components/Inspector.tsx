import { Eye, EyeOff, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ImageList } from '@/components/ImageList'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Workflow } from '@/components/Workflow'
import { cn } from '@/lib/utils'
import { useTopology } from '@/stores/topology'
import {
  CLIENT_GROUPS,
  GROUP_COLORS,
  LINK_TYPES,
  PORT_SPEEDS,
  VLAN_COLORS,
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
      <Button variant="destructive" size="sm" onClick={remove}>
        <Trash2 />
        {t('location.delete')}
      </Button>
    </Section>
  )
}

function ItemEditor({ item }: { item: InventoryItem }) {
  const { t } = useTranslation()
  const nodes = useTopology((s) => s.nodes)
  const items = useTopology((s) => s.items)
  const edges = useTopology((s) => s.edges)
  const { updateItem, removeItem, assignItem, updatePorts } = useTopology.getState()

  // Atanabilecek portlar: switch'lerin boş bakır portları (bu cihazın kendi portu dahil).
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
    // Önce cihazın kendi lokasyonundaki switch'ler.
    .sort((a, b) => Number(b.parentId === item.locationId) - Number(a.parentId === item.locationId))
    .map((n) => ({
      node: n,
      ports: n.data.ports.filter(
        (p) => p.kind === 'rj45' && p.mode !== 'trunk' && !used.has(`${n.id}/${p.id}`),
      ),
    }))
    .filter((s) => s.ports.length > 0)

  function setVlan(vlan: number | null) {
    updateItem(item.id, { vlan })
    // Porta bağlıysa port da aynı VLAN'da access olur.
    if (vlan !== null && item.nodeId && item.portId) {
      updatePorts(item.nodeId, [item.portId], { mode: 'access', vlans: [vlan] })
    }
  }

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
      <Field label={t('device.serial')}>
        <Input
          value={item.serial}
          className="font-mono"
          onChange={(e) => updateItem(item.id, { serial: e.target.value })}
        />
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
      <ImageList images={item.images} onChange={(images) => updateItem(item.id, { images })} />
      <Button variant="destructive" size="sm" onClick={() => removeItem(item.id)}>
        <Trash2 />
        {t('inventory.delete')}
      </Button>
    </Section>
  )
}

function DeviceEditor({ node }: { node: DeviceNode }) {
  const { t } = useTranslation()
  const locations = useTopology((s) => s.locations)
  const { updateDevice, removeSelected, reparent, addPort } = useTopology.getState()
  const { data } = node
  const [showPassword, setShowPassword] = useState(false)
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
      <div className="grid grid-cols-2 gap-1.5">
        <Field label={t('device.vendor')}>
          <Input
            value={data.vendor}
            onChange={(e) => updateDevice(node.id, { vendor: e.target.value })}
          />
        </Field>
        <Field label={t('device.model')}>
          <Input value={data.model} onChange={(e) => updateDevice(node.id, { model: e.target.value })} />
        </Field>
      </div>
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
      <Field label={t('device.serial')}>
        <Input
          value={data.serial}
          className="font-mono"
          onChange={(e) => updateDevice(node.id, { serial: e.target.value })}
        />
      </Field>
      <div className="space-y-1.5 rounded-md border p-2">
        <Field label={t('device.username')}>
          <Input
            value={data.username}
            autoComplete="off"
            className="font-mono"
            onChange={(e) => updateDevice(node.id, { username: e.target.value })}
          />
        </Field>
        <Field label={t('device.password')}>
          <div className="flex gap-1">
            <Input
              // type="text" + CSS maskesi: tarayıcının parola kaydetme önerisini tetiklemez.
              type="text"
              value={data.password}
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
              style={showPassword ? undefined : ({ WebkitTextSecurity: 'disc' } as CSSProperties)}
              onChange={(e) => updateDevice(node.id, { password: e.target.value })}
            />
            <Button
              variant="outline"
              size="icon-sm"
              aria-label={t(showPassword ? 'device.hidePassword' : 'device.showPassword')}
              title={t(showPassword ? 'device.hidePassword' : 'device.showPassword')}
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </Button>
          </div>
        </Field>
        <p className="text-[11px] text-muted-foreground">{t('device.credentialsHint')}</p>
      </div>
      <Field label={t('device.note')}>
        <textarea
          rows={3}
          value={data.note}
          placeholder={t('device.notePlaceholder')}
          className={fieldClass}
          onChange={(e) => updateDevice(node.id, { note: e.target.value })}
        />
      </Field>
      <ImageList images={data.images} onChange={(images) => updateDevice(node.id, { images })} />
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
        <Button variant="destructive" size="sm" onClick={removeSelected}>
          <Trash2 />
          {t('device.delete')}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{t('device.portHint')}</p>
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
          className="flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-sm hover:bg-accent"
        >
          <span
            className="size-3 shrink-0 rounded-sm"
            style={{ background: GROUP_COLORS[attached.group] }}
          />
          <span className="min-w-0 flex-1 truncate font-mono">{attached.name}</span>
          <span className="text-xs text-muted-foreground">{t(`group.${attached.group}`)}</span>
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
        <p className="text-xs text-destructive">{t('port.needVlan')}</p>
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

/** Portun karşı ucu: "nereye gidiyor". Sürükleyerek hat çekmenin liste karşılığı. */
function PortLink({
  node,
  portId,
  nodes,
  locations,
  edges,
  items,
  onChange,
}: {
  node: DeviceNode
  portId: string
  nodes: DeviceNode[]
  locations: LocationNode[]
  edges: LinkEdge[]
  items: InventoryItem[]
  onChange: (target: { nodeId: string; portId: string } | null) => void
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

  // Boştaki portlar (ve şu an bağlı olan karşı uç).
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
    <Field label={t('port.goesTo')}>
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
      <Button variant="destructive" size="sm" onClick={removeSelected}>
        <Trash2 />
        {t('link.delete')}
      </Button>
    </Section>
  )
}

function VlanManager() {
  const { t } = useTranslation()
  const vlans = useTopology((s) => s.vlans)
  const { saveVlan, removeVlan } = useTopology.getState()
  const [id, setId] = useState('')
  const [name, setName] = useState('')
  const [subnet, setSubnet] = useState('')
  const [color, setColor] = useState<string | null>(null)

  // Renk seçilmediyse sıradaki palet rengini öner.
  const shownColor = color ?? VLAN_COLORS[vlans.length % VLAN_COLORS.length]

  function submit(event: FormEvent) {
    event.preventDefault()
    const number = Number(id)
    if (!Number.isInteger(number) || number < 1 || number > 4094) return
    saveVlan({ id: number, name: name.trim(), subnet: subnet.trim(), color: shownColor })
    setId('')
    setName('')
    setSubnet('')
    setColor(null)
  }

  return (
    <Section title={t('vlan.title')}>
      {vlans.length === 0 && <p className="text-sm text-muted-foreground">{t('vlan.none')}</p>}
      <ul className="space-y-1">
        {vlans.map((v) => (
          <li key={v.id} className="flex items-center gap-2 text-sm">
            <span className="size-3 shrink-0 rounded-sm" style={{ background: v.color }} />
            <span className="font-mono font-semibold">{v.id}</span>
            <span className="min-w-0 flex-1 truncate">
              {v.name}
              {v.subnet && <span className="text-muted-foreground"> · {v.subnet}</span>}
            </span>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t('vlan.delete', { id: v.id })}
              title={t('vlan.delete', { id: v.id })}
              onClick={() => removeVlan(v.id)}
            >
              <X />
            </Button>
          </li>
        ))}
      </ul>

      <form onSubmit={submit} className="space-y-1.5 rounded-md border p-2">
        <div className="flex gap-1.5">
          <Input
            type="number"
            min={1}
            max={4094}
            required
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder={t('vlan.id')}
            aria-label={t('vlan.id')}
            className="w-20 font-mono"
          />
          <Input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('vlan.name')}
            aria-label={t('vlan.name')}
          />
        </div>
        <Input
          value={subnet}
          onChange={(e) => setSubnet(e.target.value)}
          placeholder={t('vlan.subnet')}
          aria-label={t('vlan.subnet')}
          className="font-mono"
        />
        <div className="flex items-center gap-1.5">
          <input
            type="color"
            value={shownColor}
            onChange={(e) => setColor(e.target.value)}
            aria-label={t('vlan.color')}
            className="h-8 w-10 shrink-0 cursor-pointer rounded border bg-background"
          />
          <Button type="submit" size="sm" className="flex-1">
            {t('vlan.add')}
          </Button>
        </div>
      </form>
    </Section>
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
      <VlanManager />
      <Workflow />
    </div>
  )
}
