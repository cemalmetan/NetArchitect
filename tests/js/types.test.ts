import { describe, expect, it } from 'vitest'
import {
  buildPorts,
  describePort,
  deviceColor,
  DEVICE_MORE_PASTELS,
  DEVICE_PASTELS,
  expandPorts,
  planSwitches,
  portLayout,
  portSummary,
  renumberSwitchSfps,
  type Port,
} from '@/topology/types'

const port = (over: Partial<Port>): Port => ({ id: 'p0', name: '1', kind: 'rj45', mode: 'unset', vlans: [], note: '', ...over })

describe('buildPorts', () => {
  it('orders WAN, LAN, then SFP ports', () => {
    const names = buildPorts('router', { lan: 2, wan: 1, sfp: 1, speed: '10G' }).map((p) => p.name)
    expect(names).toEqual(['WAN1', 'LAN1', 'LAN2', 'SFP1'])
  })

  it('numbers switch SFPs after the copper ports', () => {
    const ports = buildPorts('switch', { lan: 24, wan: 0, sfp: 2, speed: '10G' })
    expect(ports.slice(-2).map((p) => [p.name, p.speed])).toEqual([['SFP25', '10G'], ['SFP26', '10G']])
    expect(ports[0].name).toBe('1')
  })
})

describe('expandPorts', () => {
  it('expands catalog port groups with unique ids', () => {
    const ports = expandPorts([
      { prefix: null, count: 2, kind: 'rj45', speed: '1G', poe: true },
      { prefix: 'SFP', count: 2, kind: 'sfp+', start: 3, speed: '10G' },
    ])
    expect(ports.map((p) => [p.id, p.name, p.kind])).toEqual([
      ['p0', '1', 'rj45'],
      ['p1', '2', 'rj45'],
      ['p2', 'SFP3', 'sfp+'],
      ['p3', 'SFP4', 'sfp+'],
    ])
    expect(ports[0].poe).toBe(true)
    expect(ports[2].poe).toBeUndefined()
  })
})

describe('renumberSwitchSfps', () => {
  it('renames default SFP names to follow the copper ports', () => {
    const ports = [port({ id: 'a', name: '1' }), port({ id: 'b', name: '2' }), port({ id: 's', name: 'SFP1', kind: 'sfp' })]
    expect(renumberSwitchSfps('switch', ports).map((p) => p.name)).toEqual(['1', '2', 'SFP3'])
  })

  it('leaves custom names and other device kinds alone', () => {
    const custom = [port({ id: 'a' }), port({ id: 's', name: 'Uplink', kind: 'sfp' })]
    expect(renumberSwitchSfps('switch', custom)).toBe(custom)
    const router = [port({ id: 'a' }), port({ id: 's', name: 'SFP1', kind: 'sfp' })]
    expect(renumberSwitchSfps('router', router)).toBe(router)
  })
})

describe('describePort', () => {
  it('describes access and trunk ports', () => {
    expect(describePort(port({ mode: 'access', vlans: [1022] }))).toBe('access 1022')
    expect(describePort(port({ mode: 'trunk', vlans: [1023, 1] }))).toBe('trunk 1,1023')
    expect(describePort(port({}))).toBe('')
    expect(describePort(undefined)).toBe('')
  })
})

describe('planSwitches', () => {
  it('keeps one uplink port free on every switch', () => {
    expect(planSwitches(0)).toEqual([])
    expect(planSwitches(7)).toEqual([8])
    expect(planSwitches(8)).toEqual([16])
    expect(planSwitches(30)).toEqual([48])
    expect(planSwitches(60)).toEqual([48, 16])
  })
})

describe('portSummary', () => {
  it('summarises port groups', () => {
    expect(
      portSummary([
        { prefix: null, count: 24, kind: 'rj45', speed: '1G', poe: true },
        { prefix: 'SFP', count: 4, kind: 'sfp+', speed: '10G' },
      ]),
    ).toBe('24× 1G PoE · 4× SFP+ 10G')
  })
})

describe('portLayout', () => {
  it('labels small devices and keeps routers and firewalls on one row', () => {
    expect(portLayout('switch', 8)).toEqual({ labeled: true, twoRows: false, singleRow: false })
    expect(portLayout('switch', 24)).toEqual({ labeled: false, twoRows: true, singleRow: false })
    expect(portLayout('router', 12)).toEqual({ labeled: false, twoRows: false, singleRow: true })
    expect(portLayout('firewall', 4).singleRow).toBe(true)
  })
})

describe('device colors', () => {
  it('accepts only #rrggbb values', () => {
    expect(deviceColor('#A0C4FF')).toBe('#A0C4FF')
    expect(deviceColor('red')).toBeUndefined()
    expect(deviceColor('#fff')).toBeUndefined()
    expect(deviceColor(undefined)).toBeUndefined()
  })

  it('offers 20 pastels and 48 more valid, distinct colors', () => {
    expect(DEVICE_PASTELS).toHaveLength(20)
    expect(DEVICE_MORE_PASTELS).toHaveLength(48)
    const all = [...DEVICE_PASTELS, ...DEVICE_MORE_PASTELS]
    expect(all.every((c) => deviceColor(c) === c)).toBe(true)
    expect(new Set(all).size).toBe(all.length)
  })
})
