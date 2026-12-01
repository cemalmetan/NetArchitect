import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath } from '@xyflow/react'
import type { EdgeProps } from '@xyflow/react'
import { memo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { cn } from '@/lib/utils'
import { useTopology } from '@/stores/topology'
import { LINK_STYLES, describePort } from '@/topology/types'
import type { DeviceKind, LinkEdge, Port } from '@/topology/types'

/** Çok VLAN'lı hatta her rengin şerit uzunluğu (px). */
const STRIPE = 12

/** Kendi VLAN'ı hatta yansımayan türler: bunlarda cihaz VLAN'ı yönetim VLAN'ıdır. */
const NETWORK_KINDS: readonly DeviceKind[] = ['switch', 'router', 'firewall', 'modem', 'wan']

/** Portun taşıdığı VLAN'lar: access ise tek, trunk ise liste. */
function portVlans(port: Port | undefined): number[] {
  return port && port.mode !== 'unset' ? port.vlans : []
}

function LinkEdgeViewImpl(props: EdgeProps<LinkEdge>) {
  const { id, source, target, sourceHandleId, targetHandleId, data, selected } = props
  const [path, labelX, labelY] = getSmoothStepPath({ ...props, borderRadius: 6 })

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
        />
      )}

      {colors.length <= 1 ? (
        // Tek VLAN (ya da VLAN yok): hat tipinin çizgi deseni korunur, renk VLAN'dan gelir.
        <BaseEdge
          id={id}
          path={path}
          style={{
            stroke: colors[0] ?? style.stroke,
            strokeWidth: width,
            strokeDasharray: style.dash,
          }}
        />
      ) : (
        // Trunk: taşınan her VLAN'ın rengi sırayla şerit olur.
        <>
          {/* Görünmez geniş yol: tıklama alanı ve React Flow'un hat kimliği. */}
          <BaseEdge id={id} path={path} style={{ stroke: 'transparent', strokeWidth: width }} />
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
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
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
      </EdgeLabelRenderer>
    </>
  )
}

export const LinkEdgeView = memo(LinkEdgeViewImpl)
