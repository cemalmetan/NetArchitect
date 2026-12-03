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

/** VLAN'ı belirtilmemiş cihazların sayıldığı varsayılan VLAN. */
export const DEFAULT_VLAN = 1

/** Port hızı; boş metin "belirtilmedi" demektir. */
export const PORT_SPEEDS = ['100M', '1G', '2.5G', '5G', '10G', '25G', '40G', '50G', '100G', '200G', '400G'] as const
export type PortSpeed = (typeof PORT_SPEEDS)[number] | ''

export interface Port {
  id: string
  name: string
  kind: PortKind
  /** Port hızı (100M … 40G). Eski kayıtlarda bulunmayabilir. */
  speed?: PortSpeed
  /** PoE portu (katalogdan gelir). */
  poe?: boolean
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
  /** Cihazın yönetim arayüzü giriş bilgileri (not amaçlı). */
  username: string
  password: string
  note: string
  images: string[]
  ports: Port[]
  /** Kutunun zemin rengi (#rrggbb, pastel paletten). Boşsa temanın rengi. */
  color?: string
}
/** Lokasyona ait cihazlarda `parentId` lokasyonun kimliğidir ve konum çerçeveye göredir. */
export type DeviceNode = Node<DeviceData, 'device'>

// ---- Lokasyonlar ------------------------------------------------------------

export type LocationData = {
  name: string
  description: string
  images: string[]
  /**
   * Kilitli çerçeve taşınamaz ve elle boyutlandırılamaz; içindeki kutular çerçevenin dışına
   * sürüklenemez (yine de içeride taşınıp düzenlenebilirler).
   */
  locked: boolean
}
/** Tuvalde kesikli çerçeve olarak çizilen bölge (Restoran, Yeni Otel…). */
export type LocationNode = Node<LocationData, 'location'>

export type CanvasNode = DeviceNode | LocationNode

// ---- Envanter: lokasyondaki uç cihazlar -------------------------------------

/**
 * Ağ cihazları: her zaman tuvalde portlu kutu olur (dolaptaki router, modem, firewall, switch
 * ve dışarıdan gelen fiber WAN hattı).
 */
export const DEVICE_GROUPS = ['router', 'modem', 'firewall', 'switch', 'wan'] as const

/**
 * Client cihazları: varsayılan olarak bir switch portuna atanan liste kaydıdır; istenirse
 * portlu kutu olarak da eklenebilir (server, santral gibi).
 */
export const CLIENT_GROUPS = [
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

export const ITEM_GROUPS = [...DEVICE_GROUPS, ...CLIENT_GROUPS] as const
export type ItemGroup = (typeof ITEM_GROUPS)[number]

/** Her zaman tuvalde portlu kutu olarak oluşturulan gruplar. */
export function isNodeGroup(group: ItemGroup): group is (typeof DEVICE_GROUPS)[number] {
  return (DEVICE_GROUPS as readonly ItemGroup[]).includes(group)
}

/** Grubun tuvaldeki kutu türü. */
export function groupKind(group: ItemGroup): DeviceKind {
  return group === 'wifi' ? 'ap' : group
}

export interface PortCounts {
  lan: number
  wan: number
  sfp: number
  /** Eklenen SFP portlarının hızı. */
  speed: PortSpeed
}

/** Kutu olarak eklerken önerilen port sayıları. */
export const DEFAULT_PORTS: Record<ItemGroup, PortCounts> = {
  router: { lan: 4, wan: 1, sfp: 0, speed: '1G' },
  modem: { lan: 4, wan: 1, sfp: 0, speed: '1G' },
  firewall: { lan: 4, wan: 2, sfp: 0, speed: '1G' },
  switch: { lan: 24, wan: 0, sfp: 4, speed: '1G' },
  wan: { lan: 0, wan: 1, sfp: 0, speed: '1G' },
  nvr: { lan: 1, wan: 0, sfp: 0, speed: '1G' },
  pbx: { lan: 1, wan: 0, sfp: 0, speed: '1G' },
  server: { lan: 2, wan: 0, sfp: 0, speed: '10G' },
  camera: { lan: 1, wan: 0, sfp: 0, speed: '1G' },
  pc: { lan: 1, wan: 0, sfp: 0, speed: '1G' },
  phone: { lan: 1, wan: 0, sfp: 0, speed: '1G' },
  iot: { lan: 1, wan: 0, sfp: 0, speed: '1G' },
  wifi: { lan: 1, wan: 0, sfp: 0, speed: '1G' },
  other: { lan: 1, wan: 0, sfp: 0, speed: '1G' },
}

/**
 * Kutu için port listesi: önce WAN'lar, sonra LAN'lar, en sonda SFP'ler.
 * Switch'te LAN portları yalnızca numaradır.
 */
export function buildPorts(kind: DeviceKind, counts: PortCounts): Port[] {
  const make = (id: string, name: string, portKind: PortKind, speed?: PortSpeed): Port => ({
    id,
    name,
    kind: portKind,
    ...(speed ? { speed } : {}),
    mode: 'unset',
    vlans: [],
    note: '',
  })
  const lanPrefix = kind === 'switch' ? '' : 'LAN'
  return [
    ...Array.from({ length: counts.wan }, (_, i) => make(`w${i}`, `WAN${i + 1}`, 'wan')),
    ...Array.from({ length: counts.lan }, (_, i) => make(`p${i}`, `${lanPrefix}${i + 1}`, 'rj45')),
    ...Array.from({ length: counts.sfp }, (_, i) =>
      // Switch'te SFP'ler bakır portların devamı olarak numaralanır: 24 LAN → SFP25, SFP26…
      make(`s${i}`, `SFP${(kind === 'switch' ? counts.lan : 0) + i + 1}`, 'sfp', counts.speed),
    ),
  ]
}

export interface InventoryItem {
  id: string
  locationId: string
  group: ItemGroup
  name: string
  ip: string
  vlan: number | null
  vendor: string
  model: string
  serial: string
  mac: string
  /** Cihazın yönetim arayüzü giriş bilgileri (not amaçlı; proje verisi veritabanında şifreli). */
  username: string
  password: string
  /** Cihazın lokasyon içindeki yeri (ör. "Otopark girişi, direk 3"). */
  description: string
  images: string[]
  /** Bağlı olduğu switch ve port; atanmamışsa null. */
  nodeId: string | null
  portId: string | null
}

export const GROUP_COLORS: Record<ItemGroup, string> = {
  router: '#b45309',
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
  router: 'RT',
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
  /**
   * Kullanıcının eklediği kırılma noktaları (tuval koordinatı). Boşsa hat otomatik çizilir;
   * doluysa sırayla bu noktalardan geçer.
   */
  points?: { x: number; y: number }[]
  /** Etiketin durduğu parçanın sırası (uçlar dahil nokta dizisinde); yalnızca `points` doluyken anlamlı. */
  labelAt?: number
}
export type LinkEdge = Edge<LinkData, 'link'>

// ---- Katalog ----------------------------------------------------------------

export interface PortGroup {
  prefix: string | null
  count: number
  kind: PortKind
  start?: number
  speed?: PortSpeed
  /** Bu gruptaki portlar PoE verir (switch) ya da PoE ile beslenir (AP, kamera, telefon). */
  poe?: boolean
}

/** Katalogdaki ürün. `user_id` boşsa ana liste ürünüdür. */
export interface DeviceModel {
  id: number
  user_id: number | null
  kind: DeviceKind
  vendor: string
  model: string
  description: string | null
  ports: PortGroup[]
  /** Toplam PoE gücü (W). */
  poe_budget: number | null
  datasheet_url: string | null
  image: string | null
}

/** Ürün markası; ürünlere adıyla (DeviceModel.vendor) bağlanır. */
export interface Brand {
  id: number
  name: string
  logo: string | null
  website: string | null
}

/** Marka adı eşleştirmesi büyük / küçük harfe duyarsızdır. */
export const brandKey = (name: string) => name.trim().toLocaleLowerCase('en')

/** Markası olmayan (genel) cihazların varsayılan logosu. */
export const GENERIC_LOGO = '/images/brands/generic.svg'

/** Markasız ya da "Generic" cihaz mı? */
export const isGenericVendor = (vendor: string) => vendor.trim() === '' || brandKey(vendor) === 'generic'

export function findBrand(brands: Brand[], vendor: string): Brand | undefined {
  const key = brandKey(vendor)
  return brands.find((b) => brandKey(b.name) === key)
}

/** Katalog ürünü kısa port özeti: "24× 1G PoE · 4× SFP+ 10G". */
export function portSummary(groups: PortGroup[]): string {
  const label: Record<PortKind, string> = { rj45: '', sfp: 'SFP', 'sfp+': 'SFP+', wan: 'WAN' }
  return groups
    .map((g) =>
      [`${g.count}×`, label[g.kind], g.speed, g.poe ? 'PoE' : ''].filter(Boolean).join(' '),
    )
    .join(' · ')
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
      ...(group.speed ? { speed: group.speed } : {}),
      ...(group.poe ? { poe: true } : {}),
      mode: 'unset' as const,
      vlans: [],
      note: '',
    })),
  )
}

/**
 * Eski kayıtlardaki switch SFP adlarını yeni numaralamaya çevirir: bakır portlardan sonra devam.
 * Yalnızca SFP'ler hâlâ varsayılan adlarıyla (SFP1, SFP2… sırayla) duruyorsa uygulanır; kullanıcının
 * kendi verdiği adlara dokunulmaz. Port kimlikleri değişmez, hatlar ve atamalar korunur.
 */
export function renumberSwitchSfps(kind: DeviceKind, ports: Port[]): Port[] {
  if (kind !== 'switch') return ports
  const copper = ports.filter((p) => p.kind === 'rj45').length
  const sfps = ports.filter((p) => p.kind === 'sfp' || p.kind === 'sfp+')
  if (copper === 0 || sfps.length === 0) return ports
  if (!sfps.every((p, i) => p.name === `SFP${i + 1}`)) return ports
  const renamed = new Map(sfps.map((p, i) => [p.id, `SFP${copper + i + 1}`]))
  return ports.map((p) => (renamed.has(p.id) ? { ...p, name: renamed.get(p.id) as string } : p))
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

/** Katalog bölümlerinin gösterim sırası. */
export const CATALOG_SECTIONS: readonly DeviceKind[] = [
  'switch', 'router', 'firewall', 'modem', 'wan', 'ap', 'camera', 'nvr', 'phone', 'pbx', 'server', 'pc', 'iot', 'other',
]

/** Bu sayıya kadar portu olan cihazda portlar adı ve hızı yazılı büyük düğmeler olarak çizilir. */
export const LABELED_MAX = 8

/** Portları her zaman tek sırada, yan yana gösterilen cihaz türleri. */
const SINGLE_ROW: readonly DeviceKind[] = ['router', 'firewall']

/** Cihaz kutusundaki port dizilişi; kutu (DeviceNodeView) ve hat yolu (LinkEdgeView) aynı kararı kullanır. */
export function portLayout(kind: DeviceKind, count: number): { labeled: boolean; twoRows: boolean; singleRow: boolean } {
  const labeled = count <= LABELED_MAX
  const singleRow = SINGLE_ROW.includes(kind)
  return { labeled, twoRows: !labeled && !singleRow, singleRow }
}

// ---- Cihaz renkleri -----------------------------------------------------------

/** Beyaz ve pudra; paletin başında, adlarıyla gösterilir. */
export const DEVICE_WHITE = '#ffffff'
export const DEVICE_POWDER = '#f8e1e7'

/** Cihaz kutusu için 20 pastel renk. */
export const DEVICE_PASTELS = [
  '#fde2e4', '#ffcad4', '#fad2e1', '#ffc6ff', '#e4c1f9',
  '#bdb2ff', '#cddafd', '#dfe7fd', '#a0c4ff', '#9bf6ff',
  '#b5ead7', '#d0f4de', '#caffbf', '#e2ece9', '#d8e2dc',
  '#fdffb6', '#fcf6bd', '#fff1e6', '#ffe5d9', '#ffd6a5',
] as const

function hslHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(c * 255).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

/** "Diğer renkler": 12 ton × 4 açıklık, hepsi pastel; tona göre sıralı (her ton açıktan koyuya). */
export const DEVICE_MORE_PASTELS: readonly string[] = Array.from({ length: 12 }, (_, i) => i * 30).flatMap((h) =>
  [0.94, 0.9, 0.86, 0.82].map((l) => hslHex(h, l > 0.9 ? 0.8 : 0.65, l)),
)

/** Yalnızca #rrggbb biçimindeki renk kabul edilir (içe aktarılan belgedeki bozuk değerler yok sayılır). */
export const deviceColor = (color: string | undefined) =>
  color && /^#[0-9a-f]{6}$/i.test(color) ? color : undefined
