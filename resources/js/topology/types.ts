import type { Edge, Node } from '@xyflow/react'

// ---- Devices on the canvas (infrastructure) --------------------------------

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

/** Default VLAN that devices with no VLAN specified are counted in. */
export const DEFAULT_VLAN = 1

/** Port speed; empty text means "not specified". */
export const PORT_SPEEDS = ['100M', '1G', '2.5G', '5G', '10G', '25G', '40G', '50G', '100G', '200G', '400G'] as const
export type PortSpeed = (typeof PORT_SPEEDS)[number] | ''

export interface Port {
  id: string
  name: string
  kind: PortKind
  /** Port speed (100M … 40G). May be missing in old records. */
  speed?: PortSpeed
  /** PoE port (comes from the catalog). */
  poe?: boolean
  mode: PortMode
  /** access: a single VLAN; trunk: list of carried VLANs */
  vlans: number[]
  note: string
}

export interface Vlan {
  /** 802.1Q VLAN number */
  id: number
  name: string
  subnet: string
  color: string
}

// React Flow requires node data to be Record<string, unknown>; hence a type, not an interface.
export type DeviceData = {
  kind: DeviceKind
  name: string
  vendor: string
  model: string
  ip: string
  /** Management VLAN (switch) or the VLAN the device is in. */
  vlan: number | null
  serial: string
  /** Login credentials of the device's management interface (for notes). */
  username: string
  password: string
  note: string
  images: string[]
  ports: Port[]
  /** Box background color (#rrggbb, from the pastel palette). The theme's color if empty. */
  color?: string
}
/** For devices belonging to a location, `parentId` is the location's id and the position is relative to the frame. */
export type DeviceNode = Node<DeviceData, 'device'>

// ---- Locations --------------------------------------------------------------

export type LocationData = {
  name: string
  description: string
  images: string[]
  /**
   * A locked frame cannot be moved or resized by hand; boxes inside cannot be dragged out of the frame
   * (they can still be moved and edited inside).
   */
  locked: boolean
}
/** Region drawn as a dashed frame on the canvas (Restaurant, New Hotel…). */
export type LocationNode = Node<LocationData, 'location'>

export type CanvasNode = DeviceNode | LocationNode

// ---- Inventory: end devices in a location -----------------------------------

/**
 * Network devices: always a box with ports on the canvas (router, modem, firewall, switch in the rack
 * and the fiber WAN line coming from outside).
 */
export const DEVICE_GROUPS = ['router', 'modem', 'firewall', 'switch', 'wan'] as const

/**
 * Client devices: by default a list record assigned to a switch port; can also be added as a
 * box with ports if wanted (server, PBX, etc.).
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

/** Groups that are always created as a box with ports on the canvas. */
export function isNodeGroup(group: ItemGroup): group is (typeof DEVICE_GROUPS)[number] {
  return (DEVICE_GROUPS as readonly ItemGroup[]).includes(group)
}

/** The box type of the group on the canvas. */
export function groupKind(group: ItemGroup): DeviceKind {
  return group === 'wifi' ? 'ap' : group
}

export interface PortCounts {
  lan: number
  wan: number
  sfp: number
  /** Speed of the added SFP ports. */
  speed: PortSpeed
}

/** Suggested port counts when adding as a box. */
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
 * Port list for a box: WANs first, then LANs, SFPs last.
 * On a switch, LAN ports are just numbers.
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
      // On a switch SFPs are numbered as a continuation of the copper ports: 24 LAN → SFP25, SFP26…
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
  /** Login credentials of the device's management interface (for notes; encrypted in the database as project data). */
  username: string
  password: string
  /** The device's place within the location (e.g. "Car park entrance, pole 3"). */
  description: string
  images: string[]
  /** The switch and port it is connected to; null if unassigned. */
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

/** Prefixes used when no name is given or when adding several: KAM-01, PC-02… */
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

/** Sizes of automatically added switches. */
export const SWITCH_SIZES = [8, 16, 24, 48] as const

// ---- Links ------------------------------------------------------------------

export const LINK_TYPES = ['primary', 'secondary', 'reserve', 'wan'] as const
export type LinkType = (typeof LINK_TYPES)[number]

export type LinkData = {
  linkType: LinkType
  /** If empty, the label is generated from the port names. */
  label: string
  /**
   * Breakpoints added by the user (canvas coordinates). If empty the link is drawn automatically;
   * otherwise it passes through these points in order.
   */
  points?: { x: number; y: number }[]
  /** Segment the label sits on (index in the points array, ends included); only meaningful with `points`. */
  labelAt?: number
}
export type LinkEdge = Edge<LinkData, 'link'>

// ---- Catalog ----------------------------------------------------------------

export interface PortGroup {
  prefix: string | null
  count: number
  kind: PortKind
  start?: number
  speed?: PortSpeed
  /** Ports in this group deliver PoE (switch) or are powered by PoE (AP, camera, phone). */
  poe?: boolean
}

/** A product in the catalog. If `user_id` is empty it is a main-list product. */
export interface DeviceModel {
  id: number
  user_id: number | null
  kind: DeviceKind
  vendor: string
  model: string
  description: string | null
  ports: PortGroup[]
  /** Total PoE power (W). */
  poe_budget: number | null
  datasheet_url: string | null
  image: string | null
}

/** Product brand; linked to products by name (DeviceModel.vendor). */
export interface Brand {
  id: number
  name: string
  logo: string | null
  website: string | null
}

/** Brand name matching is case-insensitive. */
export const brandKey = (name: string) => name.trim().toLocaleLowerCase('en')

/** Default logo for devices without a brand (generic). */
export const GENERIC_LOGO = '/images/brands/generic.svg'

/** A device with no brand or "Generic"? */
export const isGenericVendor = (vendor: string) => vendor.trim() === '' || brandKey(vendor) === 'generic'

export function findBrand(brands: Brand[], vendor: string): Brand | undefined {
  const key = brandKey(vendor)
  return brands.find((b) => brandKey(b.name) === key)
}

/** Short port summary of a catalog product: "24× 1G PoE · 4× SFP+ 10G". */
export function portSummary(groups: PortGroup[]): string {
  const label: Record<PortKind, string> = { rj45: '', sfp: 'SFP', 'sfp+': 'SFP+', wan: 'WAN' }
  return groups
    .map((g) =>
      [`${g.count}×`, label[g.kind], g.speed, g.poe ? 'PoE' : ''].filter(Boolean).join(' '),
    )
    .join(' · ')
}

// ---- Workflow ---------------------------------------------------------------

/** A persistent rule (e.g. "VLAN 1022 only runs over fiber 2"). */
export interface Rule {
  id: string
  text: string
}

/** An ordered, checkable cutover step. */
export interface Task {
  id: string
  text: string
  done: boolean
}

// ---- Project document -------------------------------------------------------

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
 * Converts SFP names of switches in old records to the new numbering: continuing after the copper ports.
 * Applied only if the SFPs still have their default names (SFP1, SFP2… in order); names given by the user
 * are not touched. Port ids do not change; links and assignments are kept.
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

/** "access 1022", "trunk 1,1023" or an empty string if not configured. */
export function describePort(port: Port | undefined): string {
  if (!port || port.mode === 'unset' || port.vlans.length === 0) return ''
  if (port.mode === 'access') return `access ${port.vlans[0]}`
  return `trunk ${[...port.vlans].sort((a, b) => a - b).join(',')}`
}

/**
 * Switch sizes to add for `count` devices. The last port of each switch is reserved for the uplink,
 * so a switch with N ports takes N-1 devices. E.g. 30 devices → [48], 60 devices → [48, 16].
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
  // crypto.randomUUID exists only in a secure context (https or localhost);
  // it is undefined on addresses like http://net.localhost.com. getRandomValues works everywhere.
  const bytes = crypto.getRandomValues(new Uint8Array(4))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Display order of the catalog sections. */
export const CATALOG_SECTIONS: readonly DeviceKind[] = [
  'switch', 'router', 'firewall', 'modem', 'wan', 'ap', 'camera', 'nvr', 'phone', 'pbx', 'server', 'pc', 'iot', 'other',
]

/** Up to this many ports, a device's ports are drawn as large buttons with name and speed. */
export const LABELED_MAX = 8

/** Device types whose ports are always shown in a single row. */
const SINGLE_ROW: readonly DeviceKind[] = ['router', 'firewall']

/** Port layout in the device box; the box (DeviceNodeView) and link path (LinkEdgeView) use the same decision. */
export function portLayout(kind: DeviceKind, count: number): { labeled: boolean; twoRows: boolean; singleRow: boolean } {
  const labeled = count <= LABELED_MAX
  const singleRow = SINGLE_ROW.includes(kind)
  return { labeled, twoRows: !labeled && !singleRow, singleRow }
}

// ---- Device colors ------------------------------------------------------------

/** White and powder; at the start of the palette, shown with their names. */
export const DEVICE_WHITE = '#ffffff'
export const DEVICE_POWDER = '#f8e1e7'

/** 20 pastel colors for the device box. */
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

/** "Other colors": 12 hues × 4 lightness steps, all pastel; sorted by hue (each hue from light to dark). */
export const DEVICE_MORE_PASTELS: readonly string[] = Array.from({ length: 12 }, (_, i) => i * 30).flatMap((h) =>
  [0.94, 0.9, 0.86, 0.82].map((l) => hslHex(h, l > 0.9 ? 0.8 : 0.65, l)),
)

/** Only the #rrggbb format is accepted (invalid values in an imported document are ignored). */
export const deviceColor = (color: string | undefined) =>
  color && /^#[0-9a-f]{6}$/i.test(color) ? color : undefined
