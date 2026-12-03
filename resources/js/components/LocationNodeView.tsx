import { NodeResizer } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import { Lock, LockOpen } from 'lucide-react'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { useTopology } from '@/stores/topology'
import type { LocationNode } from '@/topology/types'

/** Location frame: the dashed regions in the sample diagram (Restaurant, New Hotel…). */
function LocationNodeViewImpl({ id, data, selected }: NodeProps<LocationNode>) {
  const { t } = useTranslation()
  const total = useTopology((s) => s.items.reduce((n, i) => n + (i.locationId === id ? 1 : 0), 0))
  const pending = useTopology((s) =>
    s.items.reduce((n, i) => n + (i.locationId === id && !i.nodeId ? 1 : 0), 0),
  )
  const updateLocation = useTopology((s) => s.updateLocation)
  const label = t(data.locked ? 'location.unlock' : 'location.lock')

  return (
    <div
      className={cn(
        'h-full w-full rounded-xl border-2 border-dashed border-muted-foreground/50 bg-muted/30',
        data.locked && 'border-solid border-muted-foreground/40',
        selected && 'border-ring',
      )}
    >
      {/* No manual resizing while locked; the frame only grows to fit the boxes added inside it. */}
      <NodeResizer isVisible={selected && !data.locked} minWidth={240} minHeight={160} />
      <div className="flex items-center gap-2 px-3 pt-2">
        <span className="text-xs font-bold tracking-wide uppercase">{data.name}</span>
        {total > 0 && (
          <span className="text-[11px] text-muted-foreground">
            {t('location.summary', { count: total })}
            {pending > 0 && (
              <span className="text-destructive"> · {t('location.pending', { count: pending })}</span>
            )}
          </span>
        )}
        <button
          type="button"
          // nodrag: pressing the button must not start dragging the frame.
          className={cn(
            'nodrag nopan ml-auto flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px]',
            data.locked
              ? 'border-foreground/40 bg-background text-foreground'
              : 'border-transparent text-muted-foreground hover:border-border hover:bg-background',
          )}
          aria-pressed={data.locked}
          aria-label={label}
          title={label}
          onClick={(event) => {
            event.stopPropagation()
            updateLocation(id, { locked: !data.locked })
          }}
        >
          {data.locked ? <Lock className="size-3.5" /> : <LockOpen className="size-3.5" />}
          {data.locked && <span>{t('location.locked')}</span>}
        </button>
      </div>
      {data.description && (
        <p className="line-clamp-2 px-3 text-[11px] text-muted-foreground">{data.description}</p>
      )}
    </div>
  )
}

export const LocationNodeView = memo(LocationNodeViewImpl)
