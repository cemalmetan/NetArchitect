import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import { memo, useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { useTopology } from '@/stores/topology'
import { DEFAULT_VLAN, GROUP_COLORS, describePort } from '@/topology/types'
import type { DeviceKind, DeviceNode, InventoryItem, ItemGroup, Port, Vlan } from '@/topology/types'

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

const PORT_SIZE = 14
/** Bu sayıya kadar portu olan cihazlarda portlar adlarıyla (WAN1, LAN2…) gösterilir. */
const LABELED_MAX = 8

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
  labeled: boolean,
): CSSProperties {
  const base: CSSProperties = {
    // React Flow tutamacı varsayılan olarak mutlak konumlu küçük bir noktadır; ızgara hücresine çeviriyoruz.
    position: 'relative',
    inset: 'auto',
    transform: 'none',
    width: labeled ? 'auto' : PORT_SIZE,
    height: labeled ? 26 : PORT_SIZE,
    minWidth: 0,
    minHeight: 0,
    borderRadius: port.kind === 'rj45' ? 3 : 7,
    // WAN portları kalın turuncu çerçeveyle ayrılır.
    borderWidth: port.kind === 'wan' ? 2 : 1,
    borderStyle: 'solid',
    borderColor:
      port.kind === 'wan' ? '#d97706' : 'color-mix(in oklab, var(--foreground) 35%, transparent)',
    background: 'var(--muted)',
    color: 'var(--foreground)',
    ...(labeled
      ? {
          display: 'flex',
          alignItems: 'center',
          padding: '0 10px',
          fontSize: 11,
          fontWeight: 600,
          lineHeight: 1,
          fontFamily: 'var(--font-mono, monospace)',
          whiteSpace: 'nowrap' as const,
        }
      : {}),
    cursor: 'crosshair',
    outline: selected ? '2px solid var(--ring)' : undefined,
    outlineOffset: 1,
  }
  if (port.mode === 'trunk') {
    // Trunk / uplink: koyu zemin, içte açık halka (örnek şemadaki gösterim).
    return {
      ...base,
      background: 'var(--foreground)',
      color: 'var(--background)',
      borderColor: 'var(--foreground)',
      // Etiketli gösterimde iç halka yazıyı kapatacağı için yalnızca koyu zemin kullanılır.
      boxShadow: labeled
        ? undefined
        : 'inset 0 0 0 2px var(--foreground), inset 0 0 0 4px var(--background)',
    }
  }
  // Renk önceliği: portun access VLAN'ı, yoksa takılı cihazın grubu.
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

function DeviceNodeViewImpl({ id, data, selected }: NodeProps<DeviceNode>) {
  const { t } = useTranslation()
  const vlanList = useTopology((s) => s.vlans)
  const allItems = useTopology((s) => s.items)
  const selectedPorts = useTopology((s) => (s.selectedPorts?.nodeId === id ? s.selectedPorts : null))
  const selectedItemId = useTopology((s) => s.selectedItemId)
  const selectPort = useTopology((s) => s.selectPort)

  // Kablo takılı portlar. Hat, kutunun kenarından başlar (bkz. LinkEdgeView); port ile kenar
  // arasını kutu kendisi çizer ki çizgi alttaki yazıların üstünden değil arkasından geçsin.
  const linked = useTopology(
    useShallow((s) =>
      s.edges.flatMap((e) => [
        ...(e.source === id && e.sourceHandle ? [e.sourceHandle] : []),
        ...(e.target === id && e.targetHandle ? [e.targetHandle] : []),
      ]),
    ),
  )

  const vlans = useMemo(() => new Map(vlanList.map((v) => [v.id, v])), [vlanList])
  // Bu cihazın portlarına takılı uç cihazlar.
  const itemByPort = useMemo(() => {
    const map = new Map<string, InventoryItem>()
    for (const item of allItems) if (item.nodeId === id && item.portId) map.set(item.portId, item)
    return map
  }, [allItems, id])

  const labeled = data.ports.length <= LABELED_MAX
  const twoRows = !labeled

  // Rozetler: takılı cihazlar gruba göre ("Kamera ×14"); cihaz kaydı olmayan access portlar VLAN'a göre.
  // Aynı gruptaki cihazlar farklı VLAN'lardaysa ayrı rozet olur: "Kamera ×10 · VLAN 20".
  // VLAN'ı verilmemiş cihaz varsayılan VLAN 1'de sayılır.
  const groupCounts = new Map<string, { group: ItemGroup; vlan: number; count: number }>()
  const vlanCounts = new Map<number, number>()
  for (const port of data.ports) {
    const item = itemByPort.get(port.id)
    if (item) {
      const vlan =
        item.vlan ?? (port.mode === 'access' && port.vlans.length ? port.vlans[0] : DEFAULT_VLAN)
      const key = `${item.group}/${vlan}`
      const entry = groupCounts.get(key) ?? { group: item.group, vlan, count: 0 }
      entry.count++
      groupCounts.set(key, entry)
    } else if (port.mode === 'access' && port.vlans.length) {
      vlanCounts.set(port.vlans[0], (vlanCounts.get(port.vlans[0]) ?? 0) + 1)
    }
  }
  const hasBadges = groupCounts.size > 0 || vlanCounts.size > 0

  return (
    <div
      className={cn(
        // w-max: kutu genişliği tuvalin o anki genişliğine göre değil içeriğe göre belirlenir;
        // aksi hâlde dar ekranda portlar iki satıra kırılır ve uç çizgileri alt satırın üstünden geçer.
        'w-max min-w-44 overflow-hidden rounded-lg border-2 bg-card text-card-foreground shadow-sm',
        selected && 'ring-2 ring-ring',
      )}
      style={{ borderColor: HEADER[data.kind] }}
    >
      <div
        className="relative z-10 flex items-baseline justify-between gap-3 px-3 py-1.5 text-white"
        style={{ background: HEADER[data.kind] }}
      >
        <span className="font-mono text-sm font-semibold">{data.name}</span>
        <span className="text-[11px] opacity-90">{t(`kind.${data.kind}`)}</span>
      </div>

      <div className="relative z-10 flex items-baseline justify-between gap-3 bg-card px-3 pt-2 pb-1 text-[11px]">
        <span className="text-muted-foreground">
          {[data.vendor === 'Generic' ? '' : data.vendor, data.model].filter(Boolean).join(' ') ||
            t('catalog.ports', { count: data.ports.length })}
        </span>
        {data.ip && <span className="font-mono font-medium">{data.ip}</span>}
      </div>

      <div className="nodrag flex flex-wrap items-end gap-3 px-3 pt-2 pb-4">
        {groupByKind(data.ports).map((group) => (
          <div
            key={group[0].id}
            className={labeled ? 'flex flex-wrap gap-1.5' : 'grid gap-[3px]'}
            style={
              labeled
                ? undefined
                : {
                    gridTemplateRows: `repeat(2, ${PORT_SIZE}px)`,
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
                  {/* Porttan kutu kenarına uzanan uç; kutunun taşma kırpması boyunu belirler. */}
                  {linked.includes(port.id) && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1/2 w-[3px] -translate-x-1/2"
                      style={{
                        [facesUp ? 'bottom' : 'top']: '100%',
                        height: 400,
                        background: leadColor,
                      }}
                    />
                  )}
                  {/* pointer-events-none: tıklama ve hat çekme tutamacın kendisine gitsin. */}
                  {labeled && (
                    <span className="pointer-events-none">
                      {port.name}
                      {port.speed && <span className="opacity-70"> {port.speed}</span>}
                    </span>
                  )}
                </Handle>
              )
            })}
          </div>
        ))}
      </div>

      {(hasBadges || data.note) && (
        <div className="relative z-10 space-y-1.5 border-t bg-card px-3 py-2.5">
          {hasBadges && (
            <div className="flex max-w-96 flex-wrap gap-1.5">
              {[...groupCounts].map(([key, { group, vlan, count }]) => (
                // İki parçalı rozet: solda grup ve adet, sağda VLAN (kendi renginde).
                <span
                  key={key}
                  className="flex overflow-hidden rounded text-[11px] font-semibold text-white"
                  title={vlans.get(vlan)?.name ? `VLAN ${vlan} · ${vlans.get(vlan)?.name}` : `VLAN ${vlan}`}
                >
                  <span className="px-1.5 py-0.5" style={{ background: GROUP_COLORS[group] }}>
                    {t(`group.${group}`)} ×{count}
                  </span>
                  <span
                    className="px-1.5 py-0.5 font-mono"
                    style={{ background: vlans.get(vlan)?.color ?? 'var(--muted-foreground)' }}
                  >
                    VLAN {vlan}
                  </span>
                </span>
              ))}
              {[...vlanCounts].map(([vlanId, count]) => (
                // Cihaz kaydı olmayan access portlar: VLAN numarası, adı ve port sayısı.
                <span
                  key={vlanId}
                  className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-white"
                  style={{ background: vlans.get(vlanId)?.color ?? 'var(--muted-foreground)' }}
                >
                  <span className="font-mono">VLAN {vlanId}</span>
                  {vlans.get(vlanId)?.name && <> · {vlans.get(vlanId)?.name}</>} ×{count}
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
