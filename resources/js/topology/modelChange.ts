import { expandPorts } from '@/topology/types'
import type { DeviceModel, LinkEdge, InventoryItem, Port, PortKind } from '@/topology/types'

/** Copper (rj45, wan) and optical (sfp, sfp+) ports are separate classes; matching is done within a class. */
const optical = (kind: PortKind) => kind === 'sfp' || kind === 'sfp+'

export interface ModelChangePlan {
  /** The device's new ports. Matched ports keep their old id and settings (mode, VLAN, note). */
  ports: Port[]
  /** Old ports with no counterpart in the new model. */
  dropped: Port[]
  /** Links attached to ports without a counterpart (will be removed). */
  lostEdges: LinkEdge[]
  /** End devices assigned to ports without a counterpart (will be taken off the port, not deleted). */
  lostItems: InventoryItem[]
  /** Number of links and end devices kept. */
  keptLinks: number
}

/**
 * Matches the device's ports with the ports of the new catalog model:
 * 1. A port with the same name and the same class (e.g. "1" → "1", "SFP25" → "SFP25").
 * 2. The rest in order within the class (e.g. SFP25-26 of a 24-port switch → SFP49-50 of a 48-port one).
 * A matched port keeps its old id, so links and assigned end devices stay in place.
 */
export function planModelChange(
  nodeId: string,
  current: Port[],
  product: DeviceModel,
  edges: LinkEdge[],
  items: InventoryItem[],
): ModelChangePlan {
  const fresh = expandPorts(product.ports)
  const match = new Map<number, Port>()
  const taken = new Set<string>()

  fresh.forEach((port, index) => {
    const same = current.find((old) => !taken.has(old.id) && old.name === port.name && optical(old.kind) === optical(port.kind))
    if (same) {
      match.set(index, same)
      taken.add(same.id)
    }
  })
  fresh.forEach((port, index) => {
    if (match.has(index)) return
    const next = current.find((old) => !taken.has(old.id) && optical(old.kind) === optical(port.kind))
    if (next) {
      match.set(index, next)
      taken.add(next.id)
    }
  })

  // New ports left unmatched get ids that do not collide with the old ones.
  const ids = new Set(current.map((p) => p.id))
  let counter = 0
  const freshId = () => {
    while (ids.has(`p${counter}`)) counter++
    ids.add(`p${counter}`)
    return `p${counter}`
  }

  const ports = fresh.map((port, index) => {
    const old = match.get(index)
    return old ? { ...port, id: old.id, mode: old.mode, vlans: [...old.vlans], note: old.note } : { ...port, id: freshId() }
  })
  const dropped = current.filter((p) => !taken.has(p.id))
  const gone = new Set(dropped.map((p) => p.id))

  const touches = (edge: LinkEdge) =>
    (edge.source === nodeId && gone.has(edge.sourceHandle ?? '')) || (edge.target === nodeId && gone.has(edge.targetHandle ?? ''))
  const lostEdges = edges.filter(touches)
  const lostItems = items.filter((item) => item.nodeId === nodeId && gone.has(item.portId ?? ''))
  const keptLinks =
    edges.filter((e) => (e.source === nodeId || e.target === nodeId) && !touches(e)).length +
    items.filter((item) => item.nodeId === nodeId && !gone.has(item.portId ?? '')).length

  return { ports, dropped, lostEdges, lostItems, keptLinks }
}
