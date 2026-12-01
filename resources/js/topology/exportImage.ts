import { toPng, toSvg } from 'html-to-image'
import { nodeRect, useTopology } from '@/stores/topology'
import { LINK_STYLES, LINK_TYPES } from '@/topology/types'
import type { LinkType, Rule, Vlan } from '@/topology/types'

/** Tarayıcıların güvenle çizebildiği en büyük tuval kenarı (px). */
const MAX_CANVAS = 16000
/** Diyagramın çevresinde bırakılan boşluk (tuval birimi). */
const PAD = 40

export interface ExportOptions {
  /** Açık temada (beyaz zemin) çiz; koyu temadaysa geçici olarak açığa geçilir. */
  light: boolean
  /** Arka planı saydam bırak (yalnızca PNG / SVG için anlamlı). */
  transparent: boolean
  /** Çözünürlük çarpanı: 1 ekran, 2 baskı, 3 büyük baskı. */
  scale: number
  /** Üstte proje adı ve tarih, sağda VLAN / hat lejantı ve kurallar. */
  legend: boolean
}

export interface LegendText {
  title: string
  date: string
  vlans: string
  links: string
  rules: string
  linkNames: Record<LinkType, string>
}

/** Tüm çerçeve ve kutuları kapsayan dikdörtgen (tuval koordinatı). */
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
  // Hatlar kutuların biraz dışından dolaşabilir; kenarlara pay bırakılır.
  return { x: minX - PAD * 2, y: minY - PAD * 2, width: maxX - minX + PAD * 4, height: maxY - minY + PAD * 4 }
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)))

/**
 * Çizimden önce: seçimleri kaldırır (seçim halkası ve hat tutamaçları çıktıya girmesin) ve
 * istenirse açık temaya geçer. Dönen işlev eski duruma getirir.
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
    // Görünümün o anki kaydırma / yakınlaştırması yerine tüm diyagram 1:1 çizilir.
    style: {
      width: `${bounds.width}px`,
      height: `${bounds.height}px`,
      transform: `translate(${-bounds.x}px, ${-bounds.y}px) scale(1)`,
    },
    // Ekrandaki düzenleme yardımcıları çıktıya girmez.
    filter: (node: HTMLElement) =>
      !(node.classList?.contains('react-flow__resize-control') || node.getAttribute?.('aria-label') === '+'),
  }
}

/** Diyagramı SVG olarak üretir (lejant yok; vektör, büyütülünce bozulmaz). */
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

/** Diyagramı (istenirse başlık ve lejantla) PNG veri adresi olarak üretir. */
export async function renderPng(options: ExportOptions, text: LegendText): Promise<string> {
  const restore = await prepare(options.light)
  try {
    const { viewport, bounds } = captureTarget()
    const background = options.transparent && !options.legend ? undefined : options.light ? '#ffffff' : '#0a0a0a'
    // Tuval sınırını aşmasın: çok büyük diyagramlarda çözünürlük kendiliğinden düşürülür.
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

/** Metni verilen genişliğe sığacak satırlara böler. */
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
 * Diyagram resmini başlık şeridi ve sağ kenar lejantıyla birleştirir: proje adı ve tarih; VLAN'lar
 * (renk, numara, ad, IP ağı); hat tipleri; kurallar.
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
  const u = ratio // ölçek birimi: lejant da diyagramla aynı çözünürlükte çizilir
  const colors = light
    ? { bg: '#ffffff', fg: '#111111', muted: '#6b7280', line: '#e5e7eb', strong: '#111111' }
    : { bg: '#0a0a0a', fg: '#f5f5f5', muted: '#a3a3a3', line: '#262626', strong: '#f5f5f5' }
  const font = (size: number, weight = 400, mono = false) =>
    `${weight} ${size * u}px ${mono ? 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' : "'Geist Variable', system-ui, sans-serif"}`

  const header = 56 * u
  const side = 300 * u
  const gap = 16 * u

  // Lejant yüksekliğini önce ölç; diyagramdan uzunsa resim lejanta göre uzar.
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

  // Başlık
  c.fillStyle = colors.strong
  c.font = font(20, 700)
  c.textBaseline = 'middle'
  c.fillText(text.title, 24 * u, header / 2)
  c.fillStyle = colors.muted
  c.font = font(12)
  const dateWidth = c.measureText(text.date).width
  c.fillText(text.date, canvas.width - dateWidth - 24 * u, header / 2)
  c.fillStyle = colors.line
  c.fillRect(0, header - u, canvas.width, u)

  // Diyagram
  c.drawImage(diagram, 0, header)

  // Lejant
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

/**
 * Resmi yazdırma penceresine verir; tarayıcının yazdır penceresinden "PDF olarak kaydet" seçilir.
 * Görünmeyen bir çerçeve kullanılır; ana sayfa etkilenmez.
 */
export function printImage(dataUrl: string, title: string) {
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(frame)
  const doc = frame.contentDocument as Document
  const safeTitle = title.replace(/[<>&"]/g, '')
  doc.open()
  doc.write(`<!doctype html><html><head><title>${safeTitle}</title><style>
    @page { size: landscape; margin: 8mm; }
    html, body { margin: 0; height: 100%; }
    body { display: flex; align-items: center; justify-content: center; }
    img { max-width: 100%; max-height: 100vh; object-fit: contain; }
  </style></head><body><img alt=""></body></html>`)
  doc.close()
  const image = doc.querySelector('img') as HTMLImageElement
  image.onload = () => {
    frame.contentWindow?.focus()
    frame.contentWindow?.print()
    setTimeout(() => frame.remove(), 1000)
  }
  image.src = dataUrl
}
