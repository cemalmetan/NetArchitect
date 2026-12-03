import { Check, ChevronDown, Palette } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { DEVICE_MORE_PASTELS, DEVICE_PASTELS, DEVICE_POWDER, DEVICE_WHITE } from '@/topology/types'

interface Props {
  value: string | undefined
  /** `undefined`: revert to the theme's default color. */
  onChange: (color: string | undefined) => void
}

/** Background color of the device box: default, white, powder, 20 pastels and an expandable "More colors". */
export function DeviceColorPicker({ value, onChange }: Props) {
  const { t } = useTranslation()
  const current = value?.toLowerCase()
  // The section starts open if the selected color is in the extra palette.
  const [more, setMore] = useState(() => current !== undefined && DEVICE_MORE_PASTELS.includes(current))

  const swatch = (color: string, label?: string) => (
    <button
      key={color}
      type="button"
      title={label ?? color}
      aria-label={label ?? color}
      aria-pressed={current === color}
      onClick={() => onChange(color)}
      className={cn(
        'flex size-6 items-center justify-center rounded-md border border-black/15 outline-none hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring',
        current === color && 'ring-2 ring-ring ring-offset-1 ring-offset-background',
      )}
      style={{ background: color }}
    >
      {current === color && <Check className="size-3.5 text-slate-800" />}
    </button>
  )

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          title={t('deviceColor.default')}
          aria-label={t('deviceColor.default')}
          aria-pressed={current === undefined}
          onClick={() => onChange(undefined)}
          className={cn(
            'flex size-6 items-center justify-center rounded-md border bg-background outline-none hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring',
            current === undefined && 'ring-2 ring-ring ring-offset-1 ring-offset-background',
          )}
        >
          <Palette className="size-3.5 text-muted-foreground" />
        </button>
        {swatch(DEVICE_WHITE, t('deviceColor.white'))}
        {swatch(DEVICE_POWDER, t('deviceColor.powder'))}
        {DEVICE_PASTELS.map((c) => swatch(c))}
      </div>
      <button
        type="button"
        onClick={() => setMore((v) => !v)}
        aria-expanded={more}
        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ChevronDown className={cn('size-3.5 transition-transform', more && 'rotate-180')} />
        {t('deviceColor.more')}
      </button>
      {more && <div className="flex flex-wrap gap-1.5">{DEVICE_MORE_PASTELS.map((c) => swatch(c))}</div>}
    </div>
  )
}
