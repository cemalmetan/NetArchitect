import { Position } from '@xyflow/react'
import { describe, expect, it } from 'vitest'
import { autoRoute, chooseSide, crossesRect, manualRoute, rowOffset, roundedPath, type End, type Rect } from '@/topology/route'

const box = (x: number, y: number, width = 200, height = 100): Rect => ({ x, y, width, height })

const end = (rect: Rect, over: Partial<End> = {}): End => ({
  port: { x: rect.x + 40, y: rect.y + 60 },
  facing: Position.Bottom,
  kind: 'rj45',
  rect,
  lane: 0,
  twoRows: false,
  ...over,
})

/** Every segment is horizontal or vertical. */
const orthogonal = (points: { x: number; y: number }[]) =>
  points.slice(1).every((p, i) => Math.abs(p.x - points[i].x) < 0.5 || Math.abs(p.y - points[i].y) < 0.5)

describe('chooseSide', () => {
  const self = box(0, 0)

  it('leaves from the bottom when the other device is below', () => {
    expect(chooseSide('rj45', self, box(0, 300))).toBe('bottom')
    expect(chooseSide('sfp+', self, box(0, 300))).toBe('bottom')
  })

  it('never leaves from the top: SFP goes right, copper goes left', () => {
    expect(chooseSide('sfp', self, box(0, -300))).toBe('right')
    expect(chooseSide('rj45', self, box(0, -300))).toBe('left')
    expect(chooseSide('wan', self, box(0, -300))).toBe('left')
  })

  it('uses its own side for a neighbor on that side, otherwise the bottom', () => {
    expect(chooseSide('sfp', self, box(400, 0))).toBe('right')
    expect(chooseSide('sfp', self, box(-400, 0))).toBe('bottom')
    expect(chooseSide('rj45', self, box(-400, 0))).toBe('left')
    expect(chooseSide('rj45', self, box(400, 0))).toBe('bottom')
  })
})

describe('rowOffset', () => {
  it('shifts the two rows of a two-row grid apart', () => {
    expect(rowOffset(Position.Top, false)).toBe(0)
    expect(rowOffset(Position.Top, true)).toBeLessThan(0)
    expect(rowOffset(Position.Bottom, true)).toBeGreaterThan(0)
  })
})

describe('crossesRect', () => {
  const rect = box(0, 0, 100, 100)

  it('detects a path through the inside', () => {
    expect(crossesRect([{ x: -50, y: 50 }, { x: 150, y: 50 }], rect)).toBe(true)
  })

  it('ignores paths that only touch the edge or pass outside', () => {
    expect(crossesRect([{ x: -50, y: 0 }, { x: 150, y: 0 }], rect)).toBe(false)
    expect(crossesRect([{ x: -50, y: 150 }, { x: 150, y: 150 }], rect)).toBe(false)
    expect(crossesRect([{ x: 50, y: 100 }, { x: 50, y: 200 }], rect)).toBe(false)
  })
})

describe('autoRoute', () => {
  const layouts: [string, Rect, Rect][] = [
    ['stacked', box(0, 0), box(0, 300)],
    ['side by side', box(0, 0), box(400, 0)],
    ['diagonal', box(0, 0), box(500, 400)],
    ['target above', box(0, 400), box(300, 0)],
  ]

  it.each(layouts)('routes around both devices (%s)', (_, a, b) => {
    const route = autoRoute(end(a), end(b, { kind: 'sfp' }))
    expect(crossesRect(route.outer, a)).toBe(false)
    expect(crossesRect(route.outer, b)).toBe(false)
    expect(orthogonal(route.outer)).toBe(true)
  })

  it('starts and ends at the ports and keeps the label on the path', () => {
    const a = box(0, 0)
    const b = box(0, 300)
    const source = end(a)
    const target = end(b)
    const route = autoRoute(source, target)
    // The source leaves from its bottom edge (the device draws the part inside); the target, whose
    // neighbor is above, leaves from the side, so the path runs all the way to its port.
    expect(route.points[0]).toEqual({ x: source.port.x, y: a.y + a.height })
    expect(route.points[route.points.length - 1]).toEqual(target.port)
    const xs = route.outer.map((p) => p.x)
    const ys = route.outer.map((p) => p.y)
    expect(route.label.x).toBeGreaterThanOrEqual(Math.min(...xs))
    expect(route.label.x).toBeLessThanOrEqual(Math.max(...xs))
    expect(route.label.y).toBeGreaterThanOrEqual(Math.min(...ys))
    expect(route.label.y).toBeLessThanOrEqual(Math.max(...ys))
  })

  it('keeps parallel links on different lanes', () => {
    const a = box(0, 0)
    const b = box(0, 300)
    const one = autoRoute(end(a), end(b, { lane: 0 }))
    const two = autoRoute(end(a, { lane: 1 }), end(b, { lane: 1 }))
    expect(one.bends).not.toEqual(two.bends)
  })
})

describe('manualRoute', () => {
  it('passes through the user-placed bends', () => {
    const bends = [{ x: 300, y: 150 }, { x: 300, y: 250 }]
    const route = manualRoute(end(box(0, 0)), end(box(0, 300)), bends)
    expect(route.bends).toEqual(bends)
    expect(route.points.slice(route.lead, route.lead + 2)).toEqual(bends)
  })
})

describe('roundedPath', () => {
  it('draws straight lines without curves', () => {
    expect(roundedPath([{ x: 0, y: 0 }, { x: 10, y: 0 }])).toBe('M 0 0 L 10 0')
  })

  it('rounds corners and skips repeated points', () => {
    const d = roundedPath([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }])
    expect(d).toBe('M 0 0 L 93 0 Q 100 0 100 7 L 100 100')
  })
})
