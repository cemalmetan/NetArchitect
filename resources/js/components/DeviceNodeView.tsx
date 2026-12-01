import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import { memo, useMemo } from 'react'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { useTopology } from '@/stores/topology'
import { GROUP_COLORS, describePort } from '@/topology/types'
import type { DeviceKind, DeviceNode, InventoryItem, ItemGroup, Port, Vlan } from '@/topology/types'

const HEADER: Record<DeviceKind, string> = {
  wan: '#b45309',
  modem: '#9a3412',
  firewall: '#b91c1c',
  router: '#b45309',
  switch: '#1e3a8a',
  ap: '#0f766e',
  camera: '#c2410c',
  phone: '#6d28d9',
}

const PORT_SIZE = 14

/** Aynı türden ardışık portları tek blok yapar (ör. 24 bakır + 4 SFP). */
function groupByKind(ports: Port[]): Port[][] {
  const groups: Port[][] = []
  for (const port of ports) {
    const last = groups[groups.length - 1]
    if (last && last[0].kind === port.kind) last.push(port)
    else groups.push([port])
  }
  return groups
}

function portStyle(
  port: Port,
  vlans: Map<number, Vlan>,
  item: InventoryItem | undefined,
  selected: boolean,
): CSSProperties {
  const base: CSSProperties = {
    // React Flow tutamacı varsayılan olarak mutlak konumlu küçük bir noktadır; ızgara hücresine çeviriyoruz.
    position: 'relative',
    inset: 'auto',
    transform: 'none',
    width: PORT_SIZE,
    height: PORT_SIZE,
    minWidth: 0,
    minHeight: 0,
    borderRadius: port.kind === 'rj45' ? 3 : 7,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'color-mix(in oklab, var(--foreground) 35%, transparent)',
    background: 'var(--muted)',
    cursor: 'crosshair',
    outline: selected ? '2px solid var(--ring)' : undefined,
    outlineOffset: 1,
  }
  if (port.mode === 'trunk') {
    // Trunk / uplink: koyu zemin, içte açık halka (örnek şemadaki gösterim).
    return {
      ...base,
      background: 'var(--foreground)',
      borderColor: 'var(--foreground)',
      boxShadow: 'inset 0 0 0 2px var(--foreground), inset 0 0 0 4px var(--background)',
    }
  }
  // Renk önceliği: portun access VLAN'ı, yoksa takılı cihazın grubu.
  const color =
    port.mode === 'access' && port.vlans.length
      ? (vlans.get(port.vlans[0])?.color ?? 'var(--muted-foreground)')
      : item
        ? GROUP_COLORS[item.group]
        : null
  return color ? { ...base, background: color, borderColor: color } : base
}

function DeviceNodeViewImpl({ id, data, selected }: NodeProps<DeviceNode>) {
  const { t } = useTranslation()
  const vlanList = useTopology((s) => s.vlans)
  const allItems = useTopology((s) => s.items)
  const selectedPorts = useTopology((s) => (s.selectedPorts?.nodeId === id ? s.selectedPorts : null))
  const selectedItemId = useTopology((s) => s.selectedItemId)
  const selectPort = useTopology((s) => s.selectPort)

  const vlans = useMemo(() => new Map(vlanList.map((v) => [v.id, v])), [vlanList])
  // Bu cihazın portlarına takılı uç cihazlar.
  const itemByPort = useMemo(() => {
    const map = new Map<string, InventoryItem>()
    for (const item of allItems) if (item.nodeId === id && item.portId) map.set(item.portId, item)
    return map
  }, [allItems, id])

  const twoRows = data.ports.length > 8

  // Rozetler: takılı cihazlar gruba göre ("Kamera ×14"); cihaz kaydı olmayan access portlar VLAN'a göre.
  const groupCounts = new Map<ItemGroup, number>()
  const vlanCounts = new Map<number, number>()
  for (const port of data.ports) {
    const item = itemByPort.get(port.id)
    if (item) groupCounts.set(item.group, (groupCounts.get(item.group) ?? 0) + 1)
    else if (port.mode === 'access' && port.vlans.length) {
      vlanCounts.set(port.vlans[0], (vlanCounts.get(port.vlans[0]) ?? 0) + 1)
    }
  }
  const hasBadges = groupCounts.size > 0 || vlanCounts.size > 0

  return (
    <div
      className={cn(
        'min-w-44 overflow-hidden rounded-lg border-2 bg-card text-card-foreground shadow-sm',
        selected && 'ring-2 ring-ring',
      )}
      style={{ borderColor: HEADER[data.kind] }}
    >
      <div
        className="flex items-baseline justify-between gap-3 px-2.5 py-1 text-white"
        style={{ background: HEADER[data.kind] }}
      >
        <span className="font-mono text-sm font-semibold">{data.name}</span>
        <span className="text-[11px] opacity-90">{t(`kind.${data.kind}`)}</span>
      </div>

      <div className="flex items-baseline justify-between gap-3 px-2.5 pt-1.5 text-[11px]">
        <span className="text-muted-foreground">
          {data.vendor === 'Generic' || !data.vendor ? data.model : `${data.vendor} ${data.model}`}
        </span>
        {data.ip && <span className="font-mono font-medium">{data.ip}</span>}
      </div>

      <div className="nodrag flex flex-wrap items-end gap-2 px-2.5 py-2">
        {groupByKind(data.ports).map((group) => (
          <div
            key={group[0].id}
            className="grid gap-[3px]"
            style={{
              gridTemplateRows: `repeat(${twoRows ? 2 : 1}, ${PORT_SIZE}px)`,
              gridAutoFlow: 'column',
              gridAutoColumns: PORT_SIZE,
            }}
          >
            {group.map((port, index) => {
              const item = itemByPort.get(port.id)
              const isSelected =
                (selectedPorts?.portIds.includes(port.id) ?? false) ||
                (item !== undefined && item.id === selectedItemId)
              return (
                <Handle
                  key={port.id}
                  id={port.id}
                  type="source"
                  position={twoRows && index % 2 === 0 ? Position.Top : Position.Bottom}
                  title={[port.name, item?.name, describePort(port), item?.description, port.note]
                    .filter(Boolean)
                    .join(' · ')}
                  aria-label={item ? `${port.name} · ${item.name}` : port.name}
                  style={portStyle(port, vlans, item, isSelected)}
                  onClick={(event) => {
                    event.stopPropagation()
                    selectPort(id, port.id, event.shiftKey || event.ctrlKey || event.metaKey)
                  }}
                />
              )
            })}
          </div>
        ))}
      </div>

      {(hasBadges || data.note) && (
        <div className="space-y-1 border-t px-2.5 py-1.5">
          {hasBadges && (
            <div className="flex max-w-72 flex-wrap gap-1">
              {[...groupCounts].map(([group, count]) => (
                <span
                  key={group}
                  className="rounded px-1.5 py-px text-[10px] font-semibold text-white"
                  style={{ background: GROUP_COLORS[group] }}
                >
                  {t(`group.${group}`)} ×{count}
                </span>
              ))}
              {[...vlanCounts].map(([vlanId, count]) => (
                <span
                  key={vlanId}
                  className="rounded px-1.5 py-px text-[10px] font-semibold text-white"
                  style={{ background: vlans.get(vlanId)?.color ?? 'var(--muted-foreground)' }}
                >
                  {vlans.get(vlanId)?.name || vlanId} ×{count}
                </span>
              ))}
            </div>
          )}
          {data.note && (
            <p className="max-w-64 text-[11px] whitespace-pre-wrap text-muted-foreground">
              {data.note}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export const DeviceNodeView = memo(DeviceNodeViewImpl)
