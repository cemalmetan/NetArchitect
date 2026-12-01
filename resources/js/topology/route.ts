import { Position } from '@xyflow/react'
import type { XYPosition } from '@xyflow/react'

/** Tuval koordinatında bir kutunun dikdörtgeni. */
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** Kutunun altından / üstünden dolaşırken kenardan uzaklık. */
const CLEAR = 22
/** Kutunun yanından dolaşırken bırakılan boşluk. */
const MARGIN = 26
/** Aynı kutuya giren hatlar üst üste binmesin diye şerit aralığı. */
const LANE = 8
/** İki kutu arasındaki boşlukta, kutu kenarına en az bu kadar uzak dur. */
const GAP_PAD = 10

export interface End {
  /** Portun bağlantı noktası (tutamacın kenarı). */
  port: XYPosition
  side: Position
  rect: Rect
  /** Portun kutudaki sırası; paralel hatları birbirinden ayırmak için. */
  lane: number
}

export interface Route {
  /** Kaynak kenar noktasından hedef kenar noktasına tüm noktalar. */
  points: XYPosition[]
  /** Aradaki köşeler; kullanıcı bunları sürükleyerek yolu değiştirir. */
  bends: XYPosition[]
  label: XYPosition
}

const isVertical = (side: Position) => side === Position.Top || side === Position.Bottom
const bottomOf = (r: Rect) => r.y + r.height
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const mid = (a: XYPosition, b: XYPosition): XYPosition => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const lanes = (end: End) => Math.min(end.lane, 7) * LANE
/** Boşluktaki paralel hatları birkaç piksel ayırır (-2..+2 şerit). */
const spread = (end: End) => ((end.lane % 5) - 2) * 5

/**
 * Hattın görünen ucu: port aşağı ya da yukarı bakıyorsa kutunun alt / üst kenarı. Port ile kenar
 * arasını kutu kendisi çizer; böylece hat kutunun içindeki yazıların üstünden geçmez.
 */
export function borderPoint(end: Pick<End, 'port' | 'side' | 'rect'>): XYPosition {
  if (end.side === Position.Bottom) return { x: end.port.x, y: bottomOf(end.rect) }
  if (end.side === Position.Top) return { x: end.port.x, y: end.rect.y }
  return end.port
}

/** Kutunun hangi yanından dolaşılacağı: port sol yarıdaysa (WAN'lar) soldan, değilse sağdan. */
function sideOf(end: End): number {
  const goLeft = end.port.x <= end.rect.x + end.rect.width / 2
  return goLeft ? end.rect.x - MARGIN - lanes(end) : end.rect.x + end.rect.width + MARGIN + lanes(end)
}

/**
 * İki ucu da aşağı bakan portlar (ör. üstteki modemin LAN'ı → alttaki router'ın WAN'ı).
 * Üstteki kutunun hattı iki kutunun arasındaki boşlukta yana gider, alttaki kutunun yanından
 * dolaşır ve porta alttan girer. Etiket boşluktaki yatay parçada durur.
 */
function bothDown(a: End, b: End): { bends: XYPosition[]; label: XYPosition } {
  const aIsUpper = bottomOf(a.rect) <= bottomOf(b.rect)
  const [u, l] = aIsUpper ? [a, b] : [b, a]
  const U = borderPoint(u)
  const L = borderPoint(l)
  // Alttaki kutunun altında, porta dönmeden önceki yatay parça.
  const underY = bottomOf(l.rect) + CLEAR + lanes(l)

  const stacked = l.rect.y >= bottomOf(u.rect) + 2 * GAP_PAD
  const overLower = U.x > l.rect.x - 6 && U.x < l.rect.x + l.rect.width + 6

  let bends: XYPosition[]
  let label: XYPosition
  if (stacked && overLower) {
    const gapY = clamp(
      (bottomOf(u.rect) + l.rect.y) / 2 + spread(l),
      bottomOf(u.rect) + GAP_PAD,
      l.rect.y - GAP_PAD,
    )
    const sideX = sideOf(l)
    bends = [
      { x: U.x, y: gapY },
      { x: sideX, y: gapY },
      { x: sideX, y: underY },
      { x: L.x, y: underY },
    ]
    // Etiket, boşluktaki yatay parçanın alttaki kutunun üstüne denk gelen kısmında:
    // böylece her zaman iki kutunun arasında kalır.
    const from = Math.max(Math.min(U.x, sideX), l.rect.x)
    const to = Math.min(Math.max(U.x, sideX), l.rect.x + l.rect.width)
    label = { x: to > from ? (from + to) / 2 : (U.x + sideX) / 2, y: gapY }
  } else {
    // Yan yana ya da üst üste gelmeyen kutular: ikisinin de altından tek yatay parça.
    bends = [
      { x: U.x, y: underY },
      { x: L.x, y: underY },
    ]
    label = mid(bends[0], bends[1])
  }
  return { bends: aIsUpper ? bends : [...bends].reverse(), label }
}

/** Biri aşağı, diğeri yukarı bakan portlar (ör. router'ın LAN'ı → alttaki switch'in üst sırası). */
function downToUp(down: End, up: End): { bends: XYPosition[]; label: XYPosition } {
  const D = borderPoint(down)
  const T = borderPoint(up)

  if (up.rect.y >= bottomOf(down.rect) + 2 * GAP_PAD) {
    // Hedef aşağıda: iki kutunun arasındaki boşlukta tek yatay parça.
    const y = clamp(
      (bottomOf(down.rect) + up.rect.y) / 2 + spread(down),
      bottomOf(down.rect) + GAP_PAD,
      up.rect.y - GAP_PAD,
    )
    const bends = [
      { x: D.x, y },
      { x: T.x, y },
    ]
    return { bends, label: mid(bends[0], bends[1]) }
  }

  // Hedef yukarıda ya da yan yana: iki kutunun da dışından dolaş.
  const yDown = bottomOf(down.rect) + CLEAR + lanes(down)
  const yUp = up.rect.y - CLEAR - lanes(up)
  const left = Math.min(down.rect.x, up.rect.x) - MARGIN - lanes(down)
  const right =
    Math.max(down.rect.x + down.rect.width, up.rect.x + up.rect.width) + MARGIN + lanes(down)
  const center = (D.x + T.x) / 2
  const sideX = Math.abs(center - left) <= Math.abs(center - right) ? left : right
  const bends = [
    { x: D.x, y: yDown },
    { x: sideX, y: yDown },
    { x: sideX, y: yUp },
    { x: T.x, y: yUp },
  ]
  return { bends, label: mid(bends[1], bends[2]) }
}

/** Y eksenini çevirir: "ikisi de yukarı bakıyor" durumu "ikisi de aşağı" olarak çözülür. */
const flipPoint = (p: XYPosition): XYPosition => ({ x: p.x, y: -p.y })
const flipEnd = (e: End): End => ({
  ...e,
  side: Position.Bottom,
  port: flipPoint(e.port),
  rect: { ...e.rect, y: -bottomOf(e.rect) },
})

/**
 * İki port arasında dik açılı otomatik yol. Yalnızca yukarı / aşağı bakan portları çözer;
 * diğer durumlarda null döner ve çağıran yedek çizime geçer.
 */
export function autoRoute(source: End, target: End): Route | null {
  if (!isVertical(source.side) || !isVertical(target.side)) return null

  let result: { bends: XYPosition[]; label: XYPosition }
  if (source.side === Position.Bottom && target.side === Position.Bottom) {
    result = bothDown(source, target)
  } else if (source.side === Position.Top && target.side === Position.Top) {
    const flipped = bothDown(flipEnd(source), flipEnd(target))
    result = { bends: flipped.bends.map(flipPoint), label: flipPoint(flipped.label) }
  } else if (source.side === Position.Bottom) {
    result = downToUp(source, target)
  } else {
    const reversed = downToUp(target, source)
    result = { bends: [...reversed.bends].reverse(), label: reversed.label }
  }

  return { ...result, points: withEnds(source, target, result.bends) }
}

/** Köşeleri, iki ucun kutu kenarındaki noktalarıyla tam yola çevirir. */
export function withEnds(
  source: Pick<End, 'port' | 'side' | 'rect'>,
  target: Pick<End, 'port' | 'side' | 'rect'>,
  bends: XYPosition[],
): XYPosition[] {
  return [borderPoint(source), ...bends, borderPoint(target)]
}

/** Noktalardan geçen, köşeleri yuvarlatılmış SVG yolu. Art arda aynı noktalar atlanır. */
export function roundedPath(input: XYPosition[], radius = 7): string {
  const points = input.filter(
    (p, i) => i === 0 || Math.abs(p.x - input[i - 1].x) > 0.5 || Math.abs(p.y - input[i - 1].y) > 0.5,
  )
  let d = `M ${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1]
    const corner = points[i]
    const next = points[i + 1]
    const inLength = Math.hypot(corner.x - prev.x, corner.y - prev.y)
    const outLength = Math.hypot(next.x - corner.x, next.y - corner.y)
    const r = Math.min(radius, inLength / 2, outLength / 2)
    const before = {
      x: corner.x - ((corner.x - prev.x) / inLength) * r,
      y: corner.y - ((corner.y - prev.y) / inLength) * r,
    }
    const after = {
      x: corner.x + ((next.x - corner.x) / outLength) * r,
      y: corner.y + ((next.y - corner.y) / outLength) * r,
    }
    d += ` L ${before.x} ${before.y} Q ${corner.x} ${corner.y} ${after.x} ${after.y}`
  }
  const last = points[points.length - 1]
  return `${d} L ${last.x} ${last.y}`
}

/**
 * Yol, kutunun içinden geçiyor mu? Kenara değmek sayılmaz (hat zaten kenardan başlar);
 * yalnızca kutunun iç kısmına giren parçalar sayılır.
 */
export function crossesRect(points: XYPosition[], rect: Rect, inset = 3): boolean {
  const left = rect.x + inset
  const right = rect.x + rect.width - inset
  const top = rect.y + inset
  const bottom = rect.y + rect.height - inset
  if (right <= left || bottom <= top) return false

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    // Liang–Barsky: parçanın dikdörtgenle kesişen aralığı [t0, t1].
    let t0 = 0
    let t1 = 1
    const dx = b.x - a.x
    const dy = b.y - a.y
    const edges: [number, number][] = [
      [-dx, a.x - left],
      [dx, right - a.x],
      [-dy, a.y - top],
      [dy, bottom - a.y],
    ]
    let inside = true
    for (const [p, q] of edges) {
      if (p === 0) {
        if (q < 0) inside = false
      } else {
        const r = q / p
        if (p < 0) t0 = Math.max(t0, r)
        else t1 = Math.min(t1, r)
      }
      if (!inside || t0 > t1) {
        inside = false
        break
      }
    }
    if (inside && t1 - t0 > 0) return true
  }
  return false
}
