import { NodeResizer } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { useTopology } from '@/stores/topology'
import type { LocationNode } from '@/topology/types'

/** Lokasyon çerçevesi: örnek şemadaki kesikli bölgeler (Restoran, Yeni Otel…). */
function LocationNodeViewImpl({ id, data, selected }: NodeProps<LocationNode>) {
  const { t } = useTranslation()
  const total = useTopology((s) => s.items.reduce((n, i) => n + (i.locationId === id ? 1 : 0), 0))
  const pending = useTopology((s) =>
    s.items.reduce((n, i) => n + (i.locationId === id && !i.nodeId ? 1 : 0), 0),
  )

  return (
    <div
      className={cn(
        'h-full w-full rounded-xl border-2 border-dashed border-muted-foreground/50 bg-muted/30',
        selected && 'border-ring',
      )}
    >
      <NodeResizer isVisible={selected} minWidth={240} minHeight={160} />
      <div className="flex items-baseline gap-2 px-3 pt-2">
        <span className="text-xs font-bold tracking-wide uppercase">{data.name}</span>
        {total > 0 && (
          <span className="text-[11px] text-muted-foreground">
            {t('location.summary', { count: total })}
            {pending > 0 && (
              <span className="text-destructive"> · {t('location.pending', { count: pending })}</span>
            )}
          </span>
        )}
      </div>
      {data.description && (
        <p className="line-clamp-2 px-3 text-[11px] text-muted-foreground">{data.description}</p>
      )}
    </div>
  )
}

export const LocationNodeView = memo(LocationNodeViewImpl)
