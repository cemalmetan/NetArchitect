import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'
import { CSV_COLUMNS, exportRows, planImport } from '@/topology/clientCsv'
import { buildPorts, type DeviceNode, type InventoryItem, type LocationNode } from '@/topology/types'

/** Minimal stand-in for i18next: returns the key, with real names for a few groups and columns. */
const NAMES: Record<string, Record<string, string>> = {
  en: { 'group.camera': 'Camera', 'group.pc': 'Computer', 'group.other': 'Other', 'csv.col.name': 'Device name' },
  tr: { 'group.camera': 'Kamera', 'group.pc': 'Bilgisayar', 'group.other': 'Diğer', 'csv.col.name': 'Cihaz adı' },
}
const t = ((key: string, options?: { lng?: string; [k: string]: unknown }) =>
  NAMES[options?.lng ?? 'en'][key] ?? key) as unknown as TFunction

const location = (id: string, name: string) => ({ id, type: 'location', position: { x: 0, y: 0 }, data: { name, description: '', images: [], locked: false } }) as unknown as LocationNode

const sw = {
  id: 'sw1',
  type: 'device',
  position: { x: 0, y: 0 },
  data: { kind: 'switch', name: 'SW-1', ports: buildPorts('switch', { lan: 4, wan: 0, sfp: 0, speed: '1G' }) },
} as unknown as DeviceNode

const item = (over: Partial<InventoryItem>): InventoryItem => ({
  id: 'i1', locationId: 'L1', group: 'camera', name: 'CAM-1', ip: '', vlan: null, vendor: '', model: '', serial: '',
  mac: '', username: '', password: '', description: '', images: [], nodeId: null, portId: null, ...over,
})

const state = (items: InventoryItem[] = [], usedPorts: string[] = []) => ({
  items,
  locations: [location('L1', 'Lobby'), location('L2', 'Kitchen')],
  nodes: [sw],
  vlans: [{ id: 20, name: 'Cameras', color: '#000', subnet: '' }] as never,
  usedPorts: new Set(usedPorts),
})

describe('exportRows', () => {
  const items = [item({ nodeId: 'sw1', portId: 'p1', ip: '10.0.0.5', vlan: 20, password: 'secret' })]

  it('writes one row per device in column order', () => {
    const { header, rows } = exportRows(t, items, state().locations, [sw], true)
    expect(header).toHaveLength(CSV_COLUMNS.length)
    const row = Object.fromEntries(CSV_COLUMNS.map((c, i) => [c, rows[0][i]]))
    expect(row).toMatchObject({ location: 'Lobby', group: 'Camera', name: 'CAM-1', switch: 'SW-1', port: '2', ip: '10.0.0.5', vlan: '20', password: 'secret' })
  })

  it('leaves passwords out unless asked', () => {
    const { rows } = exportRows(t, items, state().locations, [sw], false)
    expect(rows[0][CSV_COLUMNS.indexOf('password')]).toBe('')
  })
})

describe('planImport', () => {
  it('recognises Turkish and English headers and ignores unknown ones', () => {
    const plan = planImport(t, [['Lokasyon', 'Device name', 'IP adresi', 'Renk'], ['Lobby', 'CAM-9', '10.0.0.9', 'red']], state(), null)
    expect(plan.columns).toEqual(['location', 'name', 'ip'])
    expect(plan.ignored).toEqual(['Renk'])
    expect(plan.creates).toHaveLength(1)
    expect(plan.creates[0]).toMatchObject({ locationId: 'L1', name: 'CAM-9', ip: '10.0.0.9', group: 'other' })
  })

  it('matches headers and names with a capital I in any language', () => {
    const plan = planImport(t, [['NAME', 'IP', 'SWITCH', 'PORT'], ['PC-2', '10.0.0.2', 'SW-1', '1']], state(), 'L1')
    expect(plan.columns).toEqual(['name', 'ip', 'switch', 'port'])
    expect(plan.creates[0]).toMatchObject({ ip: '10.0.0.2', nodeId: 'sw1', portId: 'p0' })
  })

  it('needs a name column', () => {
    const plan = planImport(t, [['ip'], ['10.0.0.1']], state(), 'L1')
    expect(plan.problems).toHaveLength(1)
    expect(plan.creates).toEqual([])
  })

  it('updates the matching device and keeps values for empty cells', () => {
    const existing = item({ ip: '10.0.0.1', vendor: 'Hikvision' })
    const plan = planImport(t, [['location', 'name', 'ip', 'vendor', 'group'], ['lobby', 'cam-1', '10.0.0.2', '', 'Kamera']], state([existing]), null)
    expect(plan.creates).toEqual([])
    expect(plan.updates).toEqual([{ id: 'i1', name: 'CAM-1', patch: { ip: '10.0.0.2', group: 'camera' }, port: null }])
  })

  it('uses the fallback location and connects free switch ports', () => {
    const plan = planImport(t, [['name', 'switch', 'port', 'vlan'], ['PC-1', 'sw-1', '3', 'VLAN 20']], state(), 'L2')
    expect(plan.problems).toEqual([])
    expect(plan.creates[0]).toMatchObject({ locationId: 'L2', vlan: 20, nodeId: 'sw1', portId: 'p2' })
  })

  it('reports problems per line', () => {
    const plan = planImport(
      t,
      [
        ['location', 'name', 'ip', 'vlan', 'group', 'switch', 'port'],
        ['Lobby', '', '', '', '', '', ''],
        ['Garden', 'X', '', '', '', '', ''],
        ['Lobby', 'A', '999.1.1.1', '99', 'Toaster', '', ''],
        ['Lobby', 'B', '', '', '', 'SW-1', '1'],
        ['Lobby', 'C', '', '', '', 'SW-1', '9'],
        ['Lobby', 'A', '', '', '', '', ''],
      ],
      state([], ['sw1/p0']),
      null,
    )
    const byLine = plan.problems.map((p) => [p.line, p.message])
    expect(byLine).toEqual([
      [2, 'csv.noName'],
      [3, 'csv.unknownLocation'],
      [4, 'csv.badIp'],
      [4, 'csv.unknownVlan'],
      [4, 'csv.unknownGroup'],
      [5, 'csv.portTaken'],
      [6, 'csv.unknownPort'],
      [7, 'csv.duplicateRow'],
    ])
  })
})
