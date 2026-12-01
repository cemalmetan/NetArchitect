import type { Edge, Node } from '@xyflow/react'

// ---- Tuvaldeki cihazlar (altyapı) ------------------------------------------

export const DEVICE_KINDS = [
  'wan',
  'modem',
  'firewall',
  'router',
  'switch',
  'server',
  'pbx',
  'nvr',
  'ap',
  'camera',
  'phone',
  'pc',
  'iot',
  'other',
] as const
export type DeviceKind = (typeof DEVICE_KINDS)[number]

export type PortKind = 'rj45' | 'sfp' | 'sfp+' | 'wan'
export type PortMode = 'unset' | 'access' | 'trunk'

export interface Port {
  id: string
  name: string
  kind: PortKind
  mode: PortMode
  /** access: tek VLAN; trunk: taşınan VLAN listesi */
  vlans: number[]
  note: string
}

export interface Vlan {
  /** 802.1Q VLAN numarası */
  id: number
  name: string
  subnet: string
  color: string
}

// React Flow, düğüm verisinin Record<string, unknown> olmasını ister; bu yüzden interface değil type.
export type DeviceData = {
  kind: DeviceKind
  name: string
  vendor: string
  model: string
  ip: string
  /** Yönetim VLAN'ı (switch) ya da cihazın bulunduğu VLAN. */
  vlan: number | null
  serial: string
  note: string
  images: string[]
  ports: Port[]
}
/** Lokasyona ait cihazlarda `parentId` lokasyonun kimliğidir ve konum çerçeveye göredir. */
export type DeviceNode = Node<DeviceData, 'device'>

// ---- Lokasyonlar ------------------------------------------------------------

export type LocationData = {
  name: string
  description: string
  images: string[]
}
/** Tuvalde kesikli çerçeve olarak çizilen bölge (Restoran, Yeni Otel…). */
export type LocationNode = Node<LocationData, 'location'>

export type CanvasNode = DeviceNode | LocationNode

// ---- Envanter: lokasyondaki uç cihazlar -------------------------------------

/**
 * Lokasyona eklenebilen cihaz grupları. Modem, fiber WAN, firewall ve switch her zaman tuvalde
 * portlu kutu olur. Diğerleri isteğe bağlı: portlu kutu olarak ya da bir switch portuna atanan
 * liste kaydı olarak eklenir.
 */
export const ITEM_GROUPS = [
  'modem',
  'wan',
  'firewall',
  'switch',
  'nvr',
  'pbx',
  'server',
  'camera',
  'pc',
  'phone',
  'iot',
  'wifi',
  'other',
] as const
export type ItemGroup = (typeof ITEM_GROUPS)[number]

/** Her zaman tuvalde portlu kutu olarak oluşturulan gruplar. */
export const NODE_GROUPS = ['modem', 'wan', 'firewall', 'switch'] as const satisfies readonly ItemGroup[]
export function isNodeGroup(group: ItemGroup): group is (typeof NODE_GROUPS)[number] {
  return (NODE_GROUPS as readonly ItemGroup[]).includes(group)
}

/** Grubun tuvaldeki kutu türü. */
export function groupKind(group: ItemGroup): DeviceKind {
  return group === 'wifi' ? 'ap' : group
}

/** Kutu olarak eklerken önerilen LAN / WAN port sayıları. */
export const DEFAULT_PORTS: Record<ItemGroup, { lan: number; wan: number }> = {
  modem: { lan: 4, wan: 1 },
  wan: { lan: 0, wan: 1 },
  firewall: { lan: 4, wan: 2 },
  switch: { lan: 24, wan: 0 },
  nvr: { lan: 1, wan: 0 },
  pbx: { lan: 1, wan: 0 },
  server: { lan: 2, wan: 0 },
  camera: { lan: 1, wan: 0 },
  pc: { lan: 1, wan: 0 },
  phone: { lan: 1, wan: 0 },
  iot: { lan: 1, wan: 0 },
  wifi: { lan: 1, wan: 0 },
  other: { lan: 1, wan: 0 },
}

/** Kutu için port listesi: önce WAN'lar, sonra LAN'lar. Switch'te LAN portları yalnızca numaradır. */
export function buildPorts(kind: DeviceKind, lan: number, wan: number): Port[] {
  const make = (id: string, name: string, portKind: PortKind): Port => ({
    id,
    name,
    kind: portKind,
    mode: 'unset',
    vlans: [],
    note: '',
  })
  const lanPrefix = kind === 'switch' ? '' : 'LAN'
  return [
    ...Array.from({ length: wan }, (_, i) => make(`w${i}`, `WAN${i + 1}`, 'wan')),
    ...Array.from({ length: lan }, (_, i) => make(`p${i}`, `${lanPrefix}${i + 1}`, 'rj45')),
  ]
}

export interface InventoryItem {
  id: string
  locationId: string
  group: ItemGroup
  name: string
  ip: string
  vlan: number | null
  serial: string
  /** Cihazın lokasyon içindeki yeri (ör. "Otopark girişi, direk 3"). */
  description: string
  images: string[]
  /** Bağlı olduğu switch ve port; atanmamışsa null. */
  nodeId: string | null
  portId: string | null
}

export const GROUP_COLORS: Record<ItemGroup, string> = {
  modem: '#9a3412',
  wan: '#b45309',
  firewall: '#b91c1c',
  switch: '#1e3a8a',
  nvr: '#be123c',
  pbx: '#7e22ce',
  server: '#334155',
  camera: '#ea580c',
  pc: '#2563eb',
  phone: '#7c3aed',
  iot: '#0d9488',
  wifi: '#16a34a',
  other: '#64748b',
}

/** Ad verilmeden ya da çoklu eklemede kullanılan önekler: KAM-01, PC-02… */
export const GROUP_PREFIX: Record<ItemGroup, string> = {
  modem: 'MDM',
  wan: 'WAN',
  firewall: 'FW',
  switch: 'SW',
  nvr: 'NVR',
  pbx: 'SNT',
  server: 'SRV',
  camera: 'KAM',
  pc: 'PC',
  phone: 'TEL',
  iot: 'IOT',
  wifi: 'AP',
  other: 'CHZ',
}

/** Otomatik eklenen switch boyutları. */
export const SWITCH_SIZES = [8, 16, 24, 48] as const

// ---- Hatlar -----------------------------------------------------------------

export const LINK_TYPES = ['primary', 'secondary', 'reserve', 'wan'] as const
export type LinkType = (typeof LINK_TYPES)[number]

export type LinkData = {
  linkType: LinkType
  /** Boşsa etiket port adlarından üretilir. */
  label: string
}
export type LinkEdge = Edge<LinkData, 'link'>

// ---- Katalog ----------------------------------------------------------------

export interface PortGroup {
  prefix: string | null
  count: number
  kind: PortKind
  start?: number
}

export interface DeviceModel {
  id: number
  user_id: number | null
  kind: DeviceKind
  vendor: string
  model: string
  ports: PortGroup[]
}

// ---- İş akışı ---------------------------------------------------------------

/** Kalıcı kural (ör. "VLAN 1022 sadece fiber 2'den geçer"). */
export interface Rule {
  id: string
  text: string
}

/** Sıralı, işaretlenebilir geçiş adımı. */
export interface Task {
  id: string
  text: string
  done: boolean
}

// ---- Proje belgesi ----------------------------------------------------------

export interface ProjectDoc {
  vlans: Vlan[]
  nodes: DeviceNode[]
  edges: LinkEdge[]
  locations?: LocationNode[]
  items?: InventoryItem[]
  rules?: Rule[]
  tasks?: Task[]
}

export const VLAN_COLORS = [
  '#1e40af',
  '#ea580c',
  '#7c3aed',
  '#059669',
  '#0891b2',
  '#db2777',
  '#ca8a04',
  '#475569',
]

export const LINK_STYLES: Record<LinkType, { stroke: string; width: number; dash?: string }> = {
  primary: { stroke: 'var(--foreground)', width: 3 },
  secondary: { stroke: '#ea580c', width: 2.5, dash: '7 5' },
  reserve: { stroke: 'var(--muted-foreground)', width: 2, dash: '2 5' },
  wan: { stroke: '#b45309', width: 2 },
}

export function expandPorts(groups: PortGroup[]): Port[] {
  let index = 0
  return groups.flatMap((group) =>
    Array.from({ length: group.count }, (_, i) => ({
      id: `p${index++}`,
      name: `${group.prefix ?? ''}${(group.start ?? 1) + i}`,
      kind: group.kind,
      mode: 'unset' as const,
      vlans: [],
      note: '',
    })),
  )
}

/** "access 1022", "trunk 1,1023" ya da yapılandırılmamışsa boş metin. */
export function describePort(port: Port | undefined): string {
  if (!port || port.mode === 'unset' || port.vlans.length === 0) return ''
  if (port.mode === 'access') return `access ${port.vlans[0]}`
  return `trunk ${[...port.vlans].sort((a, b) => a - b).join(',')}`
}

/**
 * `count` cihaz için eklenecek switch boyutları. Her switch'in son portu uplink için ayrılır,
 * bu yüzden N portlu switch N-1 cihaz alır. Ör. 30 cihaz → [48], 60 cihaz → [48, 16].
 */
export function planSwitches(count: number): number[] {
  const sizes: number[] = []
  let remaining = count
  const largest = SWITCH_SIZES[SWITCH_SIZES.length - 1]
  while (remaining > 0) {
    const size = SWITCH_SIZES.find((s) => s - 1 >= remaining) ?? largest
    sizes.push(size)
    remaining -= size - 1
  }
  return sizes
}

export function newId(): string {
  // crypto.randomUUID yalnızca güvenli bağlamda (https ya da localhost) vardır;
  // http://net.localhost.com gibi adreslerde tanımsızdır. getRandomValues her yerde çalışır.
  const bytes = crypto.getRandomValues(new Uint8Array(4))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
