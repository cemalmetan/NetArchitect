/**
 * Undo / redo stack of whole-document snapshots. The store records the previous snapshot after
 * each settled change; undo hands back the previous snapshot and remembers the current one for redo.
 */
export class History<T> {
  private past: T[] = []
  private future: T[] = []
  private readonly limit: number

  constructor(limit = 100) {
    this.limit = limit
  }

  get canUndo(): boolean {
    return this.past.length > 0
  }

  get canRedo(): boolean {
    return this.future.length > 0
  }

  /** A new change was made: `previous` becomes undoable and the redo list is dropped. */
  record(previous: T): void {
    this.past.push(previous)
    if (this.past.length > this.limit) this.past.shift()
    this.future = []
  }

  /** Returns the snapshot to restore, or undefined when there is nothing to undo. */
  undo(current: T): T | undefined {
    const previous = this.past.pop()
    if (previous !== undefined) this.future.push(current)
    return previous
  }

  redo(current: T): T | undefined {
    const next = this.future.pop()
    if (next !== undefined) this.past.push(current)
    return next
  }

  clear(): void {
    this.past = []
    this.future = []
  }
}
