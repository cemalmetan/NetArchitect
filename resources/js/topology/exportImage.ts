import { toPng, toSvg } from 'html-to-image'
import { nodeRect, useTopology } from '@/stores/topology'
import { LINK_STYLES, LINK_TYPES } from '@/topology/types'
import type { LinkType, Rule, Vlan } from '@/topology/types'

/** Largest canvas edge browsers can safely draw (px). */
const MAX_CANVAS = 16000
/** Space left around the diagram (canvas units). */
const PAD = 40

export interface ExportOptions {
  /** Draw in the light theme (white background); with the dark theme it switches to light temporarily. */
  light: boolean
  /** Leave the background transparent (only meaningful for PNG / SVG). */
  transparent: boolean
  /** Resolution multiplier: 1 screen, 2 print, 3 large print. */
  scale: number
  /** Project name and date on top, VLAN / link legend and rules on the right. */
  legend: boolean
}

export interface LegendText {
  /** Logo and company name in the title strip. */
  company?: { logo: string; name: string }
  title: string
  date: string
  vlans: string
  links: string
  rules: string
  linkNames: Record<LinkType, string>
}

/** Rectangle covering all frames and boxes (canvas coordinates). */
function diagramBounds() {
  const state = useTopology.getState()
  const rects = [
    ...state.locations.map((l) => ({
      x: l.position.x,
      y: l.position.y,
      width: l.width ?? l.measured?.width ?? 0,
      height: l.height ?? l.measured?.height ?? 0,
    })),
    ...state.nodes.map((n) => nodeRect(state, n.id)).filter((r): r is NonNullable<typeof r> => r !== null),
  ].filter((r) => r.width > 0 && r.height > 0)
  if (rects.length === 0) return null
  const minX = Math.min(...rects.map((r) => r.x))
  const minY = Math.min(...rects.map((r) => r.y))
  const maxX = Math.max(...rects.map((r) => r.x + r.width))
  const maxY = Math.max(...rects.map((r) => r.y + r.height))
  // Links may route a bit outside the boxes; leave a margin at the edges.
  return { x: minX - PAD * 2, y: minY - PAD * 2, width: maxX - minX + PAD * 4, height: maxY - minY + PAD * 4 }
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)))

/**
 * Before drawing: clears selections (so the selection ring and link handles do not appear in the output)
 * and switches to the light theme if requested. The returned function restores the previous state.
 */
async function prepare(light: boolean): Promise<() => void> {
  const store = useTopology
  const before = store.getState()
  store.setState({
    selectedPorts: null,
    selectedItemId: null,
    nodes: before.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)),
    locations: before.locations.map((l) => (l.selected ? { ...l, selected: false } : l)),
    edges: before.edges.map((e) => (e.selected ? { ...e, selected: false } : e)),
  })
  const root = document.documentElement
  const wasDark = root.classList.contains('dark')
  if (light && wasDark) root.classList.remove('dark')
  await nextFrame()
  await nextFrame()
  return () => {
    if (light && wasDark) root.classList.add('dark')
  }
}

function captureTarget() {
  const viewport = document.querySelector<HTMLElement>('.react-flow__viewport')
  const bounds = diagramBounds()
  if (!viewport || !bounds) throw new Error('empty')
  return { viewport, bounds }
}

function captureOptions(bounds: { x: number; y: number; width: number; height: number }, background: string | undefined, pixelRatio: number) {
  return {
    width: bounds.width,
    height: bounds.height,
    pixelRatio,
    backgroundColor: background,
    // The whole diagram is drawn 1:1 instead of the view's current pan / zoom.
    style: {
      width: `${bounds.width}px`,
      height: `${bounds.height}px`,
      transform: `translate(${-bounds.x}px, ${-bounds.y}px) scale(1)`,
    },
    // On-screen editing helpers stay out of the output.
    filter: (node: HTMLElement) =>
      !(
        node.classList?.contains('react-flow__resize-control') ||
        // So the flow animation does not appear as a frozen dot in the output.
        node.classList?.contains('link-flow') ||
        node.getAttribute?.('aria-label') === '+'
      ),
  }
}

/** Produces the diagram as SVG (no legend; vector, does not degrade when scaled up). */
export async function renderSvg(options: ExportOptions): Promise<string> {
  const restore = await prepare(options.light)
  try {
    const { viewport, bounds } = captureTarget()
    const background = options.transparent ? undefined : getComputedStyle(document.body).backgroundColor
    return await toSvg(viewport, captureOptions(bounds, background, 1))
  } finally {
    restore()
  }
}

/** Produces the diagram (with title and legend if requested) as a PNG data URL. */
export async function renderPng(options: ExportOptions, text: LegendText): Promise<string> {
  const restore = await prepare(options.light)
  try {
    const { viewport, bounds } = captureTarget()
    const background = options.transparent && !options.legend ? undefined : options.light ? '#ffffff' : '#0a0a0a'
    // Do not exceed the canvas limit: for very large diagrams the resolution is lowered automatically.
    const ratio = Math.max(0.5, Math.min(options.scale, MAX_CANVAS / Math.max(bounds.width, bounds.height)))
    const diagram = await toPng(viewport, captureOptions(bounds, background, ratio))
    if (!options.legend) return diagram
    const state = useTopology.getState()
    return await compose(diagram, ratio, options.light, text, state.vlans, state.rules)
  } finally {
    restore()
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = src
  })
}

/** Splits the text into lines that fit the given width. */
function wrap(context: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (context.measureText(next).width > width && line) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

/**
 * Combines the diagram image with a title strip and a right-side legend: project name and date; VLANs
 * (color, number, name, IP network); link types; rules.
 */
async function compose(
  diagramUrl: string,
  ratio: number,
  light: boolean,
  text: LegendText,
  vlans: Vlan[],
  rules: Rule[],
): Promise<string> {
  const diagram = await loadImage(diagramUrl)
  // If the logo fails to load, the title is drawn without a logo.
  const logo = text.company?.logo ? await loadImage(text.company.logo).catch(() => null) : null
  const u = ratio // scale unit: the legend is drawn at the same resolution as the diagram
  const colors = light
    ? { bg: '#ffffff', fg: '#111111', muted: '#6b7280', line: '#e5e7eb', strong: '#111111' }
    : { bg: '#0a0a0a', fg: '#f5f5f5', muted: '#a3a3a3', line: '#262626', strong: '#f5f5f5' }
  const font = (size: number, weight = 400, mono = false) =>
    `${weight} ${size * u}px ${mono ? 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' : "'Geist Variable', system-ui, sans-serif"}`

  const header = (logo ? 72 : 56) * u
  const side = 300 * u
  const gap = 16 * u

  // Measure the legend height first; if it is taller than the diagram, the image grows to fit the legend.
  const measure = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D
  measure.font = font(12)
  let legendHeight = 24 * u
  legendHeight += vlans.length ? 24 * u + vlans.length * 34 * u + gap : 0
  legendHeight += 24 * u + LINK_TYPES.length * 22 * u + gap
  if (rules.length) {
    legendHeight += 24 * u
    for (const rule of rules) legendHeight += wrap(measure, rule.text, side - 40 * u).length * 17 * u + 6 * u
  }

  const canvas = document.createElement('canvas')
  canvas.width = diagram.width + side
  canvas.height = header + Math.max(diagram.height, legendHeight)
  const c = canvas.getContext('2d') as CanvasRenderingContext2D
  c.fillStyle = colors.bg
  c.fillRect(0, 0, canvas.width, canvas.height)

  // Title
  c.fillStyle = colors.strong
  c.font = font(20, 700)
  c.textBaseline = 'middle'
  let titleX = 24 * u
  if (logo) {
    const h = 44 * u
    const w = Math.min((logo.width / logo.height) * h, 220 * u)
    c.drawImage(logo, titleX, (header - h) / 2, w, h)
    titleX += w + 20 * u
    c.fillStyle = colors.line
    c.fillRect(titleX - 10 * u, header * 0.25, u, header * 0.5)
    c.fillStyle = colors.strong
  }
  c.fillText(text.title, titleX, header / 2 - (text.company?.name ? 9 * u : 0))
  if (text.company?.name) {
    c.fillStyle = colors.muted
    c.font = font(12)
    c.fillText(text.company.name, titleX, header / 2 + 14 * u)
  }
  c.fillStyle = colors.muted
  c.font = font(12)
  const dateWidth = c.measureText(text.date).width
  c.fillText(text.date, canvas.width - dateWidth - 24 * u, header / 2)
  c.fillStyle = colors.line
  c.fillRect(0, header - u, canvas.width, u)

  // Diagram
  c.drawImage(diagram, 0, header)

  // Legend
  const x0 = diagram.width + 20 * u
  c.fillStyle = colors.line
  c.fillRect(diagram.width, header, u, canvas.height - header)
  let y = header + 24 * u
  const heading = (label: string) => {
    c.fillStyle = colors.strong
    c.font = font(13, 700)
    c.textBaseline = 'alphabetic'
    c.fillText(label, x0, y)
    y += 20 * u
  }

  if (vlans.length) {
    heading(text.vlans)
    for (const vlan of vlans) {
      c.fillStyle = vlan.color
      c.fillRect(x0, y - 11 * u, 14 * u, 14 * u)
      c.fillStyle = colors.fg
      c.font = font(12, 700, true)
      c.fillText(String(vlan.id), x0 + 22 * u, y)
      const idWidth = c.measureText(String(vlan.id)).width
      c.font = font(12)
      c.fillText(vlan.name, x0 + 30 * u + idWidth, y)
      if (vlan.subnet) {
        c.fillStyle = colors.muted
        c.font = font(11, 400, true)
        c.fillText(vlan.subnet, x0 + 22 * u, y + 15 * u)
      }
      y += 34 * u
    }
    y += gap
  }

  heading(text.links)
  for (const type of LINK_TYPES) {
    const style = LINK_STYLES[type]
    c.save()
    c.strokeStyle = style.stroke.startsWith('var(') ? colors.fg : style.stroke
    if (type === 'reserve') c.strokeStyle = colors.muted
    c.lineWidth = style.width * u
    c.setLineDash(style.dash ? style.dash.split(' ').map((n) => Number(n) * u) : [])
    c.beginPath()
    c.moveTo(x0, y - 4 * u)
    c.lineTo(x0 + 34 * u, y - 4 * u)
    c.stroke()
    c.restore()
    c.fillStyle = colors.fg
    c.font = font(12)
    c.fillText(text.linkNames[type], x0 + 44 * u, y)
    y += 22 * u
  }
  y += gap

  if (rules.length) {
    heading(text.rules)
    c.font = font(12)
    rules.forEach((rule, index) => {
      const lines = wrap(c, rule.text, side - 40 * u)
      lines.forEach((line, i) => {
        c.fillStyle = i === 0 ? colors.fg : colors.fg
        c.fillText(i === 0 ? `${index + 1}. ${line}` : `   ${line}`, x0, y)
        y += 17 * u
      })
      y += 6 * u
    })
  }

  return canvas.toDataURL('image/png')
}
