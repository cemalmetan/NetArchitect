import { Position } from '@xyflow/react'
import type { XYPosition } from '@xyflow/react'
import type { PortKind } from '@/topology/types'

/** Rectangle of a box in canvas coordinates. */
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/**
 * The edge a link leaves the box from. Rule: a link never leaves / enters from the top.
 * - SFP ports sit on the right of the box: from the right or the bottom.
 * - LAN and WAN ports: from the left or the bottom.
 */
export type Side = 'bottom' | 'left' | 'right'

/** Distance from the edge when routing around the bottom of a box. */
const CLEAR = 22
/** Gap left when routing around the side of a box. */
const MARGIN = 26
/** Lane spacing so links entering the same box do not overlap. */
const LANE = 8
/** Vertical gap needed for the other box to count as "below / above". */
const APART = 10
/** Horizontal shift of ends leaving from the bottom on a two-row port grid: top row left, bottom row right. */
const ROW_OFFSET = 5

export interface End {
  /** The port's connection point: the handle edge given by React Flow. */
  port: XYPosition
  /** The direction the handle faces; on a two-row grid the top row ports are marked `Top`. */
  facing: Position
  kind: PortKind
  rect: Rect
  /** The port's order in the box; to separate parallel links from each other. */
  lane: number
  /** Does the box show its ports as a two-row grid? */
  twoRows: boolean
}

export interface Route {
  /** Port to port, all points to draw (including the part inside the box). */
  points: XYPosition[]
  /** Corners outside the boxes that the user can drag. */
  bends: XYPosition[]
  /** Number of fixed points in `points` that come before the corners. */
  lead: number
  /** Outer path from box edge to box edge; the check for passing over a box uses it. */
  outer: XYPosition[]
  label: XYPosition
}

const bottomOf = (r: Rect) => r.y + r.height
const rightOf = (r: Rect) => r.x + r.width
const centerX = (r: Rect) => r.x + r.width / 2
const mid = (a: XYPosition, b: XYPosition): XYPosition => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const lanes = (end: Pick<End, 'lane'>) => (end.lane % 8) * LANE

/**
 * Which edge the port leaves from: the allowed edge closest to where the other box is.
 * - Other box below: from the bottom.
 * - Above: from the side (no exit from the top): SFP from the right, LAN/WAN from the left.
 * - Side by side: from the side if the other box is on the port's own side (right for SFP, left for
 *   LAN/WAN), otherwise from the bottom.
 */
export function chooseSide(kind: PortKind, self: Rect, other: Rect): Side {
  const own: Side = kind === 'sfp' || kind === 'sfp+' ? 'right' : 'left'
  if (other.y >= bottomOf(self) + APART) return 'bottom'
  if (bottomOf(other) <= self.y - APART) return own
  const otherIsRight = centerX(other) >= centerX(self)
  return (own === 'right') === otherIsRight ? own : 'bottom'
}

/** Horizontal shift of ends leaving from the bottom, so the top and bottom row ends do not overlap. */
export function rowOffset(facing: Position, twoRows: boolean): number {
  if (!twoRows) return 0
  return facing === Position.Top ? -ROW_OFFSET : ROW_OFFSET
}

interface Exit {
  /** Points the link draws inside the box, from the port to the edge (empty for a bottom exit: the box draws it). */
  inside: XYPosition[]
  /** Point on the box edge. */
  border: XYPosition
  /** First point, perpendicular out from the edge. */
  stub: XYPosition
}

/**
 * How the port leaves the box.
 * - Bottom: the bottom edge of the box, level with the port. The box draws the part between port and edge,
 *   and the line passes behind the sections below; link labels are not covered.
 * - Side: the link goes sideways through the empty lane just below the port row (above it for the top row);
 *   it does not pass over port squares or text.
 */
function exitOf(end: End, side: Side): Exit {
  if (side === 'bottom') {
    const border = { x: end.port.x + rowOffset(end.facing, end.twoRows), y: bottomOf(end.rect) }
    return { inside: [], border, stub: { x: border.x, y: border.y + CLEAR + lanes(end) } }
  }
  const up = end.facing === Position.Top
  // Lane: about 16 px of room below the bottom row, ~8 px above the top row.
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
 * Does the path pass through the box? Touching the edge does not count (the link starts at the edge anyway);
 * only parts that enter the box's interior count.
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
    // Liang–Barsky: the segment's interval [t0, t1] intersecting the rectangle.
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

/** Drops consecutive identical points and intermediate points lying on the same line. */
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
 * Joins two perpendicular exit points with right-angled segments. Several candidate paths are tried; among those that
 * do not pass over either box, the shortest one with the fewest corners is chosen.
 */
function connect(source: Exit, target: Exit, a: Rect, b: Rect, spread: number): XYPosition[] {
  const p = source.stub
  const q = target.stub
  const left = Math.min(a.x, b.x) - MARGIN - spread
  const right = Math.max(rightOf(a), rightOf(b)) + MARGIN + spread
  const below = Math.max(bottomOf(a), bottomOf(b)) + CLEAR + spread
  const mx = (p.x + q.x) / 2
  const my = (p.y + q.y) / 2
  // Boxes stacked: the middle of the gap between them, the most natural spot for the horizontal segment.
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
    // First sideways from the gap, then down / up from the outside.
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
  // If none fits (boxes nested, etc.) the path that goes around the outermost.
  return best ?? simplify([p, { x: p.x, y: below }, { x: q.x, y: below }, q])
}

/** Best place for the label: the middle of the longest horizontal segment of the outer path. */
function labelOn(outer: XYPosition[]): XYPosition {
  let best = mid(outer[0], outer[outer.length - 1])
  let bestLength = -1
  for (let i = 0; i < outer.length - 1; i++) {
    const a = outer[i]
    const b = outer[i + 1]
    const horizontal = Math.abs(a.y - b.y) < 0.5
    const length = Math.abs(b.x - a.x) + Math.abs(b.y - a.y)
    // Horizontal segments suit text better; vertical ones only if there is no longer horizontal one.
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

/** Right-angled automatic path between two ports that does not pass over the boxes. */
export function autoRoute(source: End, target: End): Route {
  const from = exitOf(source, chooseSide(source.kind, source.rect, target.rect))
  const to = exitOf(target, chooseSide(target.kind, target.rect, source.rect))
  const bends = connect(from, to, source.rect, target.rect, lanes(target))
  const route = assemble(from, to, bends)
  return { ...route, label: labelOn(route.outer) }
}

/** Path through corners placed by the user: the ends still leave from the edge by the rule. */
export function manualRoute(source: End, target: End, bends: XYPosition[]): Omit<Route, 'label'> {
  const from = exitOf(source, chooseSide(source.kind, source.rect, target.rect))
  const to = exitOf(target, chooseSide(target.kind, target.rect, source.rect))
  return assemble(from, to, bends)
}

/** SVG path through the points with rounded corners. Consecutive identical points are skipped. */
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
