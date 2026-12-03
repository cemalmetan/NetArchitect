import { describe, expect, it } from 'vitest'
import { planModelChange } from '@/topology/modelChange'
import { expandPorts, type DeviceModel, type InventoryItem, type LinkEdge } from '@/topology/types'

const model = (ports: DeviceModel['ports']): DeviceModel => ({
  id: 1,
  user_id: null,
  kind: 'switch',
  vendor: 'Generic',
  model: 'Test',
  description: null,
  ports,
  poe_budget: null,
  datasheet_url: null,
  image: null,
})

const edge = (id: string, handle: string): LinkEdge =>
  ({ id, source: 'sw', sourceHandle: handle, target: 'other', targetHandle: 'p0' }) as LinkEdge

describe('planModelChange', () => {
  // A 4-port switch with 2 SFPs (SFP5, SFP6) replaced by an 8-port switch with SFP9, SFP10.
  const current = expandPorts([
    { prefix: null, count: 4, kind: 'rj45' },
    { prefix: 'SFP', count: 2, kind: 'sfp', start: 5 },
  ]).map((p, i) => (i === 0 ? { ...p, mode: 'access' as const, vlans: [20], note: 'printer' } : p))

  it('keeps ids and settings of matching ports and maps SFPs by order', () => {
    const plan = planModelChange('sw', current, model([
      { prefix: null, count: 8, kind: 'rj45' },
      { prefix: 'SFP', count: 2, kind: 'sfp', start: 9 },
    ]), [edge('e1', 'p4')], [])

    expect(plan.dropped).toEqual([])
    expect(plan.ports[0]).toMatchObject({ id: 'p0', name: '1', mode: 'access', vlans: [20], note: 'printer' })
    // SFP5 (p4) becomes SFP9, so the link on it is kept.
    expect(plan.ports.find((p) => p.name === 'SFP9')?.id).toBe('p4')
    expect(plan.lostEdges).toEqual([])
    expect(plan.keptLinks).toBe(1)
    // New ports get ids that do not clash with the old ones.
    expect(new Set(plan.ports.map((p) => p.id)).size).toBe(plan.ports.length)
  })

  it('reports links and devices on ports the new model does not have', () => {
    const items = [{ id: 'i1', nodeId: 'sw', portId: 'p3' }] as InventoryItem[]
    const plan = planModelChange('sw', current, model([{ prefix: null, count: 2, kind: 'rj45' }]),
      [edge('e1', 'p0'), edge('e2', 'p5')], items)

    expect(plan.dropped.map((p) => p.name)).toEqual(['3', '4', 'SFP5', 'SFP6'])
    expect(plan.lostEdges.map((e) => e.id)).toEqual(['e2'])
    expect(plan.lostItems.map((i) => i.id)).toEqual(['i1'])
    expect(plan.keptLinks).toBe(1)
  })
})
