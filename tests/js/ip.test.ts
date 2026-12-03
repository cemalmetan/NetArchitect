import { describe, expect, it } from 'vitest'
import { compareIp, formatIpv4, inSubnet, ipSequence, parseIpv4 } from '@/topology/ip'

describe('parseIpv4 / formatIpv4', () => {
  it('round-trips valid addresses', () => {
    for (const ip of ['0.0.0.0', '10.0.0.1', '192.168.1.254', '255.255.255.255']) {
      expect(formatIpv4(parseIpv4(ip) as number)).toBe(ip)
    }
  })

  it('ignores a trailing prefix length and surrounding spaces', () => {
    expect(parseIpv4(' 10.1.2.3/24 ')).toBe(parseIpv4('10.1.2.3'))
  })

  it('rejects invalid input', () => {
    expect(parseIpv4('256.0.0.1')).toBeNull()
    expect(parseIpv4('10.0.0')).toBeNull()
    expect(parseIpv4('abc')).toBeNull()
  })
})

describe('ipSequence', () => {
  it('skips .0 and .255 addresses', () => {
    expect(ipSequence('192.168.1.253', 4)).toEqual(['192.168.1.253', '192.168.1.254', '192.168.2.1', '192.168.2.2'])
  })

  it('returns null for an invalid start', () => {
    expect(ipSequence('nope', 3)).toBeNull()
  })
})

describe('compareIp', () => {
  it('sorts numerically and puts invalid addresses last', () => {
    const list = ['10.0.0.10', 'x', '10.0.0.9', '9.255.255.255']
    expect([...list].sort(compareIp)).toEqual(['9.255.255.255', '10.0.0.9', '10.0.0.10', 'x'])
  })
})

describe('inSubnet', () => {
  it('checks membership', () => {
    expect(inSubnet('192.168.3.77', '192.168.3.0/24')).toBe(true)
    expect(inSubnet('192.168.4.1', '192.168.3.0/24')).toBe(false)
    expect(inSubnet('172.16.200.1', '172.16.0.0/12')).toBe(true)
    expect(inSubnet('8.8.8.8', '0.0.0.0/0')).toBe(true)
  })

  it('returns null when the network or address is invalid', () => {
    expect(inSubnet('192.168.3.1', '192.168.3.0')).toBeNull()
    expect(inSubnet('192.168.3.1', '192.168.3.0/33')).toBeNull()
    expect(inSubnet('bad', '192.168.3.0/24')).toBeNull()
  })
})
