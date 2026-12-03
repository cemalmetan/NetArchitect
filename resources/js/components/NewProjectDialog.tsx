import { Plus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTopology } from '@/stores/topology'
import { VLAN_COLORS } from '@/topology/types'
import type { Vlan } from '@/topology/types'

/** While editing, the number is kept as text, to allow an empty row. */
interface Row {
  key: number
  id: string
  name: string
  subnet: string
  color: string
}

/** A commonly used starting list; the names come from the translation. */
const SUGGESTED = [
  { id: 1, key: 'management' },
  { id: 10, key: 'server' },
  { id: 20, key: 'camera' },
  { id: 30, key: 'phone' },
  { id: 40, key: 'wifi' },
  { id: 50, key: 'guest' },
] as const

let nextKey = 1

function toRow(vlan: Vlan): Row {
  return { key: nextKey++, id: String(vlan.id), name: vlan.name, subnet: vlan.subnet, color: vlan.color }
}

/** New project dialog: the project name and the list of VLANs to add to the project from the start. */
export function NewProjectDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const currentVlans = useTopology((s) => s.vlans)
  const createProject = useTopology((s) => s.createProject)
  const nameInput = useRef<HTMLInputElement>(null)

  const suggested = (): Row[] =>
    SUGGESTED.map((v, i) =>
      toRow({
        id: v.id,
        name: t(`project.suggested.${v.key}`),
        subnet: '',
        color: VLAN_COLORS[i % VLAN_COLORS.length],
      }),
    )

  const [name, setName] = useState(t('project.newDefault'))
  // Start with the open project's VLANs if it has any, otherwise with the suggested list.
  const [rows, setRows] = useState<Row[]>(() =>
    currentVlans.length ? currentVlans.map(toRow) : suggested(),
  )
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    nameInput.current?.select()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const update = (key: number, patch: Partial<Row>) =>
    setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  function addRow() {
    setRows((list) => [
      ...list,
      { key: nextKey++, id: '', name: '', subnet: '', color: VLAN_COLORS[list.length % VLAN_COLORS.length] },
    ])
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    // Rows whose number is left empty are ignored.
    const filled = rows.filter((r) => r.id.trim() !== '')
    const ids = filled.map((r) => Number(r.id))
    if (ids.some((n) => !Number.isInteger(n) || n < 1 || n > 4094)) {
      setError(t('project.vlanRange'))
      return
    }
    if (new Set(ids).size !== ids.length) {
      setError(t('project.vlanDuplicate'))
      return
    }
    const vlans: Vlan[] = filled
      .map((r) => ({ id: Number(r.id), name: r.name.trim(), subnet: r.subnet.trim(), color: r.color }))
      .sort((x, y) => x.id - y.id)
    void createProject(name.trim() || t('project.newDefault'), vlans)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-project-title"
        onSubmit={submit}
        className="flex max-h-full w-full max-w-xl flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground shadow-lg"
      >
        <h2 id="new-project-title" className="text-base font-semibold">
          {t('project.new')}
        </h2>

        <label className="block space-y-1 text-xs text-muted-foreground">
          <span>{t('project.name')}</span>
          <Input ref={nameInput} required value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-auto text-sm font-medium">{t('project.vlanList')}</h3>
          <Button type="button" variant="outline" size="xs" onClick={() => setRows(suggested())}>
            {t('project.loadSuggested')}
          </Button>
          {currentVlans.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => setRows(currentVlans.map(toRow))}
            >
              {t('project.copyCurrent')}
            </Button>
          )}
          <Button type="button" variant="outline" size="xs" onClick={() => setRows([])}>
            {t('project.clearVlans')}
          </Button>
        </div>
        <p className="-mt-2 text-xs text-muted-foreground">{t('project.vlanHint')}</p>

        <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
          {rows.map((row) => (
            <li key={row.key} className="flex items-center gap-1.5">
              <input
                type="color"
                value={row.color}
                onChange={(e) => update(row.key, { color: e.target.value })}
                aria-label={t('vlan.color')}
                className="h-8 w-9 shrink-0 cursor-pointer rounded border bg-background"
              />
              <Input
                type="number"
                min={1}
                max={4094}
                value={row.id}
                onChange={(e) => update(row.key, { id: e.target.value })}
                placeholder={t('vlan.id')}
                aria-label={t('vlan.id')}
                className="h-8 w-20 shrink-0 font-mono"
              />
              <Input
                value={row.name}
                onChange={(e) => update(row.key, { name: e.target.value })}
                placeholder={t('vlan.name')}
                aria-label={t('vlan.name')}
                className="h-8 min-w-0 flex-1"
              />
              <Input
                value={row.subnet}
                onChange={(e) => update(row.key, { subnet: e.target.value })}
                placeholder="192.168.1.0/24"
                aria-label={t('vlan.subnet')}
                className="hidden h-8 w-36 shrink-0 font-mono sm:block"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t('workflow.delete')}
                title={t('workflow.delete')}
                onClick={() => setRows((list) => list.filter((r) => r.key !== row.key))}
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
        <Button type="button" variant="outline" size="sm" className="self-start" onClick={addRow}>
          <Plus />
          {t('vlan.add')}
        </Button>

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 border-t pt-3">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button type="submit">{t('project.create')}</Button>
        </div>
      </form>
    </div>
  )
}
