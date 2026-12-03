import { newId } from '@/topology/types'
import type { DeviceNode, InventoryItem, LinkEdge, LocationNode } from '@/topology/types'

/**
 * Copy / paste / duplicate of canvas selections.
 *
 * What is copied:
 * - selected devices, and selected locations together with every device inside them;
 * - links whose both ends are copied devices;
 * - the client devices of copied locations (still on their ports when that device was copied too).
 *
 * Copies of devices land a little lower right; copies that include locations land to the right of
 * the copied frames, so they do not cover them. On paste everything gets new ids and free names ("SW-01" → "SW-02", "Lobby" → "Lobby 2"), serial
 * numbers and MAC addresses are cleared, and an IP is kept only if the project does not use it yet.
 */

type Doc = {
  locations: LocationNode[]
  nodes: DeviceNode[]
  edges: LinkEdge[]
  items: InventoryItem[]
}

export interface Clip {
  locations: LocationNode[]
  /** Copied devices; `absolute` is the canvas position, used when the parent frame is not copied. */
  nodes: { node: DeviceNode; absolute: { x: number; y: number } }[]
  edges: LinkEdge[]
  items: InventoryItem[]
}

/** Drops React Flow's runtime fields (selection, measurements, drag state). */
function clean<N extends { selected?: boolean; dragging?: boolean; measured?: unknown; resizing?: boolean }>(node: N): N {
  const { selected: _s, dragging: _d, measured: _m, resizing: _r, ...rest } = node
  return rest as N
}

/** The current selection as a clip, or null when nothing is selected. */
export function copySelection(doc: Doc): Clip | null {
  const locations = doc.locations.filter((l) => l.selected)
  const locationIds = new Set(locations.map((l) => l.id))
  const nodes = doc.nodes.filter((n) => n.selected || (n.parentId !== undefined && locationIds.has(n.parentId)))
  if (locations.length === 0 && nodes.length === 0) return null

  const nodeIds = new Set(nodes.map((n) => n.id))
  const byId = new Map(doc.locations.map((l) => [l.id, l]))
  return {
    locations: locations.map(clean),
    nodes: nodes.map((n) => {
      const parent = n.parentId ? byId.get(n.parentId) : undefined
      return {
        node: clean(n),
        absolute: { x: n.position.x + (parent?.position.x ?? 0), y: n.position.y + (parent?.position.y ?? 0) },
      }
    }),
    edges: doc.edges.filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target)).map(clean),
    items: doc.items
      .filter((i) => locationIds.has(i.locationId))
      .map((i) => (i.nodeId && !nodeIds.has(i.nodeId) ? { ...i, nodeId: null, portId: null } : i)),
  }
}

/** Next free name: a trailing number counts up keeping its width, otherwise " 2", " 3"… is added. */
export function nextName(name: string, taken: Set<string>): string {
  const match = /^(.*?)(\d+)$/.exec(name)
  let candidate: string
  if (match) {
    const [, prefix, digits] = match
    let n = Number(digits)
    do {
      n++
      candidate = `${prefix}${String(n).padStart(digits.length, '0')}`
    } while (taken.has(candidate))
  } else {
    let n = 2
    do candidate = `${name} ${n++}`
    while (taken.has(candidate))
  }
  taken.add(candidate)
  return candidate
}

/** Gap between a frame and its copy, and the diagonal step of device-only copies. */
export const PASTE_GAP = 40

/** How far the n-th paste of a clip moves (n = 1, 2, …). */
export function pasteShift(clip: Clip, n: number): { x: number; y: number } {
  if (clip.locations.length === 0) return { x: PASTE_GAP * n, y: PASTE_GAP * n }
  const left = Math.min(...clip.locations.map((l) => l.position.x))
  const right = Math.max(...clip.locations.map((l) => l.position.x + (l.width ?? 0)))
  return { x: (right - left + PASTE_GAP) * n, y: 0 }
}

/** New elements to add for pasting `clip` into `doc` as its n-th paste, all selected. */
export function pasteClip(clip: Clip, doc: Doc, n: number): Doc {
  const shift = pasteShift(clip, n)
  const locationId = new Map(clip.locations.map((l) => [l.id, `l${newId()}`]))
  const nodeId = new Map(clip.nodes.map(({ node }) => [node.id, `n${newId()}`]))
  const frames = new Map(doc.locations.map((l) => [l.id, l]))

  const locationNames = new Set(doc.locations.map((l) => l.data.name))
  const deviceNames = new Set([...doc.nodes.map((n) => n.data.name), ...doc.items.map((i) => i.name)])
  const ips = new Set([...doc.nodes.map((n) => n.data.ip), ...doc.items.map((i) => i.ip)].filter(Boolean))
  const freeIp = (ip: string) => (ip && !ips.has(ip) ? (ips.add(ip), ip) : '')

  const locations: LocationNode[] = clip.locations.map((l) => ({
    ...l,
    id: locationId.get(l.id) as string,
    position: { x: l.position.x + shift.x, y: l.position.y + shift.y },
    selected: true,
    data: { ...l.data, name: nextName(l.data.name, locationNames) },
  }))

  const nodes: DeviceNode[] = clip.nodes.map(({ node, absolute }) => {
    const { parentId: oldParent, expandParent: _expand, ...rest } = node
    const copiedParent = oldParent ? locationId.get(oldParent) : undefined
    // Inside a copied frame the position stays relative to it; otherwise the copy goes back into the
    // original frame if this project has it, or onto the bare canvas.
    const frame = !copiedParent && oldParent ? frames.get(oldParent) : undefined
    const parentId = copiedParent ?? frame?.id
    const position = copiedParent
      ? node.position
      : frame
        ? { x: absolute.x - frame.position.x + shift.x, y: absolute.y - frame.position.y + shift.y }
        : { x: absolute.x + shift.x, y: absolute.y + shift.y }
    return {
      ...rest,
      id: nodeId.get(node.id) as string,
      position,
      ...(parentId ? { parentId, expandParent: true } : {}),
      selected: true,
      data: { ...node.data, name: nextName(node.data.name, deviceNames), ip: freeIp(node.data.ip), serial: '' },
    }
  })

  const edges: LinkEdge[] = clip.edges.map((e) => ({
    ...e,
    id: `e${newId()}`,
    source: nodeId.get(e.source) as string,
    target: nodeId.get(e.target) as string,
    selected: false,
    ...(e.data
      ? { data: { ...e.data, points: (e.data.points ?? []).map((p) => ({ x: p.x + shift.x, y: p.y + shift.y })) } }
      : {}),
  }))

  const items: InventoryItem[] = clip.items.map((i) => ({
    ...i,
    id: `i${newId()}`,
    locationId: locationId.get(i.locationId) as string,
    nodeId: i.nodeId ? (nodeId.get(i.nodeId) ?? null) : null,
    portId: i.nodeId && nodeId.has(i.nodeId) ? i.portId : null,
    name: nextName(i.name, deviceNames),
    ip: freeIp(i.ip),
    serial: '',
    mac: '',
  }))

  return { locations, nodes, edges, items }
}
