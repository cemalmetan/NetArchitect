import { Position } from '@xyflow/react'
import type { XYPosition } from '@xyflow/react'
import type { PortKind } from '@/topology/types'

/** Tuval koordinatında bir kutunun dikdörtgeni. */
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Hattın kutudan çıktığı kenar. Kural: hat hiçbir zaman üstten çıkmaz / girmez.
 * - SFP portları kutunun sağında durur: sağdan ya da alttan.
 * - LAN ve WAN portları: soldan ya da alttan.
 */
export type Side = 'bottom' | 'left' | 'right'

/** Kutunun altından dolaşırken kenardan uzaklık. */
const CLEAR = 22
/** Kutunun yanından dolaşırken bırakılan boşluk. */
const MARGIN = 26
/** Aynı kutuya giren hatlar üst üste binmesin diye şerit aralığı. */
const LANE = 8
/** Karşı kutunun "altta / üstte" sayılması için gereken dikey boşluk. */
const APART = 10
/** İki sıralı port ızgarasında alttan çıkan uçların yatay kayması: üst sıra sola, alt sıra sağa. */
const ROW_OFFSET = 5

export interface End {
  /** Portun bağlantı noktası: React Flow'un verdiği tutamaç kenarı. */
  port: XYPosition
  /** Tutamacın baktığı yön; iki sıralı ızgarada üst sıra portları `Top` ile işaretlidir. */
  facing: Position
  kind: PortKind
  rect: Rect
  /** Portun kutudaki sırası; paralel hatları birbirinden ayırmak için. */
  lane: number
  /** Kutu portlarını iki sıralı ızgara olarak mı gösteriyor? */
  twoRows: boolean
}

export interface Route {
  /** Porttan porta, çizilecek tüm noktalar (kutunun içindeki kısım dahil). */
  points: XYPosition[]
  /** Kutuların dışında kalan, kullanıcının sürükleyebildiği köşeler. */
  bends: XYPosition[]
  /** `points` içinde köşelerden önce gelen sabit nokta sayısı. */
  lead: number
  /** Kutu kenarından kutu kenarına dış yol; kutu üstünden geçme denetimi bununla yapılır. */
  outer: XYPosition[]
  label: XYPosition
}

const bottomOf = (r: Rect) => r.y + r.height
const rightOf = (r: Rect) => r.x + r.width
const centerX = (r: Rect) => r.x + r.width / 2
const mid = (a: XYPosition, b: XYPosition): XYPosition => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const lanes = (end: Pick<End, 'lane'>) => (end.lane % 8) * LANE

/**
 * Portun hangi kenardan çıkacağı: karşı kutu nerede ise oraya en yakın, izin verilen kenar.
 * - Karşı kutu aşağıdaysa alttan.
 * - Yukarıdaysa yandan (üstten çıkış yok): SFP sağdan, LAN/WAN soldan.
 * - Yan yanaysa: karşı kutu portun kendi yanındaysa (SFP için sağ, LAN/WAN için sol) yandan,
 *   değilse alttan.
 */
export function chooseSide(kind: PortKind, self: Rect, other: Rect): Side {
  const own: Side = kind === 'sfp' || kind === 'sfp+' ? 'right' : 'left'
  if (other.y >= bottomOf(self) + APART) return 'bottom'
  if (bottomOf(other) <= self.y - APART) return own
  const otherIsRight = centerX(other) >= centerX(self)
  return (own === 'right') === otherIsRight ? own : 'bottom'
}

/** Alttan çıkan ucun yatay kayması: iki sıralı ızgarada üst ve alt sıranın uçları üst üste binmesin. */
export function rowOffset(facing: Position, twoRows: boolean): number {
  if (!twoRows) return 0
  return facing === Position.Top ? -ROW_OFFSET : ROW_OFFSET
}

interface Exit {
  /** Kutunun içinde, porttan kenara kadar hattın çizdiği noktalar (alttan çıkışta boş: onu kutu çizer). */
  inside: XYPosition[]
  /** Kutu kenarındaki nokta. */
  border: XYPosition
  /** Kenardan dışarı dik çıkılan ilk nokta. */
  stub: XYPosition
}

/**
 * Portun kutudan çıkışı.
 * - Alttan: kutunun alt kenarı, portun hizasında. Port ile kenar arasını kutu çizer ve çizgi alttaki
 *   bölümlerin arkasından geçer; hat yazıları kapatmaz.
 * - Yandan: hat, port sırasının hemen altındaki (üst sıra için üstündeki) boş şeritten yana gider;
 *   port karelerinin ve yazıların üstünden geçmez.
 */
function exitOf(end: End, side: Side): Exit {
  if (side === 'bottom') {
    const border = { x: end.port.x + rowOffset(end.facing, end.twoRows), y: bottomOf(end.rect) }
    return { inside: [], border, stub: { x: border.x, y: border.y + CLEAR + lanes(end) } }
  }
  const up = end.facing === Position.Top
  // Şerit: alt sıranın altında ~16 px, üst sıranın üstünde ~8 px yer var.
  const gutter = up ? end.port.y - 3 - (end.lane % 2) * 3 : end.port.y + 5 + (end.lane % 3) * 4
  const edgeX = side === 'left' ? end.rect.x : rightOf(end.rect)
  const out = MARGIN + lanes(end)
  return {
    inside: [end.port, { x: end.port.x, y: gutter }],
    border: { x: edgeX, y: gutter },
    stub: { x: side === 'left' ? edgeX - out : edgeX + out, y: gutter },
  }
}

/**
 * Yol, kutunun içinden geçiyor mu? Kenara değmek sayılmaz (hat zaten kenardan başlar);
 * yalnızca kutunun iç kısmına giren parçalar sayılır.
 */
export function crossesRect(points: XYPosition[], rect: Rect, inset = 3): boolean {
  const left = rect.x + inset
  const right = rightOf(rect) - inset
  const top = rect.y + inset
  const bottom = bottomOf(rect) - inset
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

function lengthOf(points: XYPosition[]): number {
  let total = 0
  for (let i = 0; i < points.length - 1; i++) {
    total += Math.abs(points[i + 1].x - points[i].x) + Math.abs(points[i + 1].y - points[i].y)
  }
  return total
}

/** Art arda aynı ve aynı doğru üzerindeki ara noktaları atar. */
function simplify(points: XYPosition[]): XYPosition[] {
  const out: XYPosition[] = []
  for (const p of points) {
    const last = out[out.length - 1]
    if (last && Math.abs(last.x - p.x) < 0.5 && Math.abs(last.y - p.y) < 0.5) continue
    const before = out[out.length - 2]
    if (
      before &&
      last &&
      ((Math.abs(before.x - last.x) < 0.5 && Math.abs(last.x - p.x) < 0.5) ||
        (Math.abs(before.y - last.y) < 0.5 && Math.abs(last.y - p.y) < 0.5))
    ) {
      out[out.length - 1] = p
      continue
    }
    out.push(p)
  }
  return out
}

/**
 * İki dik çıkış noktasını dik açılı parçalarla birleştirir. Birkaç aday yol denenir; iki kutunun
 * da üstünden geçmeyenler arasından en kısa ve en az köşeli olan seçilir.
 */
function connect(source: Exit, target: Exit, a: Rect, b: Rect, spread: number): XYPosition[] {
  const p = source.stub
  const q = target.stub
  const left = Math.min(a.x, b.x) - MARGIN - spread
  const right = Math.max(rightOf(a), rightOf(b)) + MARGIN + spread
  const below = Math.max(bottomOf(a), bottomOf(b)) + CLEAR + spread
  const mx = (p.x + q.x) / 2
  const my = (p.y + q.y) / 2
  // İki kutu üst üste duruyorsa aradaki boşluğun ortası: yatay parça için en doğal yer.
  const [upper, lower] = a.y <= b.y ? [a, b] : [b, a]
  const gap = lower.y > bottomOf(upper) ? (bottomOf(upper) + lower.y) / 2 : null

  const candidates: XYPosition[][] = [
    [{ x: q.x, y: p.y }],
    [{ x: p.x, y: q.y }],
    [
      { x: mx, y: p.y },
      { x: mx, y: q.y },
    ],
    [
      { x: p.x, y: my },
      { x: q.x, y: my },
    ],
    ...(gap === null
      ? []
      : [
          [
            { x: p.x, y: gap },
            { x: q.x, y: gap },
          ],
        ]),
    [
      { x: left, y: p.y },
      { x: left, y: q.y },
    ],
    [
      { x: right, y: p.y },
      { x: right, y: q.y },
    ],
    [
      { x: p.x, y: below },
      { x: q.x, y: below },
    ],
    // Önce boşluktan yana, sonra dışarıdan aşağı / yukarı.
    ...(gap === null
      ? []
      : [left, right].map((x) => [
          { x: p.x, y: gap },
          { x, y: gap },
          { x, y: q.y },
        ])),
    ...[left, right].map((x) => [
      { x: p.x, y: below },
      { x, y: below },
      { x, y: q.y },
    ]),
  ]

  let best: XYPosition[] | null = null
  let bestCost = Infinity
  for (const middle of candidates) {
    const bends = simplify([p, ...middle, q])
    const outer = [source.border, ...bends, target.border]
    if (crossesRect(outer, a) || crossesRect(outer, b)) continue
    const cost = lengthOf(outer) + bends.length * 40
    if (cost < bestCost) {
      best = bends
      bestCost = cost
    }
  }
  // Hiçbiri uymuyorsa (kutular iç içe vb.) en dıştan dolaşan yol.
  return best ?? simplify([p, { x: p.x, y: below }, { x: q.x, y: below }, q])
}

/** Etiket için en uygun yer: dış yolun en uzun yatay parçasının ortası. */
function labelOn(outer: XYPosition[]): XYPosition {
  let best = mid(outer[0], outer[outer.length - 1])
  let bestLength = -1
  for (let i = 0; i < outer.length - 1; i++) {
    const a = outer[i]
    const b = outer[i + 1]
    const horizontal = Math.abs(a.y - b.y) < 0.5
    const length = Math.abs(b.x - a.x) + Math.abs(b.y - a.y)
    // Yatay parçalar yazıya daha uygun; dikeyler ancak daha uzun yatay yoksa.
    const score = horizontal ? length : length / 4
    if (score > bestLength) {
      best = mid(a, b)
      bestLength = score
    }
  }
  return best
}

function assemble(source: Exit, target: Exit, bends: XYPosition[]): Omit<Route, 'label'> {
  const outer = [source.border, ...bends, target.border]
  return {
    points: [...source.inside, ...outer, ...[...target.inside].reverse()],
    bends,
    lead: source.inside.length + 1,
    outer,
  }
}

/** İki port arasında, kutuların üstünden geçmeyen dik açılı otomatik yol. */
export function autoRoute(source: End, target: End): Route {
  const from = exitOf(source, chooseSide(source.kind, source.rect, target.rect))
  const to = exitOf(target, chooseSide(target.kind, target.rect, source.rect))
  const bends = connect(from, to, source.rect, target.rect, lanes(target))
  const route = assemble(from, to, bends)
  return { ...route, label: labelOn(route.outer) }
}

/** Kullanıcının yerleştirdiği köşelerle yol: uçlar yine kurala göre kenardan çıkar. */
export function manualRoute(source: End, target: End, bends: XYPosition[]): Omit<Route, 'label'> {
  const from = exitOf(source, chooseSide(source.kind, source.rect, target.rect))
  const to = exitOf(target, chooseSide(target.kind, target.rect, source.rect))
  return assemble(from, to, bends)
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
