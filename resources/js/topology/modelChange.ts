import { expandPorts } from '@/topology/types'
import type { DeviceModel, LinkEdge, InventoryItem, Port, PortKind } from '@/topology/types'

/** Bakır (rj45, wan) ve optik (sfp, sfp+) portlar ayrı sınıftır; eşleştirme sınıf içinde yapılır. */
const optical = (kind: PortKind) => kind === 'sfp' || kind === 'sfp+'

export interface ModelChangePlan {
  /** Cihazın yeni portları. Eşleşen portlar eski kimliğini ve ayarını (mod, VLAN, not) korur. */
  ports: Port[]
  /** Yeni modelde karşılığı olmayan eski portlar. */
  dropped: Port[]
  /** Karşılığı olmayan portlara takılı hatlar (kaldırılacak). */
  lostEdges: LinkEdge[]
  /** Karşılığı olmayan portlara atanmış uç cihazlar (porttan çıkarılacak, silinmez). */
  lostItems: InventoryItem[]
  /** Korunan hat ve uç cihaz sayısı. */
  keptLinks: number
}

/**
 * Cihazın portlarını katalogdaki yeni modelin portlarıyla eşleştirir:
 * 1. Aynı adlı ve aynı sınıftaki port (ör. "1" → "1", "SFP25" → "SFP25").
 * 2. Kalanlar sınıf içinde sırayla (ör. 24 portlu switch'in SFP25-26'sı → 48 portlunun SFP49-50'si).
 * Eşleşen port eski kimliğini korur; böylece hatlar ve atanmış uç cihazlar yerinde kalır.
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

  // Eşleşmeyen yeni portlara eskilerle çakışmayan kimlik verilir.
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
