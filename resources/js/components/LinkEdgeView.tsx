import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, useReactFlow } from '@xyflow/react'
import type { EdgeProps, XYPosition } from '@xyflow/react'
import { memo, useEffect } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { cn } from '@/lib/utils'
import { nodeRect, useTopology } from '@/stores/topology'
import { useUi } from '@/stores/ui'
import { autoRoute, crossesRect, manualRoute, roundedPath } from '@/topology/route'
import type { End } from '@/topology/route'
import { LINK_STYLES, describePort, portLayout } from '@/topology/types'
import type { DeviceKind, LinkEdge, Port } from '@/topology/types'

/** Çok VLAN'lı hatta her rengin şerit uzunluğu (px). */
const STRIPE = 12
/** Köşe sürüklenirken komşu noktayla hizalanma eşiği (dik açı yapmayı kolaylaştırır). */
const ALIGN = 8

/** Veri akışı noktalarının aralığı (px); animasyon bir turda noktaları bu kadar ilerletir. */
const FLOW_GAP = 18

/** Akış hızı: hızlı bağlantıda noktalar daha hızlı akar (bir turun süresi, saniye). */
function flowDuration(speed: string | undefined): number {
  const mbps = !speed ? 1000 : speed.endsWith('M') ? parseFloat(speed) : parseFloat(speed) * 1000
  if (mbps >= 10000) return 0.45
  if (mbps >= 2500) return 0.65
  if (mbps >= 1000) return 0.9
  return 1.4
}

/** Kendi VLAN'ı hatta yansımayan türler: bunlarda cihaz VLAN'ı yönetim VLAN'ıdır. */
const NETWORK_KINDS: readonly DeviceKind[] = ['switch', 'router', 'firewall', 'modem', 'wan']

/** Portun taşıdığı VLAN'lar: access ise tek, trunk ise liste. */
function portVlans(port: Port | undefined): number[] {
  return port && port.mode !== 'unset' ? port.vlans : []
}

const middle = (a: XYPosition, b: XYPosition): XYPosition => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** Noktaya en yakın parçanın sırası (parça k: points[k] → points[k+1]). */
function nearestSegment(points: XYPosition[], p: XYPosition): number {
  let best = 0
  let bestDistance = Infinity
  for (let k = 0; k < points.length - 1; k++) {
    const a = points[k]
    const b = points[k + 1]
    const lengthSquared = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
    const t = lengthSquared
      ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / lengthSquared))
      : 0
    const distance = Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y)))
    if (distance < bestDistance) {
      best = k
      bestDistance = distance
    }
  }
  return best
}

/** Sürükleme bitince tarayıcının tuvale gönderdiği tek "tıklama"yı yutar; seçim kaybolmasın. */
function swallowNextClick() {
  const swallow = (e: MouseEvent) => e.stopPropagation()
  window.addEventListener('click', swallow, { capture: true, once: true })
  setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0)
}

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

  // Kutuların tuvaldeki dikdörtgenleri. Kutu görünümüyle aynı kaynaktan (depo) okunur ki hattın
  // çıkış kenarı konusunda ikisi her zaman aynı kararı versin.
  const sourceRect = useTopology(useShallow((s) => nodeRect(s, source)))
  const targetRect = useTopology(useShallow((s) => nodeRect(s, target)))

  // Yalnızca iki uç portu izle; başka düğümlerdeki değişiklikler bu hattı yeniden çizdirmez.
  const from = useTopology((s) =>
    s.nodes.find((n) => n.id === source)?.data.ports.find((p) => p.id === sourceHandleId),
  )
  const to = useTopology((s) =>
    s.nodes.find((n) => n.id === target)?.data.ports.find((p) => p.id === targetHandleId),
  )
  // Portun kutudaki sırası (paralel hatları ayırmak için) ve kutunun portları iki sırada mı gösterdiği.
  const sourceShape = useTopology((s) => {
    const node = s.nodes.find((n) => n.id === source)
    const ports = node?.data.ports ?? []
    const rows = node && portLayout(node.data.kind, ports.length).twoRows ? 1 : 0
    return `${Math.max(0, ports.findIndex((p) => p.id === sourceHandleId))}/${rows}`
  })
  const targetShape = useTopology((s) => {
    const node = s.nodes.find((n) => n.id === target)
    const ports = node?.data.ports ?? []
    const rows = node && portLayout(node.data.kind, ports.length).twoRows ? 1 : 0
    return `${Math.max(0, ports.findIndex((p) => p.id === targetHandleId))}/${rows}`
  })

  const stored = data?.points ?? []
  let ends: [End, End] | null = null
  if (sourceRect && targetRect && from && to) {
    const [sourceLane, sourceRows] = sourceShape.split('/').map(Number)
    const [targetLane, targetRows] = targetShape.split('/').map(Number)
    ends = [
      {
        port: { x: sourceX, y: sourceY },
        facing: sourcePosition,
        kind: from.kind,
        rect: sourceRect,
        lane: sourceLane,
        twoRows: sourceRows === 1,
      },
      {
        port: { x: targetX, y: targetY },
        facing: targetPosition,
        kind: to.kind,
        rect: targetRect,
        lane: targetLane,
        twoRows: targetRows === 1,
      },
    ]
  }

  // Kural: hat, bağlandığı iki kutunun üstünden geçemez. Kutu taşındıktan sonra elle yerleştirilmiş
  // köşeler bu kuralı bozuyorsa köşeler bırakılır ve yol otomatik olarak yeniden hesaplanır.
  const storedRoute = ends && stored.length > 0 ? manualRoute(ends[0], ends[1], stored) : null
  const blocked =
    !!storedRoute &&
    !!ends &&
    (crossesRect(storedRoute.outer, ends[0].rect) || crossesRect(storedRoute.outer, ends[1].rect))
  useEffect(() => {
    if (blocked) updateEdge(id, { points: [], labelAt: undefined })
  }, [blocked, id, updateEdge])

  const manual = blocked ? [] : stored
  const custom = manual.length > 0 ? storedRoute : null
  const auto = ends && !custom ? autoRoute(ends[0], ends[1]) : null
  const route = custom ?? auto

  // Yol: kullanıcının köşeleri varsa onlar, yoksa otomatik dik açılı yol; kutu ölçüleri henüz
  // bilinmiyorsa React Flow'un basamaklı çizimi.
  let path: string
  let label: XYPosition
  /** Çizilen tüm noktalar; yedek çizimde boş. */
  let full: XYPosition[] = []
  /** Sürüklenebilir köşeler. Otomatik yolda bunlar "hayalet"tir; ilk sürüklemede kalıcı olur. */
  let bends: XYPosition[] = manual
  /** `full` içinde köşelerden önceki sabit nokta sayısı: full[lead + i] ↔ bends[i]. */
  let lead = 1
  /** Etiketin durduğu parça: full[labelSegment] → full[labelSegment + 1]. */
  let labelSegment = 0
  if (route) {
    full = route.points
    bends = route.bends
    lead = route.lead
    path = roundedPath(full)
    if (auto) {
      label = auto.label
      labelSegment = nearestSegment(full, label)
    } else {
      // Elle düzenlenmiş yol: etiket kaydedilen parçada, yoksa ortadaki köşeler arasında durur.
      const saved = data?.labelAt
      const fallback = Math.min(full.length - 2, lead + Math.floor((bends.length - 1) / 2))
      labelSegment = saved !== undefined && saved >= 0 && saved < full.length - 1 ? saved : fallback
      label = middle(full[labelSegment], full[labelSegment + 1])
    }
  } else {
    const [fallback, labelX, labelY] = getSmoothStepPath({ ...props, borderRadius: 7 })
    path = fallback
    label = { x: labelX, y: labelY }
  }
  /** Köşe hizalaması için köşelerin iki yanındaki sabit noktalar (kutu kenarları). */
  const anchors: [XYPosition, XYPosition] = full.length
    ? [full[lead - 1], full[lead + bends.length]]
    : [
        { x: sourceX, y: sourceY },
        { x: targetX, y: targetY },
      ]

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
  // Etiket: "SW-01 · SFP25 → SW-03 · SFP25 · 1G". Kullanıcının yazdığı etiket varsa o kullanılır.
  const fromDevice = useTopology((s) => s.nodes.find((n) => n.id === source)?.data.name ?? '?')
  const toDevice = useTopology((s) => s.nodes.find((n) => n.id === target)?.data.name ?? '?')
  const title =
    (data?.label ||
      `${fromDevice} · ${from?.name ?? '?'} → ${toDevice} · ${to?.name ?? '?'}`) +
    (speed ? ' · ' + speed : '')
  const a = describePort(from)
  const b = describePort(to)
  // İki ucun VLAN ayarı farklıysa hat çalışmaz ya da VLAN sızdırır; görünür şekilde uyar.
  const mismatch = a !== '' && b !== '' && a !== b

  const width = style.width + (selected ? 1 : 0)
  // Veri akışı: rezerve (boşta bekleyen) hat dışında, iki ucu da bağlı hatlarda noktalar akar.
  const flowOn = useUi((s) => s.flow)
  const flowing = flowOn && data?.linkType !== 'reserve' && !!from && !!to

  function selectThis() {
    useTopology.setState((state) => ({
      selectedPorts: null,
      selectedItemId: null,
      locations: state.locations.map((l) => (l.selected ? { ...l, selected: false } : l)),
      nodes: state.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)),
      edges: state.edges.map((e) => ({ ...e, selected: e.id === id })),
    }))
  }

  /**
   * Bir köşeyi sürükler. `insert` doğruysa önce o sıraya yeni köşe eklenir. Otomatik yoldaki
   * köşeler ilk sürüklemede kalıcı hâle gelir, böylece hattın biçimi bozulmadan düzenlenir.
   * Dinleyiciler pencereye bağlanır: sürükleme sırasında tutamaç yeniden çizilse de kopmaz.
   */
  function drag(event: ReactPointerEvent, index: number, insert: boolean) {
    event.preventDefault()
    event.stopPropagation()
    let current = bends.map((p) => ({ ...p }))
    let labelAt = labelSegment
    if (insert) {
      current.splice(index, 0, screenToFlowPosition({ x: event.clientX, y: event.clientY }))
      // Etiketin parçasından önce nokta eklendiyse parça bir sıra kayar.
      if (index + lead <= labelAt) labelAt++
    }

    const move = (e: PointerEvent) => {
      const p = screenToFlowPosition({ x: e.clientX, y: e.clientY })
      p.x = Math.round(p.x)
      p.y = Math.round(p.y)
      // Önceki ve sonraki noktayla aynı hizaya yaklaşınca yapış: dik açılı hat çizmek kolaylaşır.
      const neighbors = [current[index - 1] ?? anchors[0], current[index + 1] ?? anchors[1]]
      for (const n of neighbors) {
        if (Math.abs(p.x - n.x) < ALIGN) p.x = n.x
        if (Math.abs(p.y - n.y) < ALIGN) p.y = n.y
      }
      current = current.map((q, i) => (i === index ? p : q))
      updateEdge(id, { points: current, labelAt })
    }
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      swallowNextClick()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
    updateEdge(id, { points: current, labelAt })
  }

  // Etiketin durduğu parça yatay mı dikey mi? Etiketten sürükleyince parça yalnızca kendi
  // hizasına dik yönde kayar: yatay parça yukarı-aşağı, dikey parça sağa-sola.
  const segmentStart = full[labelSegment]
  const segmentEnd = full[labelSegment + 1]
  const horizontal = !!segmentStart && !!segmentEnd && Math.abs(segmentStart.y - segmentEnd.y) < 0.5
  const vertical =
    !!segmentStart && !!segmentEnd && !horizontal && Math.abs(segmentStart.x - segmentEnd.x) < 0.5
  // Parçanın iki ucu da sürüklenebilir köşe olmalı; kutu kenarındaki uçlar yerinden oynatılamaz.
  const firstBend = labelSegment - lead
  const slidable = (horizontal || vertical) && firstBend >= 0 && firstBend + 1 <= bends.length - 1

  /** Etiketten sürükleme: parçayı kaydırır. Hiç kaydırılmadan bırakılırsa hattı seçer. */
  function dragLabel(event: ReactPointerEvent) {
    event.preventDefault()
    event.stopPropagation()
    const current = bends.map((p) => ({ ...p }))
    let moved = false

    const move = (e: PointerEvent) => {
      if (!slidable) return
      const p = screenToFlowPosition({ x: e.clientX, y: e.clientY })
      if (horizontal) {
        current[firstBend].y = current[firstBend + 1].y = Math.round(p.y)
      } else {
        current[firstBend].x = current[firstBend + 1].x = Math.round(p.x)
      }
      moved = true
      updateEdge(id, { points: current.map((q) => ({ ...q })), labelAt: labelSegment })
    }
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      if (moved) swallowNextClick()
      else selectThis()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
  }

  function removeBend(index: number) {
    if (manual.length === 0) return
    updateEdge(id, {
      points: manual.filter((_, i) => i !== index),
      // Silinen köşe etiketin parçasından önceyse parça bir sıra geri gelir.
      labelAt: Math.max(0, index + lead <= labelSegment ? labelSegment - 1 : labelSegment),
    })
  }

  // "+" tutamaçları: ardışık köşelerin ortası. Etiketin durduğu parçada gösterilmez; orada
  // etiketin kendisi sürüklenir ve "+" onunla üst üste binerdi.
  const chain = [anchors[0], ...bends, anchors[1]]
  const inserts = chain.slice(0, -1).map((p, i) => ({
    index: i,
    at: middle(p, chain[i + 1]),
    hidden: full.length > 0 && lead - 1 + i === labelSegment,
  }))

  const at = (p: XYPosition) => ({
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

      {flowing && (
        // Hattın üstünde, kaynaktan hedefe akan noktalar (bkz. index.css .link-flow).
        <path
          d={path}
          fill="none"
          className="link-flow"
          stroke="var(--background)"
          strokeOpacity={0.9}
          strokeWidth={Math.max(2, width - 0.5)}
          strokeLinecap="round"
          strokeDasharray={`0 ${FLOW_GAP}`}
          pointerEvents="none"
          style={{ animationDuration: `${flowDuration(speed)}s` }}
        />
      )}

      <EdgeLabelRenderer>
        {/* Etiket: tıklayınca hattı seçer; sürükleyince durduğu parçayı kaydırır. */}
        <div
          role="button"
          aria-label={title}
          className={cn(
            'nodrag nopan pointer-events-auto absolute rounded-md border-[3px] bg-background px-1.5 py-0.5 text-center font-mono text-[11px] leading-tight shadow-sm select-none',
            mismatch && 'border-destructive text-destructive',
            selected && 'ring-2 ring-ring ring-offset-1',
          )}
          style={{
            ...at(label),
            cursor: !slidable ? 'pointer' : horizontal ? 'ns-resize' : 'ew-resize',
            // Kalın çerçeve kablonun rengini taşır; etiket hattın hangi kabloya ait olduğunu gösterir.
            ...(mismatch ? {} : labelBorder(colors, style.stroke)),
          }}
          onPointerDown={dragLabel}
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
          inserts
            .filter((handle) => !handle.hidden)
            .map((handle) => (
              <div
                key={`add-${handle.index}`}
                role="button"
                aria-label="+"
                className="nodrag nopan pointer-events-auto absolute flex size-4 cursor-crosshair items-center justify-center rounded-full border border-ring bg-background text-[11px] leading-none font-bold text-ring opacity-80 hover:opacity-100"
                style={at(handle.at)}
                onPointerDown={(event) => drag(event, handle.index, true)}
              >
                +
              </div>
            ))}
        {selected &&
          bends.map((point, index) => (
            <div
              key={`point-${index}`}
              role="button"
              aria-label={String(index + 1)}
              className={cn(
                'nodrag nopan pointer-events-auto absolute size-3.5 cursor-move rounded-full border-2 border-ring bg-background shadow',
                // Otomatik yolun köşeleri soluk görünür; sürüklenince kalıcı olur.
                manual.length === 0 && 'opacity-60',
              )}
              style={at(point)}
              onPointerDown={(event) => drag(event, index, false)}
              onDoubleClick={(event) => {
                event.stopPropagation()
                removeBend(index)
              }}
            />
          ))}
      </EdgeLabelRenderer>
    </>
  )
}

export const LinkEdgeView = memo(LinkEdgeViewImpl)

/**
 * Etiket çerçevesi hattın rengindedir: tek VLAN'lı ya da VLAN'sız hatta düz renk, trunk'ta
 * taşınan VLAN'ların renkleri hattaki gibi şerit şerit. Şerit, köşe yuvarlaklığı korunsun diye
 * çerçevenin altındaki arka plan katmanıyla çizilir (border-image yuvarlak köşeyi bozar).
 */
function labelBorder(colors: string[], fallback: string): CSSProperties {
  if (colors.length <= 1) return { borderColor: colors[0] ?? fallback }
  const stops = colors.map((c, i) => `${c} ${i * STRIPE}px ${(i + 1) * STRIPE}px`).join(', ')
  return {
    borderColor: 'transparent',
    background: `linear-gradient(var(--background), var(--background)) padding-box, repeating-linear-gradient(135deg, ${stops}) border-box`,
  }
}
