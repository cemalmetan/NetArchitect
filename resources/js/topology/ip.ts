/** IPv4 metnini sayıya çevirir; geçersizse null. Sonda /maske varsa yok sayılır. */
export function parseIpv4(text: string): number | null {
  const match = /^\s*(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/\d{1,2})?\s*$/.exec(text)
  if (!match) return null
  const parts = match.slice(1, 5).map(Number)
  if (parts.some((p) => p > 255)) return null
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]
}

export function formatIpv4(value: number): string {
  return [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255].join('.')
}

/**
 * Başlangıçtan itibaren `count` adet ardışık IP. Son okteti 0 ya da 255 olan adresler (ağ ve
 * yayın adresi olma olasılığı yüksek) atlanır. Başlangıç geçersizse null.
 */
export function ipSequence(start: string, count: number): string[] | null {
  let value = parseIpv4(start)
  if (value === null) return null
  const out: string[] = []
  while (out.length < count && value <= 0xffffffff) {
    const last = value & 255
    if (last !== 0 && last !== 255) out.push(formatIpv4(value))
    value++
  }
  return out
}

/** IP adreslerini sayısal sıraya göre karşılaştırır; geçersiz olanlar sona. */
export function compareIp(a: string, b: string): number {
  const x = parseIpv4(a)
  const y = parseIpv4(b)
  if (x === null && y === null) return a.localeCompare(b)
  if (x === null) return 1
  if (y === null) return -1
  return x - y
}

/** IP, verilen ağın (ör. 192.168.3.0/24) içinde mi? Ağ ya da IP geçersizse null (bilinmiyor). */
export function inSubnet(ip: string, cidr: string): boolean | null {
  const match = /^\s*([\d.]+)\/(\d{1,2})\s*$/.exec(cidr)
  if (!match) return null
  const network = parseIpv4(match[1])
  const bits = Number(match[2])
  const address = parseIpv4(ip)
  if (network === null || address === null || bits > 32) return null
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0
  return ((address & mask) >>> 0) === ((network & mask) >>> 0)
}
