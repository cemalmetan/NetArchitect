import { describe, expect, it } from 'vitest'
import { copySelection, nextName, pasteClip, pasteShift } from '@/topology/clipboard'
import type { DeviceNode, InventoryItem, LinkEdge, LocationNode } from '@/topology/types'

const location = (id: string, name: string, x: number, selected = false): LocationNode =>
  ({ id, type: 'location', position: { x, y: 0 }, width: 400, height: 300, selected, data: { name, description: '', images: [], locked: false } }) as LocationNode

const device = (id: string, name: string, over: Partial<DeviceNode> = {}, ip = ''): DeviceNode =>
  ({
    id, type: 'device', position: { x: 20, y: 40 }, measured: { width: 200, height: 100 }, ...over,
    data: { kind: 'switch', name, vendor: '', model: '', ip, vlan: null, serial: 'SN-1', username: 'admin', password: 'x', note: '', images: [],
      ports: [{ id: 'p0', name: '1', kind: 'rj45', mode: 'access', vlans: [20], note: '' }] },
  }) as DeviceNode

const link = (id: string, source: string, target: string): LinkEdge =>
  ({ id, type: 'link', source, target, sourceHandle: 'p0', targetHandle: 'p0', data: { linkType: 'primary', label: '', points: [{ x: 100, y: 100 }] } }) as LinkEdge

const item = (id: string, name: string, locationId: string, nodeId: string | null, ip = ''): InventoryItem => ({
  id, locationId, group: 'camera', name, ip, vlan: 20, vendor: '', model: '', serial: 'S', mac: 'M', username: '', password: '',
  description: '', images: [], nodeId, portId: nodeId ? 'p0' : null,
})

describe('nextName', () => {
  it('counts up trailing numbers keeping their width', () => {
    const taken = new Set(['SW-01', 'SW-02'])
    expect(nextName('SW-01', taken)).toBe('SW-03')
    expect(nextName('SW-01', taken)).toBe('SW-04')
    expect(nextName('AP-LOBBY-9', new Set())).toBe('AP-LOBBY-10')
  })

  it('adds a number to names without one', () => {
    const taken = new Set(['Lobby', 'Lobby 2'])
    expect(nextName('Lobby', taken)).toBe('Lobby 3')
  })
})

describe('copySelection', () => {
  it('returns null when nothing is selected', () => {
    expect(copySelection({ locations: [location('L1', 'Lobby', 0)], nodes: [device('a', 'SW-01')], edges: [], items: [] })).toBeNull()
  })

  it('copies selected devices with the links between them and no runtime fields', () => {
    const doc = {
      locations: [],
      nodes: [device('a', 'SW-01', { selected: true }), device('b', 'SW-02', { selected: true }), device('c', 'SW-03')],
      edges: [link('e1', 'a', 'b'), link('e2', 'b', 'c')],
      items: [],
    }
    const clip = copySelection(doc)!
    expect(clip.nodes.map((n) => n.node.id)).toEqual(['a', 'b'])
    expect(clip.edges.map((e) => e.id)).toEqual(['e1'])
    expect(clip.nodes[0].node).not.toHaveProperty('selected')
    expect(clip.nodes[0].node).not.toHaveProperty('measured')
  })

  it('copies a selected location with its devices and client devices', () => {
    const doc = {
      locations: [location('L1', 'Lobby', 0, true), location('L2', 'Bar', 600)],
      nodes: [device('a', 'SW-01', { parentId: 'L1' }), device('b', 'SW-02', { parentId: 'L2' })],
      edges: [],
      items: [item('i1', 'CAM-01', 'L1', 'a'), item('i2', 'CAM-02', 'L1', 'b'), item('i3', 'CAM-03', 'L2', null)],
    }
    const clip = copySelection(doc)!
    expect(clip.locations.map((l) => l.id)).toEqual(['L1'])
    expect(clip.nodes.map((n) => n.node.id)).toEqual(['a'])
    expect(clip.items.map((i) => [i.id, i.nodeId])).toEqual([['i1', 'a'], ['i2', null]])
  })
})

describe('pasteClip', () => {
  it('gives new ids and names, moves by the offset and selects the copies', () => {
    const doc = {
      locations: [],
      nodes: [device('a', 'SW-01', { selected: true, position: { x: 10, y: 10 } }, '10.0.0.2'), device('b', 'SW-02', { selected: true })],
      edges: [link('e1', 'a', 'b')],
      items: [],
    }
    const out = pasteClip(copySelection(doc)!, doc, 1)
    expect(out.nodes.map((n) => n.data.name)).toEqual(['SW-03', 'SW-04'])
    expect(out.nodes.every((n) => n.selected && !['a', 'b'].includes(n.id))).toBe(true)
    expect(out.nodes[0].position).toEqual({ x: 50, y: 50 })
    // IP already used in the project → cleared; serial cleared; credentials and ports kept.
    expect(out.nodes[0].data).toMatchObject({ ip: '', serial: '', username: 'admin' })
    expect(out.nodes[0].data.ports[0]).toMatchObject({ mode: 'access', vlans: [20] })
    const [edge] = out.edges
    expect([edge.source, edge.target]).toEqual([out.nodes[0].id, out.nodes[1].id])
    expect(edge.data?.points).toEqual([{ x: 140, y: 140 }])
  })

  it('keeps IPs that are free in the target project', () => {
    const source = { locations: [], nodes: [device('a', 'SW-01', { selected: true }, '10.0.0.2')], edges: [], items: [] }
    const target = { locations: [], nodes: [], edges: [], items: [] }
    expect(pasteClip(copySelection(source)!, target, 1).nodes[0].data.ip).toBe('10.0.0.2')
  })

  it('pastes a location with its devices relative to the new frame and re-attaches clients', () => {
    const doc = {
      locations: [location('L1', 'Lobby', 100, true)],
      nodes: [device('a', 'SW-01', { parentId: 'L1', expandParent: true })],
      edges: [],
      items: [item('i1', 'CAM-01', 'L1', 'a', '10.0.0.9')],
    }
    const out = pasteClip(copySelection(doc)!, doc, 1)
    const [frame] = out.locations
    expect(frame.data.name).toBe('Lobby 2')
    // Next to the original: 400 wide + 40 gap.
    expect(frame.position).toEqual({ x: 540, y: 0 })
    expect(out.nodes[0]).toMatchObject({ parentId: frame.id, position: { x: 20, y: 40 } })
    expect(out.items[0]).toMatchObject({ locationId: frame.id, nodeId: out.nodes[0].id, portId: 'p0', name: 'CAM-02', ip: '', serial: '', mac: '' })
  })

  it('puts a copied device back into its frame, or on the canvas when the frame is missing', () => {
    const doc = { locations: [location('L1', 'Lobby', 100)], nodes: [device('a', 'SW-01', { parentId: 'L1', selected: true })], edges: [], items: [] }
    const clip = copySelection(doc)!
    expect(pasteClip(clip, doc, 1).nodes[0]).toMatchObject({ parentId: 'L1', position: { x: 60, y: 80 } })
    const other = { locations: [], nodes: [], edges: [], items: [] }
    const loose = pasteClip(clip, other, 1).nodes[0]
    expect(loose.parentId).toBeUndefined()
    expect(loose.position).toEqual({ x: 160, y: 80 })
  })
})

describe('pasteShift', () => {
  it('steps devices diagonally and frames sideways by their width', () => {
    const devices = copySelection({ locations: [], nodes: [device('a', 'SW-01', { selected: true })], edges: [], items: [] })!
    expect(pasteShift(devices, 2)).toEqual({ x: 80, y: 80 })
    const frames = copySelection({ locations: [location('L1', 'A', 0, true), location('L2', 'B', 500, true)], nodes: [], edges: [], items: [] })!
    // Both frames span 0…900, so each paste moves 940 to the right.
    expect(pasteShift(frames, 2)).toEqual({ x: 1880, y: 0 })
  })
})
