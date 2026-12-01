import { BaseEdge, EdgeLabelRenderer, Position, getSmoothStepPath, useReactFlow } from '@xyflow/react'
import type { EdgeProps, XYPosition } from '@xyflow/react'
import { memo } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { cn } from '@/lib/utils'
import { useTopology } from '@/stores/topology'
import { LINK_STYLES, describePort } from '@/topology/types'
import type { DeviceKind, LinkEdge, Port } from '@/topology/types'

/** Çok VLAN'lı hatta her rengin şerit uzunluğu (px). */
const STRIPE = 12
/** Hattın porttan dik çıktığı kısa parça. */
const STUB = 16
/** Köşe yuvarlama yarıçapı. */
const RADIUS = 6
/** Kırılma noktası sürüklenirken komşu noktayla hizalanma eşiği (dik açı yapmayı kolaylaştırır). */
const ALIGN = 8

/** Kendi VLAN'ı hatta yansımayan türler: bunlarda cihaz VLAN'ı yönetim VLAN'ıdır. */
const NETWORK_KINDS: readonly DeviceKind[] = ['switch', 'router', 'firewall', 'modem', 'wan']

/** Portun taşıdığı VLAN'lar: access ise tek, trunk ise liste. */
function portVlans(port: Port | undefined): number[] {
  return port && port.mode !== 'unset' ? port.vlans : []
}

function stub(point: XYPosition, side: Position): XYPosition {
  switch (side) {
    case Position.Top:
      return { x: point.x, y: point.y - STUB }
    case Position.Bottom:
      return { x: point.x, y: point.y + STUB }
    case Position.Left:
      return { x: point.x - STUB, y: point.y }
    default:
      return { x: point.x + STUB, y: point.y }
  }
}

/** Noktalardan geçen, köşeleri yuvarlatılmış yol. */
function roundedPath(points: XYPosition[]): string {
  let d = `M ${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1]
    const corner = points[i]
    const next = points[i + 1]
    const inLength = Math.hypot(corner.x - prev.x, corner.y - prev.y)
    const outLength = Math.hypot(next.x - corner.x, next.y - corner.y)
    if (inLength === 0 || outLength === 0) continue
    const r = Math.min(RADIUS, inLength / 2, outLength / 2)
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

const middle = (a: XYPosition, b: XYPosition): XYPosition => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

function LinkEdgeViewImpl(props: EdgeProps<LinkEdge>) {
  const {
    id,
    source,
    target,
    sourceHandleId,
    targetHandleId,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    data,
    selected,
  } = props
  const { screenToFlowPosition } = useReactFlow()
  const updateEdge = useTopology((s) => s.updateEdge)

  const start = { x: sourceX, y: sourceY }
  const end = { x: targetX, y: targetY }
  const points = data?.points ?? []

  // Kırılma noktası yoksa otomatik basamaklı yol; varsa sırayla noktalardan geçen yol.
  let path: string
  let label: XYPosition
  if (points.length === 0) {
    const [auto, labelX, labelY] = getSmoothStepPath({ ...props, borderRadius: RADIUS })
    path = auto
    label = { x: labelX, y: labelY }
  } else {
    const route = [start, stub(start, sourcePosition), ...points, stub(end, targetPosition), end]
    path = roundedPath(route)
    // Etiket ortadaki parçanın ortasına.
    const half = Math.floor((route.length - 1) / 2)
    label = middle(route[half], route[half + 1])
  }

  // Yalnızca iki uç portu izle; başka düğümlerdeki değişiklikler bu hattı yeniden çizdirmez.
  const from = useTopology((s) =>
    s.nodes.find((n) => n.id === source)?.data.ports.find((p) => p.id === sourceHandleId),
  )
  const to = useTopology((s) =>
    s.nodes.find((n) => n.id === target)?.data.ports.find((p) => p.id === targetHandleId),
  )

  // Hattın VLAN renkleri. Öncelik: uç portların VLAN'ı; port ayarsızsa, uçtaki client kutusunun
  // (server, santral…) kendi VLAN'ı.
  const colors = useTopology(
    useShallow((s) => {
      const a = s.nodes.find((n) => n.id === source)
      const b = s.nodes.find((n) => n.id === target)
      const pa = a?.data.ports.find((p) => p.id === sourceHandleId)
      const pb = b?.data.ports.find((p) => p.id === targetHandleId)

      let ids = portVlans(pa).length ? portVlans(pa) : portVlans(pb)
      if (ids.length === 0) {
        const client = [a, b].find(
          (n) => n && n.data.vlan !== null && !NETWORK_KINDS.includes(n.data.kind),
        )
        if (client?.data.vlan != null) ids = [client.data.vlan]
      }
      return [...ids]
        .sort((x, y) => x - y)
        .map((vlanId) => s.vlans.find((v) => v.id === vlanId)?.color)
        .filter((c): c is string => Boolean(c))
    }),
  )

  const style = LINK_STYLES[data?.linkType ?? 'primary']
  // Hız: iki uçta da yazıyorsa düşük olan geçerlidir; yalnızca birinde yazıyorsa o gösterilir.
  const speeds = [from?.speed, to?.speed].filter(Boolean) as string[]
  const speed = speeds.sort((x, y) => parseInt(x) - parseInt(y))[0]
  const title =
    (data?.label || (from?.name ?? '?') + ' → ' + (to?.name ?? '?')) + (speed ? ' · ' + speed : '')
  const a = describePort(from)
  const b = describePort(to)
  // İki ucun VLAN ayarı farklıysa hat çalışmaz ya da VLAN sızdırır; görünür şekilde uyar.
  const mismatch = a !== '' && b !== '' && a !== b

  const width = style.width + (selected ? 1 : 0)

  /**
   * Bir kırılma noktasını sürükler. `insert` doğruysa önce o sıraya yeni nokta eklenir.
   * Dinleyiciler pencereye bağlanır: sürükleme sırasında tutamaç yeniden çizilse de kopmaz.
   */
  function drag(event: ReactPointerEvent, index: number, insert: boolean) {
    event.preventDefault()
    event.stopPropagation()
    let current = [...points]
    if (insert) {
      current.splice(index, 0, screenToFlowPosition({ x: event.clientX, y: event.clientY }))
    }

    const move = (e: PointerEvent) => {
      const p = screenToFlowPosition({ x: e.clientX, y: e.clientY })
      p.x = Math.round(p.x)
      p.y = Math.round(p.y)
      // Önceki ve sonraki noktayla aynı hizaya yaklaşınca yapış: dik açılı hat çizmek kolaylaşır.
      const neighbors = [current[index - 1] ?? start, current[index + 1] ?? end]
      for (const n of neighbors) {
        if (Math.abs(p.x - n.x) < ALIGN) p.x = n.x
        if (Math.abs(p.y - n.y) < ALIGN) p.y = n.y
      }
      current = current.map((q, i) => (i === index ? p : q))
      updateEdge(id, { points: current })
    }
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      // Sürükleme boş alanda bitince tarayıcı tuvale bir "tıklama" gönderir ve React Flow
      // seçimi kaldırır; hat seçili kalsın diye o tek tıklamayı yut.
      const swallow = (e: MouseEvent) => e.stopPropagation()
      window.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
    if (insert) updateEdge(id, { points: current })
  }

  // "+" tutamaçları: ardışık noktaların ortası. Kırılma noktası yokken hattın ortasında
  // (etiketin durduğu yer); etiket seçiliyken biraz yukarı kayar ki tutamaç onu kapatmasın.
  const anchors = [start, ...points, end]
  const inserts =
    points.length === 0
      ? [{ at: label, index: 0 }]
      : anchors.slice(0, -1).map((p, i) => ({ at: middle(p, anchors[i + 1]), index: i }))
  const labelAt = selected ? { x: label.x, y: label.y - 18 } : label

  const handleStyle = (p: XYPosition) => ({
    transform: `translate(-50%, -50%) translate(${p.x}px, ${p.y}px)`,
  })

  return (
    <>
      {/* Seçili hat: altında geniş, yarı saydam vurgu; VLAN rengi korunur. */}
      {selected && (
        <path
          d={path}
          fill="none"
          stroke="var(--ring)"
          strokeWidth={width + 6}
          strokeOpacity={0.45}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {colors.length <= 1 ? (
        // Tek VLAN (ya da VLAN yok): hat tipinin çizgi deseni korunur, renk VLAN'dan gelir.
        <BaseEdge
          id={id}
          path={path}
          interactionWidth={12}
          style={{
            stroke: colors[0] ?? style.stroke,
            strokeWidth: width,
            strokeDasharray: style.dash,
            strokeLinejoin: 'round',
          }}
        />
      ) : (
        // Trunk: taşınan her VLAN'ın rengi sırayla şerit olur.
        <>
          {/* Görünmez yol: tıklama alanı ve React Flow'un hat kimliği. */}
          <BaseEdge
            id={id}
            path={path}
            interactionWidth={12}
            style={{ stroke: 'transparent', strokeWidth: width }}
          />
          {colors.map((color, index) => (
            <path
              key={`${color}-${index}`}
              d={path}
              fill="none"
              stroke={color}
              strokeWidth={width}
              strokeDasharray={`${STRIPE} ${STRIPE * (colors.length - 1)}`}
              strokeDashoffset={-index * STRIPE}
              pointerEvents="none"
            />
          ))}
        </>
      )}

      <EdgeLabelRenderer>
        <div
          className={cn(
            'nodrag nopan pointer-events-none absolute rounded border bg-background/90 px-1 py-px text-center font-mono text-[10px] leading-tight',
            mismatch && 'border-destructive text-destructive',
          )}
          style={{
            ...handleStyle(labelAt),
            // Tek VLAN'lı hatta etiket çerçevesi de aynı renkte olur.
            borderColor: !mismatch && colors.length === 1 ? colors[0] : undefined,
          }}
        >
          <div className="font-semibold">{title}</div>
          {mismatch ? (
            <div>
              ⚠ {a} ≠ {b}
            </div>
          ) : (
            (a || b) && <div className="text-muted-foreground">{a || b}</div>
          )}
        </div>

        {/* Yol düzenleme tutamaçları yalnızca hat seçiliyken görünür. */}
        {selected &&
          inserts.map((handle, i) => (
            <div
              key={`add-${i}`}
              role="button"
              aria-label="+"
              className="nodrag nopan pointer-events-auto absolute flex size-4 cursor-crosshair items-center justify-center rounded-full border border-ring bg-background text-[11px] leading-none font-bold text-ring opacity-80 hover:opacity-100"
              style={handleStyle(handle.at)}
              onPointerDown={(event) => drag(event, handle.index, true)}
            >
              +
            </div>
          ))}
        {selected &&
          points.map((point, index) => (
            <div
              key={`point-${index}`}
              role="button"
              aria-label={String(index + 1)}
              className="nodrag nopan pointer-events-auto absolute size-3.5 cursor-move rounded-full border-2 border-ring bg-background shadow"
              style={handleStyle(point)}
              onPointerDown={(event) => drag(event, index, false)}
              onDoubleClick={(event) => {
                event.stopPropagation()
                updateEdge(id, { points: points.filter((_, i) => i !== index) })
              }}
            />
          ))}
      </EdgeLabelRenderer>
    </>
  )
}

export const LinkEdgeView = memo(LinkEdgeViewImpl)
