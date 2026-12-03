import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import { memo, useMemo } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { cn } from '@/lib/utils'
import { nodeRect, useTopology } from '@/stores/topology'
import { chooseSide, rowOffset } from '@/topology/route'
import { DEFAULT_VLAN, GENERIC_LOGO, deviceColor, GROUP_COLORS, describePort, findBrand, isGenericVendor, portLayout } from '@/topology/types'
import type { DeviceKind, DeviceNode, InventoryItem, ItemGroup, Port, Vlan } from '@/topology/types'

/**
 * Small brand badge in the header: the brand's logo; the default logo for a brandless / "Generic"
 * device; the brand name when the brand has no logo. The white background keeps the logo readable
 * on a colored header.
 */
function BrandBadge({ vendor }: { vendor: string }) {
  const logo = useTopology((s) => (isGenericVendor(vendor) ? GENERIC_LOGO : (findBrand(s.brands, vendor)?.logo ?? null)))
  return (
    <span className="flex h-5 shrink-0 items-center rounded bg-white px-1 shadow-sm" title={isGenericVendor(vendor) ? undefined : vendor}>
      {logo ? (
        <img src={logo} alt={vendor || 'Generic'} draggable={false} className="h-3.5 max-w-20 object-contain" />
      ) : (
        <span className="max-w-20 truncate text-[10px] font-bold text-neutral-700">{vendor}</span>
      )}
    </span>
  )
}

const HEADER: Record<DeviceKind, string> = {
  wan: '#b45309',
  modem: '#9a3412',
  firewall: '#b91c1c',
  router: '#b45309',
  switch: '#1e3a8a',
  server: '#334155',
  pbx: '#7e22ce',
  nvr: '#be123c',
  ap: '#0f766e',
  camera: '#c2410c',
  phone: '#6d28d9',
  pc: '#2563eb',
  iot: '#0d9488',
  other: '#64748b',
}

/** Side of the port square on multi-port devices; just big enough to fit the port number. */
const PORT_SIZE = 20
/** The selector carries the row fields in a single string (for shallow comparison); the separator character. */
const SEP = '\u0001'

/** Merges consecutive ports of the same type into one block (e.g. 24 copper + 4 SFP). */
function groupByKind(ports: Port[]): Port[][] {
  const groups: Port[][] = []
  for (const port of ports) {
    const last = groups[groups.length - 1]
    if (last && last[0].kind === port.kind) last.push(port)
    else groups.push([port])
  }
  return groups
}

/** Short name that fits the port square: "12" → "12", "SFP3" → "S3", "WAN1" → "W1". */
function shortName(name: string): string {
  if (/^\d+$/.test(name)) return name
  const match = /^([A-Za-zÇĞİÖŞÜçğıöşü])[^\d]*(\d+)$/.exec(name)
  return match ? `${match[1].toUpperCase()}${match[2]}` : name.slice(0, 3)
}

/** Abbreviates port names: 1,2,3,5 → "1–3, 5". Non-numeric names are written as they are. */
function portRanges(names: string[]): string {
  if (!names.every((n) => /^\d+$/.test(n))) return names.join(', ')
  const numbers = names.map(Number).sort((a, b) => a - b)
  const parts: string[] = []
  let start = numbers[0]
  let previous = numbers[0]
  for (let i = 1; i <= numbers.length; i++) {
    const current = numbers[i]
    if (current === previous + 1) {
      previous = current
      continue
    }
    parts.push(start === previous ? `${start}` : `${start}–${previous}`)
    start = previous = current
  }
  return parts.join(', ')
}

function portStyle(
  port: Port,
  vlans: Map<number, Vlan>,
  item: InventoryItem | undefined,
  selected: boolean,
  labeled: boolean,
): CSSProperties {
  const base: CSSProperties = {
    // The React Flow handle is a small absolutely positioned dot by default; we turn it into a grid cell.
    position: 'relative',
    inset: 'auto',
    transform: 'none',
    width: labeled ? 'auto' : PORT_SIZE,
    height: labeled ? 26 : PORT_SIZE,
    minWidth: 0,
    minHeight: 0,
    borderRadius: port.kind === 'rj45' ? 3 : labeled ? 7 : PORT_SIZE / 2,
    // WAN ports are set apart with a thick orange border.
    borderWidth: port.kind === 'wan' ? 2 : 1,
    borderStyle: 'solid',
    borderColor:
      port.kind === 'wan' ? '#d97706' : 'color-mix(in oklab, var(--foreground) 35%, transparent)',
    background: 'var(--muted)',
    color: 'var(--foreground)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: labeled ? '0 10px' : 0,
    fontSize: labeled ? 11 : 9,
    fontWeight: 600,
    lineHeight: 1,
    fontFamily: 'var(--font-mono, monospace)',
    whiteSpace: 'nowrap',
    cursor: 'crosshair',
    outline: selected ? '2px solid var(--ring)' : undefined,
    outlineOffset: 1,
  }
  if (port.mode === 'trunk') {
    // Trunk / uplink: dark background, light text.
    return {
      ...base,
      background: 'var(--foreground)',
      color: 'var(--background)',
      borderColor: 'var(--foreground)',
    }
  }
  // Color priority: the port's access VLAN, otherwise the attached device's group.
  const color =
    port.mode === 'access' && port.vlans.length
      ? (vlans.get(port.vlans[0])?.color ?? 'var(--muted-foreground)')
      : item
        ? GROUP_COLORS[item.group]
        : null
  if (!color) return base
  return {
    ...base,
    background: color,
    color: '#fff',
    borderColor: port.kind === 'wan' ? '#d97706' : color,
  }
}

/** Small titled section below the box. */
function Box({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-md border bg-background/60 px-2 py-1.5">
      <h4 className="mb-1 text-[9px] font-bold tracking-wider text-muted-foreground uppercase">
        {title}
      </h4>
      <div className="space-y-1">{children}</div>
    </section>
  )
}

/** Device types that show the VLANs' network address (subnet) below the box: the ones that are gateways. */
const GATEWAY_KINDS: readonly DeviceKind[] = ['router', 'firewall']

function VlanChip({
  id,
  vlans,
  showSubnet = false,
}: {
  id: number
  vlans: Map<number, Vlan>
  /** On router / firewall boxes the VLAN's IP network is also written inside the chip. */
  showSubnet?: boolean
}) {
  const vlan = vlans.get(id)
  return (
    <span
      className="rounded px-1 py-px font-mono text-[10px] font-semibold whitespace-nowrap text-white"
      style={{ background: vlan?.color ?? 'var(--muted-foreground)' }}
      title={[vlan?.name, vlan?.subnet].filter(Boolean).join(' · ')}
    >
      VLAN {id}
      {vlan?.name && <span className="font-sans font-medium"> {vlan.name}</span>}
      {showSubnet && vlan?.subnet && <span className="opacity-85"> · {vlan.subnet}</span>}
    </span>
  )
}

function DeviceNodeViewImpl({ id, data, selected }: NodeProps<DeviceNode>) {
  const { t } = useTranslation()
  const vlanList = useTopology((s) => s.vlans)
  const allItems = useTopology((s) => s.items)
  const selectedPorts = useTopology((s) => (s.selectedPorts?.nodeId === id ? s.selectedPorts : null))
  const selectedItemId = useTopology((s) => s.selectedItemId)
  const selectPort = useTopology((s) => s.selectPort)

  // Links attached to this box: direction, own port, remote device and port, the edge the link leaves from.
  // The fields are carried in a single string so that shallow comparison does not trigger
  // a re-render on changes in other boxes.
  const linkKeys = useTopology(
    useShallow((s) => {
      const self = nodeRect(s, id)
      return s.edges.flatMap((e) => {
        const outgoing = e.source === id
        if (!outgoing && e.target !== id) return []
        const portId = (outgoing ? e.sourceHandle : e.targetHandle) ?? ''
        const remoteId = outgoing ? e.target : e.source
        const remote = s.nodes.find((n) => n.id === remoteId)
        const remotePortId = outgoing ? e.targetHandle : e.sourceHandle
        const kind = data.ports.find((p) => p.id === portId)?.kind ?? 'rj45'
        const other = nodeRect(s, remoteId)
        return [
          [
            outgoing ? 'out' : 'in',
            portId,
            remote?.data.name ?? '?',
            remote?.data.ports.find((p) => p.id === remotePortId)?.name ?? '?',
            self && other ? chooseSide(kind, self, other) : 'bottom',
          ].join(SEP),
        ]
      })
    }),
  )
  const links = useMemo(
    () =>
      linkKeys.map((key) => {
        const [direction, portId, remoteName, remotePort, side] = key.split(SEP)
        return { direction, portId, remoteName, remotePort, side }
      }),
    [linkKeys],
  )
  // The edge links leave from, per port. Since the box is opaque and sits above the links, the box
  // itself draws the stretch from the port to the box edge (see topology/route.ts, exitOf).
  const exitSide = useMemo(() => new Map(links.map((l) => [l.portId, l.side])), [links])
  const linked = useMemo(() => new Set(links.map((l) => l.portId)), [links])

  const vlans = useMemo(() => new Map(vlanList.map((v) => [v.id, v])), [vlanList])
  // End devices plugged into this device's ports.
  const itemByPort = useMemo(() => {
    const map = new Map<string, InventoryItem>()
    for (const item of allItems) if (item.nodeId === id && item.portId) map.set(item.portId, item)
    return map
  }, [allItems, id])

  // Router and firewall ports are laid out side by side in a single row, without wrapping.
  const { labeled, twoRows, singleRow } = portLayout(data.kind, data.ports.length)
  const tint = deviceColor(data.color)
  // The model row and port strip take a very light tone of the header color; the descriptions below
  // keep the background color.
  const lightTint = tint ? { background: `color-mix(in oklab, ${tint} 50%, var(--device-bg))` } : undefined

  // Client rows: devices in the same group and VLAN form a single row ("Camera ×10 · VLAN 20 · port 1–10").
  // A device with no VLAN is counted in the default VLAN 1.
  const clients = new Map<string, { group: ItemGroup; vlan: number; ports: string[] }>()
  // Access ports with no device record or link, only a VLAN assigned.
  const vlanOnly = new Map<number, string[]>()
  for (const port of data.ports) {
    const access = port.mode === 'access' && port.vlans.length ? port.vlans[0] : null
    const item = itemByPort.get(port.id)
    if (item) {
      const vlan = item.vlan ?? access ?? DEFAULT_VLAN
      const key = `${item.group}/${vlan}`
      const entry = clients.get(key) ?? { group: item.group, vlan, ports: [] }
      entry.ports.push(port.name)
      clients.set(key, entry)
    } else if (access !== null && !linked.has(port.id)) {
      vlanOnly.set(access, [...(vlanOnly.get(access) ?? []), port.name])
    }
  }

  // Router / firewall: this device is the gateway of the VLANs. Every VLAN passing on any of its ports
  // (access or trunk) is listed separately, with its IP network and the ports it passes through.
  const gateway = GATEWAY_KINDS.includes(data.kind)
  const routed = new Map<number, string[]>()
  if (gateway) {
    for (const port of data.ports) {
      if (port.mode === 'unset') continue
      for (const vlanId of port.vlans) routed.set(vlanId, [...(routed.get(vlanId) ?? []), port.name])
    }
  }
  const routedList = [...routed].sort(([a], [b]) => a - b)

  const incoming = links.filter((l) => l.direction === 'in')
  const outgoing = links.filter((l) => l.direction === 'out')
  const hasFooter =
    links.length > 0 ||
    clients.size > 0 ||
    vlanOnly.size > 0 ||
    routed.size > 0 ||
    data.note.trim() !== ''

  /** A link row: own port, arrow, remote device and port, carried VLANs, speed. */
  const linkRow = (link: (typeof links)[number], index: number) => {
    const port = data.ports.find((p) => p.id === link.portId)
    const carried = port && port.mode !== 'unset' ? [...port.vlans].sort((a, b) => a - b) : []
    return (
      <div key={`${link.portId}-${index}`} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        <span className="rounded border px-1 font-mono text-[10px] font-bold">
          {data.name} · {port?.name ?? '?'}
        </span>
        <span className="text-muted-foreground">{link.direction === 'in' ? '←' : '→'}</span>
        <span className="font-mono text-[10px] font-semibold">
          {link.remoteName} · {link.remotePort}
        </span>
        {port?.mode === 'trunk' && (
          <span className="text-[9px] font-bold tracking-wide text-muted-foreground uppercase">
            trunk
          </span>
        )}
        {carried.map((vlanId) => (
          <VlanChip key={vlanId} id={vlanId} vlans={vlans} showSubnet={gateway} />
        ))}
        {port?.speed && (
          <span className="font-mono text-[10px] text-muted-foreground">{port.speed}</span>
        )}
      </div>
    )
  }

  return (
    <div
      className={cn(
        // w-max: the box width is set by its content, not by the canvas's current width; otherwise on a
        // narrow screen the ports wrap onto two rows and the end lines pass over the lower row.
        'device-box w-max overflow-hidden rounded-lg border-2 bg-(--device-bg) text-card-foreground shadow-sm',
        // The router box is slightly wider than the others.
        data.kind === 'router' ? 'min-w-64' : 'min-w-44',
        selected && 'ring-2 ring-ring',
      )}
      // When a color is set, the border is slightly darker than the header color (so light pastel / white
      // also stands out on the white canvas).
      style={{ borderColor: tint ? `color-mix(in oklab, ${tint} 78%, black)` : HEADER[data.kind] }}
    >
      <div
        // White text is unreadable on a pastel header; dark text is used.
        className={cn('relative z-10 flex items-center justify-between gap-3 px-3 py-1.5', tint ? 'text-slate-900' : 'text-white')}
        style={{ background: tint ?? HEADER[data.kind] }}
      >
        <span className="flex items-center gap-2">
          <BrandBadge vendor={data.vendor} />
          <span className="font-mono text-sm font-semibold">{data.name}</span>
        </span>
        <span className="text-[11px] opacity-90">{t(`kind.${data.kind}`)}</span>
      </div>

      <div
        className="relative z-10 flex items-baseline justify-between gap-3 bg-(--device-bg) px-3 pt-2 pb-1 text-[11px]"
        style={lightTint}
      >
        <span className="text-muted-foreground">
          {[data.vendor === 'Generic' ? '' : data.vendor, data.model].filter(Boolean).join(' ') ||
            t('catalog.ports', { count: data.ports.length })}
        </span>
        {data.ip && <span className="font-mono font-medium">{data.ip}</span>}
      </div>

      <div
        className={cn('nodrag flex items-end gap-3 px-3 pt-2 pb-4', singleRow ? 'flex-nowrap' : 'flex-wrap')}
        style={lightTint}
      >
        {groupByKind(data.ports).map((group) => (
          <div
            key={group[0].id}
            className={labeled ? cn('flex gap-1.5', !singleRow && 'flex-wrap') : 'grid gap-[3px]'}
            style={
              labeled
                ? undefined
                : {
                    gridTemplateRows: `repeat(${twoRows ? 2 : 1}, ${PORT_SIZE}px)`,
                    gridAutoFlow: 'column',
                    gridAutoColumns: PORT_SIZE,
                  }
            }
          >
            {group.map((port, index) => {
              const item = itemByPort.get(port.id)
              const isSelected =
                (selectedPorts?.portIds.includes(port.id) ?? false) ||
                (item !== undefined && item.id === selectedItemId)
              const facesUp = twoRows && index % 2 === 0
              const side = exitSide.get(port.id)
              // The lane the link runs in when leaving from the side: same as the calculation in route.ts (port order).
              const lane = data.ports.indexOf(port)
              const gutter = facesUp ? 3 + (lane % 2) * 3 : 5 + (lane % 3) * 4
              const leadColor =
                port.mode === 'access' && port.vlans.length
                  ? (vlans.get(port.vlans[0])?.color ?? 'var(--foreground)')
                  : 'var(--foreground)'
              return (
                <Handle
                  key={port.id}
                  id={port.id}
                  type="source"
                  position={facesUp ? Position.Top : Position.Bottom}
                  title={[
                    port.name,
                    port.speed,
                    item?.name,
                    describePort(port),
                    item?.description,
                    port.note,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  aria-label={item ? `${port.name} · ${item.name}` : port.name}
                  style={portStyle(port, vlans, item, isSelected, labeled)}
                  onClick={(event) => {
                    event.stopPropagation()
                    selectPort(id, port.id, event.shiftKey || event.ctrlKey || event.metaKey)
                  }}
                >
                  {/*
                    The end of a link leaving from the bottom, inside the box: from the port down to the
                    bottom edge. The box's overflow clipping determines its length; it passes behind the
                    sections below because they are opaque. For a port in the top row the line starts below
                    the square and passes behind the square in the lower row; the ends of the two rows are
                    offset horizontally.
                  */}
                  {side === 'bottom' && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-full w-[3px] -translate-x-1/2"
                      style={{
                        left: `calc(50% + ${rowOffset(facesUp ? Position.Top : Position.Bottom, twoRows)}px)`,
                        height: 800,
                        background: leadColor,
                      }}
                    />
                  )}
                  {/*
                    The end of a link leaving from the side, inside the box: from the port to the empty lane
                    beside the row, then left or right to the box edge. Its length is determined by the box's
                    overflow clipping.
                  */}
                  {(side === 'left' || side === 'right') && (
                    <>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-1/2 w-[3px] -translate-x-1/2"
                        style={{
                          [facesUp ? 'bottom' : 'top']: '100%',
                          height: gutter + 1.5,
                          background: leadColor,
                        }}
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute h-[3px]"
                        style={{
                          [facesUp ? 'bottom' : 'top']: `calc(100% + ${gutter - 1.5}px)`,
                          [side === 'left' ? 'right' : 'left']: 'calc(50% - 1.5px)',
                          width: 3000,
                          background: leadColor,
                        }}
                      />
                    </>
                  )}
                  {/* pointer-events-none: clicks and link dragging go to the handle itself. */}
                  <span className="pointer-events-none">
                    {labeled ? port.name : shortName(port.name)}
                    {labeled && port.speed && <span className="opacity-70"> {port.speed}</span>}
                  </span>
                </Handle>
              )
            })}
          </div>
        ))}
      </div>

      {hasFooter && (
        // w-0 + min-w-full: the lower section does not widen the box, it fits the width set by the ports.
        <div className="relative z-10 w-0 min-w-full space-y-1.5 border-t bg-(--device-bg) px-3 py-2.5 text-[11px]">
          {incoming.length > 0 && <Box title={t('node.incoming')}>{incoming.map(linkRow)}</Box>}
          {outgoing.length > 0 && <Box title={t('node.outgoing')}>{outgoing.map(linkRow)}</Box>}

          {clients.size > 0 && (
            <Box title={t('node.clients')}>
              {[...clients].map(([key, { group, vlan, ports }]) => (
                <div key={key} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span
                    className="rounded px-1.5 py-px text-[10px] font-semibold whitespace-nowrap text-white"
                    style={{ background: GROUP_COLORS[group] }}
                  >
                    {t(`group.${group}`)} ×{ports.length}
                  </span>
                  <VlanChip id={vlan} vlans={vlans} />
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {t('node.ports')} {portRanges(ports)}
                  </span>
                </div>
              ))}
            </Box>
          )}

          {/* Router / firewall: VLAN, IP network and the ports it passes through. On other boxes, only empty
              ports with a VLAN. */}
          {gateway && routedList.length > 0 && (
            <Box title={t('node.vlanNetworks')}>
              {routedList.map(([vlanId, ports]) => {
                const vlan = vlans.get(vlanId)
                return (
                  <div key={vlanId} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <VlanChip id={vlanId} vlans={vlans} />
                    {vlan?.subnet ? (
                      <span className="rounded border px-1 font-mono text-[10px] font-semibold">
                        {vlan.subnet}
                      </span>
                    ) : (
                      <span className="text-[10px] text-muted-foreground italic">
                        {t('node.noSubnet')}
                      </span>
                    )}
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {portRanges(ports)}
                    </span>
                  </div>
                )
              })}
            </Box>
          )}

          {!gateway && vlanOnly.size > 0 && (
            <Box title={t('node.vlans')}>
              {[...vlanOnly].map(([vlanId, ports]) => (
                <div key={vlanId} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <VlanChip id={vlanId} vlans={vlans} />
                  <span className="font-mono text-[10px] text-muted-foreground">
                    ×{ports.length} · {t('node.ports')} {portRanges(ports)}
                  </span>
                </div>
              ))}
            </Box>
          )}

          {data.note.trim() !== '' && (
            <p className="whitespace-pre-wrap text-muted-foreground">{data.note}</p>
          )}
        </div>
      )}
    </div>
  )
}

export const DeviceNodeView = memo(DeviceNodeViewImpl)
