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

/** Stripe length of each color on a multi-VLAN link (px). */
const STRIPE = 12
/** Threshold for aligning with a neighboring point while dragging a bend (makes right angles easier). */
const ALIGN = 8

/** Spacing of the data-flow dots (px); one animation cycle advances the dots by this much. */
const FLOW_GAP = 18

/** Flow speed: dots flow faster on a fast connection (duration of one cycle, in seconds). */
function flowDuration(speed: string | undefined): number {
  const mbps = !speed ? 1000 : speed.endsWith('M') ? parseFloat(speed) : parseFloat(speed) * 1000
  if (mbps >= 10000) return 0.45
  if (mbps >= 2500) return 0.65
  if (mbps >= 1000) return 0.9
  return 1.4
}

/** Types whose own VLAN is not reflected on the link: for them the device VLAN is the management VLAN. */
const NETWORK_KINDS: readonly DeviceKind[] = ['switch', 'router', 'firewall', 'modem', 'wan']

/** VLANs carried by the port: one if access, a list if trunk. */
function portVlans(port: Port | undefined): number[] {
  return port && port.mode !== 'unset' ? port.vlans : []
}

const middle = (a: XYPosition, b: XYPosition): XYPosition => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** Index of the segment closest to the point (segment k: points[k] → points[k+1]). */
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

/** Swallows the single "click" the browser sends to the canvas when a drag ends, so the selection is kept. */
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

  // The boxes' rectangles on the canvas. Read from the same source (store) as the box view so that
  // the two always agree on the edge the link leaves from.
  const sourceRect = useTopology(useShallow((s) => nodeRect(s, source)))
  const targetRect = useTopology(useShallow((s) => nodeRect(s, target)))

  // Watch only the two end ports; changes in other nodes do not re-render this link.
  const from = useTopology((s) =>
    s.nodes.find((n) => n.id === source)?.data.ports.find((p) => p.id === sourceHandleId),
  )
  const to = useTopology((s) =>
    s.nodes.find((n) => n.id === target)?.data.ports.find((p) => p.id === targetHandleId),
  )
  // The port's position in the box (to separate parallel links) and whether the box shows its ports in
  // two rows.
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

  // Rule: a link cannot pass over the two boxes it connects. If bends placed by hand break this rule
  // after a box was moved, the bends are dropped and the path is recalculated automatically.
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

  // Path: the user's bends if there are any, otherwise the automatic right-angle path; React Flow's
  // stepped drawing if the box sizes are not known yet.
  let path: string
  let label: XYPosition
  /** All points drawn; empty in the fallback drawing. */
  let full: XYPosition[] = []
  /** Draggable bends. On the automatic path these are "ghosts"; they become permanent on the first drag. */
  let bends: XYPosition[] = manual
  /** Number of fixed points before the bends in `full`: full[lead + i] ↔ bends[i]. */
  let lead = 1
  /** The segment the label sits on: full[labelSegment] → full[labelSegment + 1]. */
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
      // Hand-edited path: the label sits on the saved segment, otherwise between the middle bends.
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
  /** Fixed points on both sides of the bends, for bend alignment (box edges). */
  const anchors: [XYPosition, XYPosition] = full.length
    ? [full[lead - 1], full[lead + bends.length]]
    : [
        { x: sourceX, y: sourceY },
        { x: targetX, y: targetY },
      ]

  // The link's VLAN colors. Priority: the VLAN of the end ports; if the port is unset, the own VLAN
  // of the client box at the end (server, PBX…).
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
  // Speed: if both ends specify one, the lower applies; if only one does, that one is shown.
  const speeds = [from?.speed, to?.speed].filter(Boolean) as string[]
  const speed = speeds.sort((x, y) => parseInt(x) - parseInt(y))[0]
  // Label: "SW-01 · SFP25 → SW-03 · SFP25 · 1G". The label typed by the user is used if there is one.
  const fromDevice = useTopology((s) => s.nodes.find((n) => n.id === source)?.data.name ?? '?')
  const toDevice = useTopology((s) => s.nodes.find((n) => n.id === target)?.data.name ?? '?')
  const title =
    (data?.label ||
      `${fromDevice} · ${from?.name ?? '?'} → ${toDevice} · ${to?.name ?? '?'}`) +
    (speed ? ' · ' + speed : '')
  const a = describePort(from)
  const b = describePort(to)
  // If the VLAN settings of the two ends differ, the link does not work or leaks VLANs; warn visibly.
  const mismatch = a !== '' && b !== '' && a !== b

  const width = style.width + (selected ? 1 : 0)
  // Data flow: dots flow on links with both ends connected, except reserved (idle) links.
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
   * Drags a bend. If `insert` is true, a new bend is first added at that index. Bends on the automatic
   * path become permanent on the first drag, so the link's shape is edited without being disturbed.
   * Listeners are attached to the window: the drag does not break even if the handle is re-rendered.
   */
  function drag(event: ReactPointerEvent, index: number, insert: boolean) {
    event.preventDefault()
    event.stopPropagation()
    let current = bends.map((p) => ({ ...p }))
    let labelAt = labelSegment
    if (insert) {
      current.splice(index, 0, screenToFlowPosition({ x: event.clientX, y: event.clientY }))
      // If a point was added before the label's segment, the segment shifts by one.
      if (index + lead <= labelAt) labelAt++
    }

    const move = (e: PointerEvent) => {
      const p = screenToFlowPosition({ x: e.clientX, y: e.clientY })
      p.x = Math.round(p.x)
      p.y = Math.round(p.y)
      // Snap when close to alignment with the previous and next points: makes drawing right-angle links easier.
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

  // Is the segment the label sits on horizontal or vertical? When dragging from the label, the segment
  // only moves perpendicular to its own direction: a horizontal segment up and down, a vertical one
  // left and right.
  const segmentStart = full[labelSegment]
  const segmentEnd = full[labelSegment + 1]
  const horizontal = !!segmentStart && !!segmentEnd && Math.abs(segmentStart.y - segmentEnd.y) < 0.5
  const vertical =
    !!segmentStart && !!segmentEnd && !horizontal && Math.abs(segmentStart.x - segmentEnd.x) < 0.5
  // Both ends of the segment must be draggable bends; ends on the box edge cannot be moved.
  const firstBend = labelSegment - lead
  const slidable = (horizontal || vertical) && firstBend >= 0 && firstBend + 1 <= bends.length - 1

  /** Dragging from the label: shifts the segment. If released without any shift, it selects the link. */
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
      // If the deleted bend was before the label's segment, the segment moves back by one.
      labelAt: Math.max(0, index + lead <= labelSegment ? labelSegment - 1 : labelSegment),
    })
  }

  // "+" handles: the midpoints between consecutive bends. Not shown on the segment the label sits on;
  // there the label itself is dragged and "+" would overlap with it.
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
      {/* Selected link: a wide, semi-transparent highlight underneath; the VLAN color is kept. */}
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
        // Single VLAN (or no VLAN): the link type's line pattern is kept, the color comes from the VLAN.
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
        // Trunk: the color of each carried VLAN becomes a stripe in turn.
        <>
          {/* Invisible path: the click area and React Flow's link identity. */}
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
        // Dots flowing from source to target over the link (see index.css .link-flow).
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
        {/* Label: clicking selects the link; dragging shifts the segment it sits on. */}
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
            // The thick border carries the cable's color; the label shows which cable the link belongs to.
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

        {/* Path-editing handles are only visible while the link is selected. */}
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
                // Bends of the automatic path look faded; they become permanent when dragged.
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
 * The label border has the link's color: solid on a single-VLAN or VLAN-less link, and on a trunk the
 * colors of the carried VLANs in stripes, as on the link. The stripes are drawn with a background layer
 * under the border so the rounded corners are kept (border-image breaks rounded corners).
 */
function labelBorder(colors: string[], fallback: string): CSSProperties {
  if (colors.length <= 1) return { borderColor: colors[0] ?? fallback }
  const stops = colors.map((c, i) => `${c} ${i * STRIPE}px ${(i + 1) * STRIPE}px`).join(', ')
  return {
    borderColor: 'transparent',
    background: `linear-gradient(var(--background), var(--background)) padding-box, repeating-linear-gradient(135deg, ${stops}) border-box`,
  }
}
