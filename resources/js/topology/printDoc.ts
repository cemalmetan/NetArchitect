import type { TFunction } from 'i18next'
import type { TopologyState } from '@/stores/topology'
import { DEFAULT_VLAN, DEVICE_KINDS, GROUP_COLORS, LINK_STYLES, LINK_TYPES } from '@/topology/types'
import type { DeviceNode, InventoryItem, Port, Vlan } from '@/topology/types'

/**
 * Multi-sheet print document: a title strip and letterhead on every page; the diagram, VLAN structure and port
 * plans, client devices table, implementation steps. A table that does not fit the page goes to the next
 * column, and when that is full to a new sheet. Passwords and usernames never appear in the output.
 */

export type Paper = 'A3' | 'A4'
export type PrintPage = 'diagram' | 'vlans' | 'clients' | 'tasks'
export const PRINT_PAGES: PrintPage[] = ['diagram', 'vlans', 'clients', 'tasks']

export interface PrintSettings {
  paper: Paper
  pages: Record<PrintPage, boolean>
  preparer: string
  revision: string
  /** Description under the diagram page title; generated from the counts if empty. */
  description: string
}

/** Company info for the letterhead (logo URL, name, contact lines). */
export interface Company {
  logo: string
  name: string
  lines: string[]
}

type Data = Pick<TopologyState, 'projectName' | 'vlans' | 'nodes' | 'edges' | 'locations' | 'items' | 'rules' | 'tasks'>

interface Cell {
  html: string
  className?: string
}
interface Block {
  title: string
  sub?: string
  head: string[]
  /** Column widths (percent or empty). */
  widths?: string[]
  rows: Cell[][]
  empty?: string
}

const esc = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string)
const cell = (text: unknown, className?: string): Cell => ({ html: esc(text), className })
const raw = (html: string, className?: string): Cell => ({ html, className })
const natural = (a: string, b: string) => a.localeCompare(b, 'tr', { numeric: true })

/** Writes the VLAN list as consecutive ranges: [1,1022,1023,1024] → "1,1022-1024". */
export function vlanRanges(vlans: number[]): string {
  const sorted = [...new Set(vlans)].sort((a, b) => a - b)
  const parts: string[] = []
  for (let i = 0; i < sorted.length; i++) {
    let j = i
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++
    parts.push(j - i >= 2 ? `${sorted[i]}-${sorted[j]}` : sorted.slice(i, j + 1).join(','))
    i = j
  }
  return parts.join(',')
}

function chip(vlan: Vlan | undefined, id: number) {
  const color = vlan?.color ?? '#9ca3af'
  return `<span class="chip" style="background:${esc(color)}"></span><b class="mono">${id}</b>`
}

/** The other end of a port: another device's port or the client device assigned to this port. */
function connections(data: Data, node: DeviceNode, port: Port): string[] {
  const out: string[] = []
  const nodeName = (id: string) => data.nodes.find((n) => n.id === id)?.data.name ?? '?'
  const portName = (id: string, portId: string | null | undefined) =>
    data.nodes.find((n) => n.id === id)?.data.ports.find((p) => p.id === portId)?.name ?? ''
  for (const edge of data.edges) {
    let other: { node: string; port: string | null | undefined } | null = null
    if (edge.source === node.id && edge.sourceHandle === port.id) other = { node: edge.target, port: edge.targetHandle }
    else if (edge.target === node.id && edge.targetHandle === port.id) other = { node: edge.source, port: edge.sourceHandle }
    if (!other) continue
    const name = portName(other.node, other.port)
    const label = edge.data?.label ? ` · ${edge.data.label}` : ''
    out.push(`→ ${nodeName(other.node)}${name ? ` ${name}` : ''}${label}`)
  }
  for (const item of data.items) {
    if (item.nodeId === node.id && item.portId === port.id) out.push(`→ ${item.name}${item.ip ? ` · ${item.ip}` : ''}`)
  }
  return out
}

function locationName(data: Data, id: string | null | undefined) {
  return data.locations.find((l) => l.id === id)?.data.name ?? ''
}

function vlanBlocks(t: TFunction, data: Data): Block[] {
  const vlanById = new Map(data.vlans.map((v) => [v.id, v]))
  const ports = data.nodes.flatMap((n) => n.data.ports)
  const vlanRows = [...data.vlans]
    .sort((a, b) => a.id - b.id)
    .map((v) => [
      raw(chip(v, v.id)),
      cell(v.name),
      cell(v.subnet, 'mono'),
      cell(ports.filter((p) => p.mode === 'access' && p.vlans[0] === v.id).length || '', 'num'),
      cell(ports.filter((p) => p.mode === 'trunk' && p.vlans.includes(v.id)).length || '', 'num'),
      cell(data.items.filter((i) => (i.vlan ?? DEFAULT_VLAN) === v.id).length || '', 'num'),
    ])

  const kindOrder = (n: DeviceNode) => (DEVICE_KINDS as readonly string[]).indexOf(n.data.kind)
  const devices = [...data.nodes].sort(
    (a, b) => kindOrder(a) - kindOrder(b) || natural(locationName(data, a.parentId), locationName(data, b.parentId)) || natural(a.data.name, b.data.name),
  )
  const ipRows = devices.map((n) => [
    cell(n.data.name, 'strong'),
    cell(t(`kind.${n.data.kind}`)),
    cell([n.data.vendor === 'Generic' ? '' : n.data.vendor, n.data.model].filter(Boolean).join(' ')),
    cell(n.data.ip, 'mono'),
    n.data.vlan === null ? cell('') : raw(chip(vlanById.get(n.data.vlan), n.data.vlan)),
    cell(locationName(data, n.parentId)),
  ])

  const blocks: Block[] = [
    {
      title: t('print.vlanTable'),
      head: ['VLAN', t('print.col.name'), t('print.col.subnet'), 'Access', 'Trunk', t('print.col.clients')],
      widths: ['14%', '', '26%', '11%', '10%', '10%'],
      rows: vlanRows,
      empty: t('print.noVlans'),
    },
    {
      title: t('print.ipTable'),
      head: [t('print.col.device'), t('print.col.kind'), t('print.col.model'), 'IP', 'VLAN', t('print.col.location')],
      widths: ['17%', '12%', '', '19%', '12%', '15%'],
      rows: ipRows,
    },
  ]

  // Port plan of each network device; consecutive unused ports are collected in a single "FREE" row.
  for (const node of devices) {
    if (node.data.ports.length === 0) continue
    const rows: Cell[][] = []
    let idle: Port[] = []
    const flushIdle = () => {
      if (idle.length === 0) return
      const label = idle.length === 1 ? idle[0].name : `${idle[0].name}–${idle[idle.length - 1].name}`
      rows.push([cell(label, 'mono muted'), raw(`<span class="tag idle">${esc(t('print.idle'))}</span>`), cell(''), cell(t('print.spare'), 'muted'), cell('')])
      idle = []
    }
    for (const port of node.data.ports) {
      const links = connections(data, node, port)
      if (port.mode === 'unset' && links.length === 0 && !port.note) {
        idle.push(port)
        continue
      }
      flushIdle()
      const speed = [port.speed, port.poe ? 'PoE' : ''].filter(Boolean).join(' ')
      const tag =
        port.mode === 'access'
          ? `<span class="tag" style="background:${esc(vlanById.get(port.vlans[0])?.color ?? '#6b7280')}">ACCESS</span>`
          : port.mode === 'trunk'
            ? '<span class="tag trunk">TRUNK</span>'
            : port.kind === 'wan'
              ? '<span class="tag wan">WAN</span>'
              : '<span class="tag idle">—</span>'
      rows.push([
        raw(`<b class="mono">${esc(port.name)}</b>${speed ? ` <span class="muted small">${esc(speed)}</span>` : ''}`),
        raw(tag),
        cell(port.mode === 'unset' ? '' : vlanRanges(port.vlans), 'mono'),
        raw(links.map(esc).join('<br>')),
        cell(port.note, 'small'),
      ])
    }
    flushIdle()
    blocks.push({
      title: `${node.data.name}`,
      sub: [
        t(`kind.${node.data.kind}`),
        [node.data.vendor === 'Generic' ? '' : node.data.vendor, node.data.model].filter(Boolean).join(' '),
        node.data.ip,
        locationName(data, node.parentId),
      ]
        .filter(Boolean)
        .join(' · '),
      head: [t('print.col.port'), t('print.col.mode'), 'VLAN', t('print.col.link'), t('print.col.note')],
      widths: ['16%', '12%', '19%', '', '15%'],
      rows,
    })
  }
  return blocks
}

function clientBlocks(t: TFunction, data: Data): Block[] {
  const vlanById = new Map(data.vlans.map((v) => [v.id, v]))
  const groupOrder = Object.keys(GROUP_COLORS)
  const byLocation = new Map<string, InventoryItem[]>()
  for (const item of data.items) byLocation.set(item.locationId, [...(byLocation.get(item.locationId) ?? []), item])
  const locations = [...byLocation.keys()].sort((a, b) => natural(locationName(data, a), locationName(data, b)))
  return locations.map((locationId) => {
    const items = (byLocation.get(locationId) ?? []).sort(
      (a, b) => groupOrder.indexOf(a.group) - groupOrder.indexOf(b.group) || natural(a.name, b.name),
    )
    return {
      title: locationName(data, locationId) || t('print.noLocation'),
      sub: t('print.clientCount', { count: items.length }),
      head: [
        t('print.col.name'),
        t('print.col.group'),
        t('print.col.model'),
        'IP',
        'VLAN',
        t('print.col.switchPort'),
        'MAC',
        t('print.col.serial'),
        t('print.col.place'),
      ],
      widths: ['10%', '9%', '15%', '10%', '7%', '12%', '12%', '10%', ''],
      rows: items.map((item) => {
        const node = data.nodes.find((n) => n.id === item.nodeId)
        const port = node?.data.ports.find((p) => p.id === item.portId)
        const vlan = item.vlan ?? DEFAULT_VLAN
        return [
          cell(item.name, 'strong mono'),
          raw(`<span class="dot" style="background:${GROUP_COLORS[item.group]}"></span>${esc(t(`group.${item.group}`))}`),
          cell([item.vendor, item.model].filter(Boolean).join(' ')),
          cell(item.ip, 'mono'),
          raw(chip(vlanById.get(vlan), vlan)),
          node ? cell(`${node.data.name} · ${port?.name ?? '?'}`, 'mono') : raw(`<span class="warn">${esc(t('print.unassigned'))}</span>`),
          cell(item.mac, 'mono small'),
          cell(item.serial, 'mono small'),
          cell(item.description, 'small'),
        ]
      }),
    }
  })
}

function taskBlocks(t: TFunction, data: Data): Block[] {
  return [
    {
      title: t('print.tasks'),
      head: ['#', t('print.col.step'), ''],
      widths: ['8%', '', '8%'],
      rows: data.tasks.map((task, i) => [cell(i + 1, 'num'), cell(task.text), cell(task.done ? '☑' : '☐', 'num')]),
      empty: t('print.noTasks'),
    },
  ]
}

const CSS = (paper: Paper) => {
  const [w, h] = paper === 'A3' ? [420, 297] : [297, 210]
  const base = paper === 'A3' ? 8.6 : 6.6
  return `
@page { size: ${paper} landscape; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; background: #fff; color: #111; }
body { font: ${base}pt/1.3 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; }
.mono { font-family: Consolas, 'SFMono-Regular', Menlo, monospace; }
.sheet { width: ${w}mm; height: ${h}mm; padding: 7mm 8mm; display: flex; flex-direction: column; overflow: hidden; page-break-after: always; break-after: page; position: relative; }
.sheet:last-child { page-break-after: auto; break-after: auto; }
.head { display: flex; align-items: flex-end; gap: 6mm; border-bottom: 0.6mm solid #111; padding-bottom: 2.5mm; }
.head .titles { flex: 1; min-width: 0; }
.head .logo { height: ${paper === 'A3' ? 15 : 11}mm; max-width: 60mm; object-fit: contain; align-self: center; }
.kicker { font-size: 0.85em; letter-spacing: 0.35em; text-transform: uppercase; color: #6b7280; font-weight: 600; }
.head h1 { margin: 1mm 0 0; font-size: 2em; line-height: 1.1; }
.badge { display: inline-block; margin-left: 2mm; padding: 0.4mm 2mm; border: 0.3mm solid #111; border-radius: 1mm; font-size: 0.45em; vertical-align: middle; letter-spacing: 0.08em; }
.desc { margin: 1.2mm 0 0; color: #374151; max-width: 75%; }
.pafta { text-align: right; border-left: 0.3mm solid #d1d5db; padding-left: 5mm; }
.pafta small { display: block; letter-spacing: 0.3em; color: #6b7280; font-size: 0.8em; }
.pafta b { font-size: 2.2em; }
.body { flex: 1; min-height: 0; display: flex; gap: 6mm; padding: 4mm 0; }
.col { flex: 1; min-width: 0; height: 100%; overflow: hidden; }
.foot { display: grid; grid-template-columns: 2.4fr 1.8fr 1.6fr 1fr 0.9fr 1.3fr; border: 0.3mm solid #111; }
.foot .company b { display: block; }
.foot .company span { display: block; font-size: 0.85em; color: #4b5563; line-height: 1.25; }
.foot div { padding: 1.2mm 2.5mm; border-left: 0.3mm solid #d1d5db; }
.foot div:first-child { border-left: 0; }
.foot small { display: block; font-size: 0.75em; letter-spacing: 0.2em; color: #6b7280; text-transform: uppercase; }
.foot b { font-weight: 600; }
.diagram { flex: 1; min-width: 0; border: 0.3mm solid #e5e7eb; display: flex; align-items: center; justify-content: center; }
.diagram img { max-width: 100%; max-height: 100%; object-fit: contain; }
.side { width: ${paper === 'A3' ? 92 : 72}mm; display: flex; flex-direction: column; gap: 4mm; overflow: hidden; }
.box { border: 0.3mm solid #d1d5db; padding: 2.5mm 3mm; }
.box h3, .block h3 { margin: 0 0 1.5mm; font-size: 1.05em; text-transform: uppercase; letter-spacing: 0.08em; }
.legend-row { display: flex; align-items: baseline; gap: 2mm; margin: 0.8mm 0; }
.legend-row .net { margin-left: auto; color: #4b5563; }
.chip { display: inline-block; width: 3mm; height: 3mm; border-radius: 0.6mm; margin-right: 1.5mm; vertical-align: -0.4mm; }
.dot { display: inline-block; width: 2mm; height: 2mm; border-radius: 50%; margin-right: 1.2mm; }
.rules { border: 0.4mm solid #b91c1c; }
.rules h3 { color: #b91c1c; }
.rules ol { margin: 0; padding-left: 4.5mm; }
.rules li { margin: 0 0 1.2mm; }
.block { margin: 0 0 4mm; break-inside: avoid; }
.block .sub { color: #6b7280; font-weight: 400; text-transform: none; letter-spacing: 0; margin-left: 1.5mm; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
th { text-align: left; font-size: 0.8em; letter-spacing: 0.08em; text-transform: uppercase; color: #374151; background: #f3f4f6; border-bottom: 0.3mm solid #111; padding: 0.9mm 1.2mm; }
td { padding: 0.8mm 1.2mm; border-bottom: 0.2mm solid #e5e7eb; vertical-align: top; overflow-wrap: anywhere; }
td.num { text-align: center; }
.strong { font-weight: 700; }
.muted { color: #6b7280; }
.small { font-size: 0.88em; }
.warn { color: #b91c1c; font-weight: 600; }
.tag { display: inline-block; color: #fff; font-weight: 700; font-size: 0.8em; padding: 0.2mm 1.2mm; border-radius: 0.6mm; letter-spacing: 0.04em; }
.tag.trunk { background: #111; }
.tag.wan { background: #c2410c; }
.tag.idle { background: transparent; color: #9ca3af; border: 0.2mm solid #d1d5db; }
.empty { color: #6b7280; font-style: italic; }
.continued { color: #6b7280; font-weight: 400; text-transform: none; letter-spacing: 0; }
`
}

interface SheetText {
  title: string
  description: string
}

/** Prepares the print document and opens the browser's print dialog. */
export async function printDocument(
  t: TFunction,
  data: Data,
  settings: PrintSettings,
  diagramUrl: string | null,
  date: string,
  company: Company,
): Promise<void> {
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(frame)
  const doc = frame.contentDocument as Document
  const title = `${data.projectName || 'NetArchitect'} · ${t('print.docTitle')}`
  doc.open()
  doc.write(`<!doctype html><html lang="${esc(t('print.lang'))}"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS(settings.paper)}</style></head><body></body></html>`)
  doc.close()

  const kicker = `${data.projectName || 'NetArchitect'} · ${t('print.docTitle')}`
  const foot = `
    <div class="company"><small>${esc(t('print.company'))}</small><b>${esc(company.name || '—')}</b>${company.lines
      .map((line) => `<span>${esc(line)}</span>`)
      .join('')}</div>
    <div><small>${esc(t('print.project'))}</small><b>${esc(data.projectName)}</b></div>
    <div><small>${esc(t('print.preparer'))}</small><b>${esc(settings.preparer)}</b></div>
    <div><small>${esc(t('print.date'))}</small><b>${esc(date)}</b></div>
    <div><small>${esc(t('print.revision'))}</small><b>${esc(settings.revision || '—')}</b></div>
    <div><small>${esc(t('print.privacy'))} · ${esc(settings.paper)}</small><b>${esc(t('print.privacyValue'))}</b></div>
`

  function sheet(text: SheetText, body: string): HTMLElement {
    const el = doc.createElement('section')
    el.className = 'sheet'
    el.innerHTML = `
      <header class="head">
        ${company.logo ? `<img class="logo" alt="" src="${esc(company.logo)}">` : ''}
        <div class="titles">
          <div class="kicker">${esc(kicker)}</div>
          <h1>${esc(text.title)}${settings.revision ? `<span class="badge">${esc(settings.revision)}</span>` : ''}</h1>
          ${text.description ? `<p class="desc">${esc(text.description)}</p>` : ''}
        </div>
        <div class="pafta"><small>${esc(t('print.sheet'))}</small><b class="pafta-no"></b></div>
      </header>
      <main class="body">${body}</main>
      <footer class="foot">${foot}</footer>`
    doc.body.appendChild(el)
    return el
  }

  /** Places blocks into columns row by row; a row that does not fit moves to the next column / sheet. */
  function flow(text: SheetText, blocks: Block[], columns: number) {
    let cols: HTMLElement[] = []
    let index = 0
    const newSheet = () => {
      const el = sheet(text, Array.from({ length: columns }, () => '<div class="col"></div>').join(''))
      cols = [...el.querySelectorAll<HTMLElement>('.col')]
      index = 0
    }
    const nextColumn = () => {
      index += 1
      if (index >= cols.length) newSheet()
    }
    const overflows = () => cols[index].scrollHeight > cols[index].clientHeight + 1
    const start = (block: Block, continued: boolean) => {
      const wrap = doc.createElement('div')
      wrap.className = 'block'
      const colgroup = block.widths ? `<colgroup>${block.widths.map((w) => `<col${w ? ` style="width:${w}"` : ''}>`).join('')}</colgroup>` : ''
      wrap.innerHTML = `<h3>${esc(block.title)}${block.sub ? `<span class="sub">${esc(block.sub)}</span>` : ''}${
        continued ? ` <span class="continued">(${esc(t('print.continued'))})</span>` : ''
      }</h3><table>${colgroup}<thead><tr>${block.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody></tbody></table>`
      cols[index].appendChild(wrap)
      return wrap
    }
    newSheet()
    for (const block of blocks) {
      let wrap = start(block, false)
      if (overflows() && cols[index].children.length > 1) {
        wrap.remove()
        nextColumn()
        wrap = start(block, false)
      }
      if (block.rows.length === 0) {
        const p = doc.createElement('p')
        p.className = 'empty'
        p.textContent = block.empty ?? ''
        wrap.appendChild(p)
        continue
      }
      for (const row of block.rows) {
        const tr = doc.createElement('tr')
        tr.innerHTML = row.map((c) => `<td${c.className ? ` class="${c.className}"` : ''}>${c.html}</td>`).join('')
        ;(wrap.querySelector('tbody') as HTMLElement).appendChild(tr)
        if (!overflows()) continue
        tr.remove()
        const empty = wrap.querySelectorAll('tbody tr').length === 0
        if (empty) wrap.remove()
        // If even a single row does not fit (a very long cell) the row is still written, clipped.
        const alone = empty && cols[index].children.length === 0
        if (!alone) nextColumn()
        wrap = start(block, !empty)
        ;(wrap.querySelector('tbody') as HTMLElement).appendChild(tr)
      }
    }
  }

  const counts = {
    locations: data.locations.length,
    devices: data.nodes.length,
    clients: data.items.length,
    links: data.edges.length,
  }

  if (settings.pages.diagram && diagramUrl) {
    const vlanRows = [...data.vlans]
      .sort((a, b) => a.id - b.id)
      .map(
        (v) =>
          `<div class="legend-row">${chip(v, v.id)}<span>${esc(v.name)}</span><span class="net mono">${esc(v.subnet)}</span></div>`,
      )
      .join('')
    const linkRows = LINK_TYPES.map((type) => {
      const style = LINK_STYLES[type]
      const stroke = style.stroke.startsWith('var(') ? '#111' : type === 'reserve' ? '#6b7280' : style.stroke
      return `<div class="legend-row"><svg width="34" height="8"><line x1="0" y1="4" x2="34" y2="4" stroke="${stroke}" stroke-width="${style.width}" ${
        style.dash ? `stroke-dasharray="${style.dash}"` : ''
      }/></svg><span>${esc(t(`link.${type}`))}</span></div>`
    }).join('')
    const locationRows = [...data.locations]
      .sort((a, b) => natural(a.data.name, b.data.name))
      .map((l) => {
        const devices = data.nodes.filter((n) => n.parentId === l.id).length
        const clients = data.items.filter((i) => i.locationId === l.id).length
        return `<div class="legend-row"><span>${esc(l.data.name)}</span><span class="net">${esc(
          t('print.locationCounts', { devices, clients }),
        )}</span></div>`
      })
      .join('')
    const rules = data.rules.filter((r) => r.text.trim())
    sheet(
      {
        title: t('print.page.diagram'),
        description: settings.description || t('print.diagramSummary', counts),
      },
      `<div class="diagram"><img alt="" src="${diagramUrl}"></div>
       <aside class="side">
         ${vlanRows ? `<div class="box"><h3>${esc(t('print.vlanLegend'))}</h3>${vlanRows}</div>` : ''}
         <div class="box"><h3>${esc(t('link.legend'))}</h3>${linkRows}</div>
         ${locationRows ? `<div class="box"><h3>${esc(t('print.locations'))}</h3>${locationRows}</div>` : ''}
         ${rules.length ? `<div class="box rules"><h3>${esc(t('workflow.rules'))}</h3><ol>${rules.map((r) => `<li>${esc(r.text)}</li>`).join('')}</ol></div>` : ''}
       </aside>`,
    )
  }

  // Fonts must be loaded before tables are placed into columns; otherwise measurements drift.
  await doc.fonts?.ready

  if (settings.pages.vlans) {
    flow(
      { title: t('print.page.vlans'), description: t('print.vlansSummary', { vlans: data.vlans.length, devices: counts.devices }) },
      vlanBlocks(t, data),
      settings.paper === 'A3' ? 3 : 2,
    )
  }
  if (settings.pages.clients && data.items.length) {
    flow(
      { title: t('print.page.clients'), description: t('print.clientsSummary', { count: data.items.length }) },
      clientBlocks(t, data),
      1,
    )
  }
  if (settings.pages.tasks && data.tasks.length) {
    const done = data.tasks.filter((x) => x.done).length
    flow(
      { title: t('print.page.tasks'), description: t('print.tasksSummary', { count: data.tasks.length, done }) },
      taskBlocks(t, data),
      settings.paper === 'A3' ? 2 : 1,
    )
  }

  const sheets = [...doc.querySelectorAll('.sheet')]
  if (sheets.length === 0) {
    frame.remove()
    throw new Error('empty')
  }
  sheets.forEach((el, i) => {
    ;(el.querySelector('.pafta-no') as HTMLElement).textContent = `${i + 1} / ${sheets.length}`
  })

  await Promise.all(
    [...doc.images].map((img) => (img.complete ? null : new Promise((resolve) => (img.onload = img.onerror = resolve)))),
  )
  frame.contentWindow?.focus()
  frame.contentWindow?.print()
  // The frame is removed when the print window closes (print() returns immediately in some browsers).
  setTimeout(() => frame.remove(), 60_000)
  frame.contentWindow?.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 500))
}
