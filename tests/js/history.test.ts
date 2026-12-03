import { describe, expect, it } from 'vitest'
import { History } from '@/topology/history'

describe('History', () => {
  it('undoes and redoes in order', () => {
    const h = new History<string>()
    expect(h.canUndo).toBe(false)
    h.record('a') // a → b
    h.record('b') // b → c
    expect(h.undo('c')).toBe('b')
    expect(h.undo('b')).toBe('a')
    expect(h.undo('a')).toBeUndefined()
    expect(h.canRedo).toBe(true)
    expect(h.redo('a')).toBe('b')
    expect(h.redo('b')).toBe('c')
    expect(h.redo('c')).toBeUndefined()
  })

  it('drops the redo list on a new change', () => {
    const h = new History<string>()
    h.record('a')
    h.undo('b')
    expect(h.canRedo).toBe(true)
    h.record('a')
    expect(h.canRedo).toBe(false)
  })

  it('keeps at most `limit` steps, forgetting the oldest', () => {
    const h = new History<number>(3)
    for (const n of [1, 2, 3, 4, 5]) h.record(n)
    expect([h.undo(6), h.undo(5), h.undo(4), h.undo(3)]).toEqual([5, 4, 3, undefined])
  })

  it('can be cleared', () => {
    const h = new History<number>()
    h.record(1)
    h.undo(2)
    h.record(3)
    h.clear()
    expect(h.canUndo).toBe(false)
    expect(h.canRedo).toBe(false)
  })
})
