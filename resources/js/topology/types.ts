import type { Edge, Node } from '@xyflow/react'

export const DEVICE_KINDS = ['firewall', 'router', 'modem', 'switch', 'ap', 'camera', 'phone'] as const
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
  note: string
  ports: Port[]
}
export type DeviceNode = Node<DeviceData, 'device'>

export const LINK_TYPES = ['primary', 'secondary', 'reserve', 'wan'] as const
export type LinkType = (typeof LINK_TYPES)[number]

export type LinkData = {
  linkType: LinkType
  /** Boşsa etiket port adlarından üretilir. */
  label: string
}
export type LinkEdge = Edge<LinkData, 'link'>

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

export interface ProjectDoc {
  vlans: Vlan[]
  nodes: DeviceNode[]
  edges: LinkEdge[]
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

export function newId(): string {
  // crypto.randomUUID yalnızca güvenli bağlamda (https ya da localhost) vardır;
  // http://net.localhost.com gibi adreslerde tanımsızdır. getRandomValues her yerde çalışır.
  const bytes = crypto.getRandomValues(new Uint8Array(4))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
