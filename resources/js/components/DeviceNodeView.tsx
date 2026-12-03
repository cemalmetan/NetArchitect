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
 * Başlıktaki küçük marka rozeti: markanın logosu; markasız / "Generic" cihazda varsayılan logo;
 * logosu olmayan markada marka adı. Beyaz zemin, renkli başlık üstünde logoyu okunur kılar.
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

/** Çok portlu cihazlarda port karesinin kenarı; içine port numarası sığacak kadar. */
const PORT_SIZE = 20
/** Seçici, satır alanlarını tek metinde taşır (yüzeysel karşılaştırma için); ayırıcı karakter. */
const SEP = '\u0001'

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

/** Port karesine sığan kısa ad: "12" → "12", "SFP3" → "S3", "WAN1" → "W1". */
function shortName(name: string): string {
  if (/^\d+$/.test(name)) return name
  const match = /^([A-Za-zÇĞİÖŞÜçğıöşü])[^\d]*(\d+)$/.exec(name)
  return match ? `${match[1].toUpperCase()}${match[2]}` : name.slice(0, 3)
}

/** Port adlarını kısaltır: 1,2,3,5 → "1–3, 5". Sayı olmayan adlar olduğu gibi yazılır. */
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
    // React Flow tutamacı varsayılan olarak mutlak konumlu küçük bir noktadır; ızgara hücresine çeviriyoruz.
    position: 'relative',
    inset: 'auto',
    transform: 'none',
    width: labeled ? 'auto' : PORT_SIZE,
    height: labeled ? 26 : PORT_SIZE,
    minWidth: 0,
    minHeight: 0,
    borderRadius: port.kind === 'rj45' ? 3 : labeled ? 7 : PORT_SIZE / 2,
    // WAN portları kalın turuncu çerçeveyle ayrılır.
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
    // Trunk / uplink: koyu zemin, açık yazı.
    return {
      ...base,
      background: 'var(--foreground)',
      color: 'var(--background)',
      borderColor: 'var(--foreground)',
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

/** Kutunun altındaki başlıklı küçük bölüm. */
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

/** VLAN'ların ağ adresini (subnet) kutunun altında gösteren cihaz türleri: ağ geçidi olanlar. */
const GATEWAY_KINDS: readonly DeviceKind[] = ['router', 'firewall']

function VlanChip({
  id,
  vlans,
  showSubnet = false,
}: {
  id: number
  vlans: Map<number, Vlan>
  /** Router / firewall kutularında VLAN'ın IP ağı da çipin içinde yazar. */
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

  // Bu kutuya bağlı hatlar: yön, kendi portu, karşı cihaz ve karşı port, hattın çıktığı kenar.
  // Alanlar tek metinde taşınır ki yüzeysel karşılaştırma başka kutulardaki değişikliklerde
  // yeniden çizdirmesin.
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
  // Hatların çıktığı kenar, porta göre. Kutu opak ve hatların üstünde olduğu için porttan kutu
  // kenarına kadar olan ucu kutu kendisi çizer (bkz. topology/route.ts, exitOf).
  const exitSide = useMemo(() => new Map(links.map((l) => [l.portId, l.side])), [links])
  const linked = useMemo(() => new Set(links.map((l) => l.portId)), [links])

  const vlans = useMemo(() => new Map(vlanList.map((v) => [v.id, v])), [vlanList])
  // Bu cihazın portlarına takılı uç cihazlar.
  const itemByPort = useMemo(() => {
    const map = new Map<string, InventoryItem>()
    for (const item of allItems) if (item.nodeId === id && item.portId) map.set(item.portId, item)
    return map
  }, [allItems, id])

  // Router ve firewall portları kırılmadan tek sırada, yan yana dizilir.
  const { labeled, twoRows, singleRow } = portLayout(data.kind, data.ports.length)
  const tint = deviceColor(data.color)
  // Model satırı ve port şeridi başlık renginin çok açık tonunu alır; alttaki açıklamalar zemin renginde kalır.
  const lightTint = tint ? { background: `color-mix(in oklab, ${tint} 50%, var(--device-bg))` } : undefined

  // Client satırları: aynı grup ve VLAN'daki cihazlar tek satır ("Kamera ×10 · VLAN 20 · port 1–10").
  // VLAN'ı verilmemiş cihaz varsayılan VLAN 1'de sayılır.
  const clients = new Map<string, { group: ItemGroup; vlan: number; ports: string[] }>()
  // Cihaz kaydı ve hattı olmayan, yalnızca VLAN verilmiş access portlar.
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

  // Router / firewall: VLAN'ların ağ geçidi bu cihazdır. Herhangi bir portunda (access ya da trunk)
  // geçen her VLAN, IP ağıyla ve hangi portlardan geçtiğiyle ayrı listelenir.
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

  /** Bir hat satırı: kendi portu, ok, karşı cihaz ve port, taşınan VLAN'lar, hız. */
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
        // w-max: kutu genişliği tuvalin o anki genişliğine göre değil içeriğe göre belirlenir;
        // aksi hâlde dar ekranda portlar iki satıra kırılır ve uç çizgileri alt satırın üstünden geçer.
        'device-box w-max overflow-hidden rounded-lg border-2 bg-(--device-bg) text-card-foreground shadow-sm',
        // Router kutusu diğerlerinden biraz geniş.
        data.kind === 'router' ? 'min-w-64' : 'min-w-44',
        selected && 'ring-2 ring-ring',
      )}
      // Renk verilmişse çerçeve başlık renginin biraz koyusu (açık pastel / beyaz da beyaz tuvalde seçilsin).
      style={{ borderColor: tint ? `color-mix(in oklab, ${tint} 78%, black)` : HEADER[data.kind] }}
    >
      <div
        // Pastel başlıkta beyaz yazı okunmaz; koyu yazı kullanılır.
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
              // Yandan çıkışta hattın yürüdüğü şerit: route.ts içindeki hesapla aynı (port sırası).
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
                    Alttan çıkan hattın kutu içindeki ucu: porttan aşağı, alt kenara kadar. Kutunun
                    taşma kırpması boyunu belirler; alttaki bölümler opak olduğu için arkalarından
                    geçer. Üst sıradaki port için çizgi karenin altından başlar ve alt sıradaki
                    karenin arkasından geçer; iki sıranın uçları yatayda birbirinden kaydırılır.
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
                    Yandan çıkan hattın kutu içindeki ucu: porttan sıranın yanındaki boş şeride, oradan
                    sola ya da sağa kutu kenarına. Uzunluğu kutunun taşma kırpması belirler.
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
                  {/* pointer-events-none: tıklama ve hat çekme tutamacın kendisine gitsin. */}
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
        // w-0 + min-w-full: alt bölüm kutuyu genişletmez, portların belirlediği genişliğe sığar.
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

          {/* Router / firewall: VLAN, IP ağı ve geçtiği portlar. Diğer kutularda yalnızca VLAN'lı boş portlar. */}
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
