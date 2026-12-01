import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath } from '@xyflow/react'
import type { EdgeProps } from '@xyflow/react'
import { memo } from 'react'
import { cn } from '@/lib/utils'
import { useTopology } from '@/stores/topology'
import { LINK_STYLES, describePort } from '@/topology/types'
import type { LinkEdge } from '@/topology/types'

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

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        style={{
          stroke: selected ? 'var(--ring)' : style.stroke,
          strokeWidth: style.width + (selected ? 1 : 0),
          strokeDasharray: style.dash,
        }}
      />
      <EdgeLabelRenderer>
        <div
          className={cn(
            'nodrag nopan pointer-events-none absolute rounded border bg-background/90 px-1 py-px text-center font-mono text-[10px] leading-tight',
            mismatch && 'border-destructive text-destructive',
          )}
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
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
