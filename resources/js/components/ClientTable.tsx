import { Download, Eye, EyeOff, FileDown, FileText, ListOrdered, Upload, Wand2 } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal } from '@/components/Modal'
import { SecretInput } from '@/components/SecretInput'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { usedPorts, useTopology } from '@/stores/topology'
import { CSV_COLUMNS, exportRows, planImport } from '@/topology/clientCsv'
import type { ImportPlan } from '@/topology/clientCsv'
import { download, parseCsv, toCsv } from '@/topology/csv'
import { useUi } from '@/stores/ui'
import { compareIp, inSubnet, ipSequence, parseIpv4 } from '@/topology/ip'
import { CLIENT_GROUPS, GROUP_COLORS } from '@/topology/types'
import type { InventoryItem, ItemGroup } from '@/topology/types'

const selectClass =
  'h-8 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'
const cellInput = 'h-7 rounded-sm border-transparent bg-transparent px-1.5 text-xs shadow-none hover:border-border focus-visible:border-ring'

/** Columns edited as text; their order is the table order. */
const TEXT_COLUMNS = ['name', 'ip', 'vendor', 'model', 'serial', 'mac', 'username', 'password', 'description'] as const
type TextColumn = (typeof TEXT_COLUMNS)[number]

/** Fields that can be given the same value in a bulk fill. */
const BULK_FIELDS = ['vendor', 'model', 'username', 'password', 'vlan', 'description'] as const
type BulkField = (typeof BULK_FIELDS)[number]

type SortKey = 'location' | 'port' | 'name' | 'ip'

/**
 * Enter: move one row down in the same column (Shift+Enter moves up). Tab already goes left to right.
 * Cells are marked with data-row / data-col.
 */
function moveOnEnter(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== 'Enter') return
  const target = event.target as HTMLElement
  const row = Number(target.dataset.row)
  const col = target.dataset.col
  if (Number.isNaN(row) || !col) return
  event.preventDefault()
  const next = document.querySelector<HTMLInputElement>(
    `[data-row="${row + (event.shiftKey ? -1 : 1)}"][data-col="${col}"]`,
  )
  next?.focus()
  next?.select?.()
}

function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <th
      className={cn(
        'sticky top-0 z-10 border-b bg-card px-1.5 py-1.5 text-left text-[11px] font-semibold whitespace-nowrap text-muted-foreground',
        className,
      )}
    >
      {children}
    </th>
  )
}

/**
 * All client devices in one table: inline editing, filtering, sorting, writing a value to the selected
 * rows in bulk, and assigning sequential IPs. The main place to enter data for many devices such as
 * cameras and PCs.
 */
export function ClientTable({ locationId, onClose }: { locationId?: string; onClose: () => void }) {
  const { t } = useTranslation()
  const items = useTopology((s) => s.items)
  const nodes = useTopology((s) => s.nodes)
  const locations = useTopology((s) => s.locations)
  const vlans = useTopology((s) => s.vlans)
  const updateItems = useTopology((s) => s.updateItems)

  const [location, setLocation] = useState(locationId ?? '')
  const [group, setGroup] = useState<ItemGroup | ''>('')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('location')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [reveal, setReveal] = useState(false)

  const [bulkField, setBulkField] = useState<BulkField>('model')
  const [bulkValue, setBulkValue] = useState('')
  const [startIp, setStartIp] = useState('')
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const [withPasswords, setWithPasswords] = useState(false)
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const projectName = useTopology((s) => s.projectName)


  const locationName = useMemo(
    () => new Map(locations.map((l) => [l.id, l.data.name])),
    [locations],
  )
  /** The switch and port the record is attached to; port numbers are compared numerically when sorting. */
  const portOf = useMemo(() => {
    const map = new Map<string, { label: string; node: string; index: number }>()
    for (const item of items) {
      const node = nodes.find((n) => n.id === item.nodeId)
      const index = node?.data.ports.findIndex((p) => p.id === item.portId) ?? -1
      if (node && index >= 0) {
        map.set(item.id, {
          label: `${node.data.name} · ${node.data.ports[index].name}`,
          node: node.data.name,
          index,
        })
      }
    }
    return map
  }, [items, nodes])

  const rows = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('tr')
    const list = items.filter(
      (i) =>
        (!location || i.locationId === location) &&
        (!group || i.group === group) &&
        (!needle ||
          [i.name, i.ip, i.vendor, i.model, i.serial, i.mac, i.username, i.description, portOf.get(i.id)?.label]
            .join(' ')
            .toLocaleLowerCase('tr')
            .includes(needle)),
    )
    const byPort = (a: InventoryItem, b: InventoryItem) => {
      const pa = portOf.get(a.id)
      const pb = portOf.get(b.id)
      if (!pa || !pb) return pa ? -1 : pb ? 1 : 0
      return pa.node.localeCompare(pb.node, 'tr', { numeric: true }) || pa.index - pb.index
    }
    const compare: Record<SortKey, (a: InventoryItem, b: InventoryItem) => number> = {
      location: (a, b) =>
        (locationName.get(a.locationId) ?? '').localeCompare(locationName.get(b.locationId) ?? '', 'tr') ||
        a.group.localeCompare(b.group) ||
        byPort(a, b) ||
        a.name.localeCompare(b.name, 'tr', { numeric: true }),
      port: (a, b) => byPort(a, b) || a.name.localeCompare(b.name, 'tr', { numeric: true }),
      name: (a, b) => a.name.localeCompare(b.name, 'tr', { numeric: true }),
      ip: (a, b) => compareIp(a.ip, b.ip),
    }
    return [...list].sort(compare[sort])
  }, [items, location, group, query, sort, portOf, locationName])

  /** Downloads the visible rows (with filter and sort applied) as a CSV that Excel can open. */
  function exportCsv() {
    const { header, rows: lines } = exportRows(t, rows, locations, nodes, withPasswords)
    const date = new Date().toISOString().slice(0, 10)
    const safe = (projectName || 'proje').replace(/[^\p{L}\p{N}_-]+/gu, '-')
    download(`${safe}-client-${date}.csv`, toCsv(header, lines))
  }

  /** Empty template containing only the header row and one sample row. */
  function downloadTemplate() {
    const header = CSV_COLUMNS.map((c) => t(`csv.col.${c}`))
    const example = CSV_COLUMNS.map((c) => t(`csv.example.${c}`))
    download(`client-sablon.csv`, toCsv(header, [example]))
  }

  async function readFile(file: File | undefined) {
    if (!file) return
    const text = await file.text()
    const state = useTopology.getState()
    setPlan(
      planImport(
        t,
        parseCsv(text),
        { ...state, usedPorts: usedPorts(state) },
        location || (locations.length === 1 ? locations[0].id : null),
      ),
    )
    setMessage(null)
    if (fileInput.current) fileInput.current.value = ''
  }

  function applyImport() {
    if (!plan) return
    const store = useTopology.getState()
    store.addItems(plan.creates)
    store.updateItems(plan.updates.map(({ id, patch }) => ({ id, patch })))
    for (const update of plan.updates) {
      if (update.port) store.assignItem(update.id, update.port.nodeId, update.port.portId)
    }
    setMessage({
      text: t('csv.applied', { created: plan.creates.length, updated: plan.updates.length }),
      error: false,
    })
    setPlan(null)
  }

  // The selection only applies to visible rows; rows hidden by a changed filter do not count.
  const visibleSelected = rows.filter((r) => selected.has(r.id))
  const allSelected = rows.length > 0 && visibleSelected.length === rows.length

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))
  }

  /** Rows the bulk action applies to: the selected ones, or all visible rows when nothing is selected. */
  const targets = visibleSelected.length ? visibleSelected : rows

  function applyBulk() {
    if (targets.length === 0) return
    const value = bulkValue.trim()
    const patch =
      bulkField === 'vlan'
        ? { vlan: value ? Number(value) : null }
        : { [bulkField]: bulkField === 'password' ? bulkValue : value }
    updateItems(targets.map((r) => ({ id: r.id, patch })))
    setMessage({ text: t('clients.bulkDone', { count: targets.length }), error: false })
  }

  function applyIps() {
    const sequence = ipSequence(startIp, targets.length)
    if (!sequence) {
      setMessage({ text: t('clients.ipInvalid'), error: true })
      return
    }
    // Whether the same IP is used by another record (outside this operation).
    const others = new Set(
      items.filter((i) => !targets.some((r) => r.id === i.id) && i.ip).map((i) => parseIpv4(i.ip)),
    )
    const clash = sequence.find((ip) => others.has(parseIpv4(ip)))
    // If its VLAN has an IP network, does the given IP spill outside that network?
    // (e.g. starting at .254 and rolling over to .4.x)
    const outside = targets.filter((r, index) => {
      const subnet = vlans.find((v) => v.id === r.vlan)?.subnet ?? ''
      return inSubnet(sequence[index], subnet) === false
    })
    updateItems(targets.map((r, index) => ({ id: r.id, patch: { ip: sequence[index] } })))
    const done = t('clients.ipDone', { count: targets.length, first: sequence[0], last: sequence[sequence.length - 1] })
    const problems = [
      clash && t('clients.ipClash', { ip: clash }),
      outside.length > 0 && t('clients.ipOutside', { count: outside.length, first: outside[0].name }),
    ].filter(Boolean)
    setMessage({ text: [done, ...problems].join(' '), error: problems.length > 0 })
  }

  // If the same IP appears in more than one record, the cell gets a red border.
  const duplicateIps = useMemo(() => {
    const seen = new Map<string, number>()
    for (const i of items) if (i.ip.trim()) seen.set(i.ip.trim(), (seen.get(i.ip.trim()) ?? 0) + 1)
    return new Set([...seen].filter(([, n]) => n > 1).map(([ip]) => ip))
  }, [items])

  const vlanOf = (id: number | null) => vlans.find((v) => v.id === id)

  return (
    <Modal title={t('clients.title')} onClose={onClose} className="max-w-[min(96vw,1400px)]">
      <div className="space-y-3">
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            aria-label={t('location.title')}
            className={selectClass}
          >
            <option value="">{t('clients.allLocations')}</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.data.name}
              </option>
            ))}
          </select>
          <select
            value={group}
            onChange={(e) => setGroup(e.target.value as ItemGroup | '')}
            aria-label={t('inventory.group')}
            className={selectClass}
          >
            <option value="">{t('clients.allGroups')}</option>
            {CLIENT_GROUPS.map((g) => (
              <option key={g} value={g}>
                {t(`group.${g}`)}
              </option>
            ))}
          </select>
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('clients.search')}
            aria-label={t('clients.search')}
            className="h-8 w-56"
          />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            aria-label={t('clients.sort')}
            className={selectClass}
          >
            {(['location', 'port', 'name', 'ip'] as const).map((key) => (
              <option key={key} value={key}>
                {t(`clients.sortBy.${key}`)}
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" onClick={() => setReveal((v) => !v)}>
            {reveal ? <EyeOff /> : <Eye />}
            {t(reveal ? 'clients.hidePasswords' : 'clients.showPasswords')}
          </Button>
          <span className="ml-auto text-xs text-muted-foreground">
            {t('clients.count', { shown: rows.length, total: items.length })}
          </span>
        </div>

        {/* Excel / CSV */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={rows.length === 0}>
            <Download />
            {t('csv.export', { count: rows.length })}
          </Button>
          <label className="flex items-center gap-1.5 text-muted-foreground">
            <input
              type="checkbox"
              checked={withPasswords}
              onChange={(e) => setWithPasswords(e.target.checked)}
            />
            {t('csv.withPasswords')}
          </label>
          <span className="text-muted-foreground">·</span>
          <input
            ref={fileInput}
            type="file"
            accept=".csv,text/csv,text/plain"
            hidden
            onChange={(e) => void readFile(e.target.files?.[0])}
          />
          <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
            <Upload />
            {t('csv.import')}
          </Button>
          <Button variant="ghost" size="sm" onClick={downloadTemplate}>
            <FileDown />
            {t('csv.template')}
          </Button>
        </div>

        {/* Import preview: nothing changes until it is confirmed. */}
        {plan && (
          <div className="space-y-2 rounded-md border border-ring bg-muted/30 p-3 text-sm">
            <p className="font-medium">
              {t('csv.preview', { created: plan.creates.length, updated: plan.updates.length })}
            </p>
            {plan.columns.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {t('csv.columns')}: {plan.columns.map((c) => t(`csv.col.${c}`)).join(', ')}
              </p>
            )}
            {plan.ignored.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {t('csv.ignored')}: {plan.ignored.join(', ')}
              </p>
            )}
            {plan.creates.length > 0 && (
              <p className="text-xs">
                <span className="font-medium">{t('csv.newRows')}:</span>{' '}
                {plan.creates.slice(0, 12).map((c) => c.name).join(', ')}
                {plan.creates.length > 12 && ' …'}
              </p>
            )}
            {plan.updates.length > 0 && (
              <p className="text-xs">
                <span className="font-medium">{t('csv.updatedRows')}:</span>{' '}
                {plan.updates.slice(0, 12).map((u) => u.name).join(', ')}
                {plan.updates.length > 12 && ' …'}
              </p>
            )}
            {plan.problems.length > 0 && (
              <div className="space-y-0.5 text-xs text-destructive">
                <p className="font-medium">{t('csv.problems', { count: plan.problems.length })}</p>
                <ul className="max-h-32 list-disc overflow-y-auto pl-5">
                  {plan.problems.slice(0, 50).map((p, i) => (
                    <li key={i}>
                      {t('csv.line', { line: p.line })}: {p.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={applyImport}
                disabled={plan.creates.length + plan.updates.length === 0}
              >
                {t('csv.apply')}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setPlan(null)}>
                {t('actions.cancel')}
              </Button>
            </div>
          </div>
        )}

        {/* Bulk actions */}
        <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 p-2 text-xs">
          <span className="font-medium">
            {visibleSelected.length
              ? t('clients.targetSelected', { count: visibleSelected.length })
              : t('clients.targetAll', { count: rows.length })}
          </span>
          <span className="text-muted-foreground">·</span>
          <select
            value={bulkField}
            onChange={(e) => {
              setBulkField(e.target.value as BulkField)
              setBulkValue('')
            }}
            aria-label={t('clients.bulkField')}
            className={selectClass}
          >
            {BULK_FIELDS.map((f) => (
              <option key={f} value={f}>
                {t(`clients.col.${f}`)}
              </option>
            ))}
          </select>
          {bulkField === 'vlan' ? (
            <select
              value={bulkValue}
              onChange={(e) => setBulkValue(e.target.value)}
              aria-label={t('clients.bulkValue')}
              className={selectClass}
            >
              <option value="">—</option>
              {vlans.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.id} · {v.name}
                </option>
              ))}
            </select>
          ) : bulkField === 'password' ? (
            <SecretInput
              value={bulkValue}
              onChange={setBulkValue}
              revealed={reveal}
              aria-label={t('clients.bulkValue')}
              className="h-8 w-44"
            />
          ) : (
            <Input
              value={bulkValue}
              onChange={(e) => setBulkValue(e.target.value)}
              placeholder={t('clients.bulkValue')}
              aria-label={t('clients.bulkValue')}
              className="h-8 w-44"
            />
          )}
          <Button size="sm" onClick={applyBulk} disabled={targets.length === 0}>
            <Wand2 />
            {t('clients.bulkApply')}
          </Button>
          <span className="text-muted-foreground">·</span>
          <Input
            value={startIp}
            onChange={(e) => setStartIp(e.target.value)}
            placeholder="192.168.3.11"
            aria-label={t('clients.startIp')}
            title={t('clients.startIp')}
            className="h-8 w-36 font-mono"
          />
          <Button size="sm" variant="outline" onClick={applyIps} disabled={targets.length === 0}>
            <ListOrdered />
            {t('clients.ipApply')}
          </Button>
        </div>
        {message && (
          <p role="status" className={cn('text-xs', message.error ? 'text-destructive' : 'text-muted-foreground')}>
            {message.text}
          </p>
        )}

        {/* Table */}
        <div className="max-h-[60vh] overflow-auto rounded-md border">
          {rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">{t('clients.empty')}</p>
          ) : (
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr>
                  <Th className="w-8">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      aria-label={t('clients.selectAll')}
                    />
                  </Th>
                  <Th>{t('clients.col.name')}</Th>
                  <Th>{t('inventory.group')}</Th>
                  <Th>{t('location.title')}</Th>
                  <Th>{t('clients.col.port')}</Th>
                  <Th>{t('clients.col.ip')}</Th>
                  <Th>VLAN</Th>
                  <Th>{t('clients.col.vendor')}</Th>
                  <Th>{t('clients.col.model')}</Th>
                  <Th>{t('clients.col.serial')}</Th>
                  <Th>MAC</Th>
                  <Th>{t('clients.col.username')}</Th>
                  <Th>{t('clients.col.password')}</Th>
                  <Th>{t('clients.col.description')}</Th>
                  <Th />
                </tr>
              </thead>
              <tbody onKeyDown={moveOnEnter}>
                {rows.map((item, row) => {
                  const set = (patch: Partial<InventoryItem>) => updateItems([{ id: item.id, patch }])
                  const text = (col: TextColumn, className = '') => (
                    <Input
                      value={item[col]}
                      data-row={row}
                      data-col={col}
                      aria-label={`${item.name} · ${t(`clients.col.${col}`)}`}
                      autoComplete="off"
                      spellCheck={false}
                      className={cn(cellInput, className)}
                      onChange={(e) => set({ [col]: e.target.value })}
                    />
                  )
                  const vlan = vlanOf(item.vlan)
                  return (
                    <tr
                      key={item.id}
                      className={cn('border-b last:border-b-0 hover:bg-muted/40', selected.has(item.id) && 'bg-accent/50')}
                    >
                      <td className="px-1.5">
                        <input
                          type="checkbox"
                          checked={selected.has(item.id)}
                          onChange={() => toggle(item.id)}
                          aria-label={item.name}
                        />
                      </td>
                      <td className="min-w-28">{text('name', 'font-mono font-medium')}</td>
                      <td className="px-1.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <span className="size-2.5 rounded-sm" style={{ background: GROUP_COLORS[item.group] }} />
                          {t(`group.${item.group}`)}
                        </span>
                      </td>
                      <td className="px-1.5 whitespace-nowrap text-muted-foreground">
                        {locationName.get(item.locationId)}
                      </td>
                      <td
                        className={cn(
                          'px-1.5 font-mono whitespace-nowrap',
                          portOf.get(item.id) ? '' : 'text-destructive',
                        )}
                      >
                        {portOf.get(item.id)?.label ?? t('inventory.unassigned')}
                      </td>
                      <td className="min-w-32">
                        {text(
                          'ip',
                          cn(
                            'font-mono',
                            item.ip.trim() && duplicateIps.has(item.ip.trim()) && 'border-destructive text-destructive',
                            item.ip.trim() && parseIpv4(item.ip) === null && 'text-destructive',
                            item.ip.trim() && inSubnet(item.ip, vlanOf(item.vlan)?.subnet ?? '') === false && 'border-destructive text-destructive',
                          ),
                        )}
                      </td>
                      <td className="min-w-28 px-0.5">
                        <select
                          value={item.vlan ?? ''}
                          data-row={row}
                          data-col="vlan"
                          aria-label={`${item.name} · VLAN`}
                          onChange={(e) => set({ vlan: e.target.value ? Number(e.target.value) : null })}
                          className="h-7 w-full rounded-sm border border-transparent bg-transparent px-1 text-xs hover:border-border"
                          style={vlan ? { boxShadow: `inset 3px 0 0 ${vlan.color}` } : undefined}
                        >
                          <option value="">—</option>
                          {vlans.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.id} · {v.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="min-w-24">{text('vendor')}</td>
                      <td className="min-w-28">{text('model')}</td>
                      <td className="min-w-24">{text('serial', 'font-mono')}</td>
                      <td className="min-w-32">{text('mac', 'font-mono')}</td>
                      <td className="min-w-24">{text('username', 'font-mono')}</td>
                      <td className="min-w-28">
                        <SecretInput
                          value={item.password}
                          onChange={(password) => set({ password })}
                          revealed={reveal}
                          aria-label={`${item.name} · ${t('clients.col.password')}`}
                          className={cellInput}
                        />
                      </td>
                      <td className="min-w-44">{text('description')}</td>
                      <td className="px-1">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label={t('device.details')}
                          title={t('device.details')}
                          onClick={() =>
                            useUi.getState().open({
                              type: 'item',
                              itemId: item.id,
                              back: { type: 'clients', locationId: location || undefined },
                            })
                          }
                        >
                          <FileText />
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground">{t('clients.hint')}</p>
      </div>
    </Modal>
  )
}
