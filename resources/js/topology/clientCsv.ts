import type { TFunction } from 'i18next'
import { parseIpv4 } from '@/topology/ip'
import { CLIENT_GROUPS, newId } from '@/topology/types'
import type { DeviceNode, InventoryItem, ItemGroup, LocationNode, Vlan } from '@/topology/types'

/** CSV columns; the order is the order in the file. */
export const CSV_COLUMNS = [
  'location',
  'group',
  'name',
  'switch',
  'port',
  'ip',
  'vlan',
  'vendor',
  'model',
  'serial',
  'mac',
  'username',
  'password',
  'description',
] as const
export type CsvColumn = (typeof CSV_COLUMNS)[number]

/** Recognized header names (Turkish and English); case and punctuation are ignored. */
const ALIASES: Record<CsvColumn, string[]> = {
  location: ['lokasyon', 'location', 'konum yeri'],
  group: ['grup', 'cihaz grubu', 'group', 'tür', 'tip', 'type'],
  name: ['ad', 'cihaz adı', 'name', 'isim'],
  switch: ['switch', 'anahtar'],
  port: ['port', 'switch port'],
  ip: ['ip', 'ip adresi', 'ip address'],
  vlan: ['vlan', 'vlan no'],
  vendor: ['marka', 'vendor', 'üretici'],
  model: ['model'],
  serial: ['seri no', 'seri', 'serial', 'serial no', 'seri numarası'],
  mac: ['mac', 'mac adresi', 'mac address'],
  username: ['kullanıcı', 'kullanıcı adı', 'username', 'user'],
  password: ['şifre', 'parola', 'password'],
  description: ['konum açıklaması', 'açıklama', 'konum', 'description', 'where it is', 'not'],
}

// Turkish lower-casing turns "I" into dotless "ı" ("IP" → "ıp"), English into "i"; treat both as
// the same letter so "IP", "Ip" and "ip" all match.
const normalize = (text: string) =>
  text
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .replace(/[._\-:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Row comparison key: location + device name. */
const keyOf = (locationId: string, name: string) => `${locationId}/${normalize(name)}`

/** Export: header row and table rows. Passwords are left empty unless requested. */
export function exportRows(
  t: TFunction,
  items: InventoryItem[],
  locations: LocationNode[],
  nodes: DeviceNode[],
  withPasswords: boolean,
): { header: string[]; rows: string[][] } {
  const header = CSV_COLUMNS.map((c) => t(`csv.col.${c}`))
  const rows = items.map((item) => {
    const node = nodes.find((n) => n.id === item.nodeId)
    const port = node?.data.ports.find((p) => p.id === item.portId)
    const values: Record<CsvColumn, string> = {
      location: locations.find((l) => l.id === item.locationId)?.data.name ?? '',
      group: t(`group.${item.group}`),
      name: item.name,
      switch: node?.data.name ?? '',
      port: port?.name ?? '',
      ip: item.ip,
      vlan: item.vlan === null ? '' : String(item.vlan),
      vendor: item.vendor,
      model: item.model,
      serial: item.serial,
      mac: item.mac,
      username: item.username,
      password: withPasswords ? item.password : '',
      description: item.description,
    }
    return CSV_COLUMNS.map((c) => values[c])
  })
  return { header, rows }
}

export interface ImportProblem {
  line: number
  message: string
}

export interface ImportPlan {
  /** Fields to write to existing records (only cells filled in the file). */
  updates: { id: string; name: string; patch: Partial<InventoryItem>; port: { nodeId: string; portId: string } | null }[]
  /** New records to add. */
  creates: InventoryItem[]
  problems: ImportProblem[]
  /** Headers in the file that were not recognized (ignored). */
  ignored: string[]
  /** Columns found in the file. */
  columns: CsvColumn[]
}

/**
 * Import plan. Changes nothing; the preview shows it and it is applied once the user confirms.
 * - If a row matches a record with the same name in the same location, that record is updated; empty cells
 *   do not change the existing value.
 * - Otherwise it becomes a new record. `fallbackLocation` is used if the location column is missing or empty.
 * - If switch + port are given and the port is free, the device is connected to that port.
 */
export function planImport(
  t: TFunction,
  table: string[][],
  state: {
    items: InventoryItem[]
    locations: LocationNode[]
    nodes: DeviceNode[]
    vlans: Vlan[]
    usedPorts: Set<string>
  },
  fallbackLocation: string | null,
): ImportPlan {
  const [headerRow = [], ...body] = table
  const columnAt = new Map<number, CsvColumn>()
  const ignored: string[] = []
  headerRow.forEach((raw, index) => {
    const name = normalize(raw)
    const column = CSV_COLUMNS.find(
      (c) => ALIASES[c].some((alias) => normalize(alias) === name) || normalize(t(`csv.col.${c}`)) === name,
    )
    if (column && ![...columnAt.values()].includes(column)) columnAt.set(index, column)
    else if (raw.trim()) ignored.push(raw.trim())
  })
  const columns = [...columnAt.values()]

  const problems: ImportProblem[] = []
  const plan: ImportPlan = { updates: [], creates: [], problems, ignored, columns }
  if (!columns.includes('name')) {
    problems.push({ line: 1, message: t('csv.noNameColumn') })
    return plan
  }

  // Group: key (camera) or its name in either language (Kamera / Camera).
  const groupByName = new Map<string, ItemGroup>()
  for (const g of CLIENT_GROUPS) {
    groupByName.set(g, g)
    for (const lng of ['tr', 'en']) groupByName.set(normalize(t(`group.${g}`, { lng })), g)
  }
  const locationByName = new Map(state.locations.map((l) => [normalize(l.data.name), l.id]))
  const switches = new Map(state.nodes.map((n) => [normalize(n.data.name), n]))
  const existing = new Map(state.items.map((i) => [keyOf(i.locationId, i.name), i]))
  const seen = new Set<string>()
  const used = new Set(state.usedPorts)

  body.forEach((cells, index) => {
    const line = index + 2
    const value = (c: CsvColumn) => {
      for (const [i, col] of columnAt) if (col === c) return (cells[i] ?? '').trim()
      return ''
    }
    const name = value('name')
    if (!name) {
      problems.push({ line, message: t('csv.noName') })
      return
    }

    const locationText = value('location')
    const locationId = locationText ? locationByName.get(normalize(locationText)) : fallbackLocation
    if (!locationId) {
      problems.push({
        line,
        message: locationText ? t('csv.unknownLocation', { name: locationText }) : t('csv.noLocation'),
      })
      return
    }
    const key = keyOf(locationId, name)
    if (seen.has(key)) {
      problems.push({ line, message: t('csv.duplicateRow', { name }) })
      return
    }
    seen.add(key)

    const patch: Partial<InventoryItem> = {}
    for (const field of ['ip', 'vendor', 'model', 'serial', 'mac', 'username', 'password', 'description'] as const) {
      const v = value(field)
      if (v) patch[field] = v
    }
    if (patch.ip && parseIpv4(patch.ip) === null) {
      problems.push({ line, message: t('csv.badIp', { name, ip: patch.ip }) })
    }
    const vlanText = value('vlan')
    if (vlanText) {
      const id = Number(vlanText.replace(/^vlan\s*/i, ''))
      if (state.vlans.some((v) => v.id === id)) patch.vlan = id
      else problems.push({ line, message: t('csv.unknownVlan', { name, vlan: vlanText }) })
    }
    const groupText = value('group')
    const group = groupText ? groupByName.get(normalize(groupText)) : undefined
    if (groupText && !group) problems.push({ line, message: t('csv.unknownGroup', { name, group: groupText }) })

    // Switch + port.
    let port: { nodeId: string; portId: string } | null = null
    const switchText = value('switch')
    const portText = value('port')
    if (switchText || portText) {
      const node = switches.get(normalize(switchText))
      const target = node?.data.ports.find((p) => normalize(p.name) === normalize(portText))
      const current = existing.get(key)
      const alreadyThere = current && node && target && current.nodeId === node.id && current.portId === target.id
      if (!node || !target) {
        problems.push({ line, message: t('csv.unknownPort', { name, port: `${switchText} · ${portText}` }) })
      } else if (!alreadyThere && used.has(`${node.id}/${target.id}`)) {
        problems.push({ line, message: t('csv.portTaken', { name, port: `${node.data.name} · ${target.name}` }) })
      } else if (!alreadyThere) {
        port = { nodeId: node.id, portId: target.id }
        used.add(`${node.id}/${target.id}`)
      }
    }

    const current = existing.get(key)
    if (current) {
      if (group) patch.group = group
      if (Object.keys(patch).length || port) plan.updates.push({ id: current.id, name: current.name, patch, port })
      return
    }
    plan.creates.push({
      id: `i${newId()}`,
      locationId,
      group: group ?? 'other',
      name,
      ip: patch.ip ?? '',
      vlan: patch.vlan ?? null,
      vendor: patch.vendor ?? '',
      model: patch.model ?? '',
      serial: patch.serial ?? '',
      mac: patch.mac ?? '',
      username: patch.username ?? '',
      password: patch.password ?? '',
      description: patch.description ?? '',
      images: [],
      nodeId: port?.nodeId ?? null,
      portId: port?.portId ?? null,
    })
  })
  return plan
}
