import { X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  /** Tailwind class for the dialog width; medium by default. */
  className?: string
}

/**
 * Shared dialog: dimmed backdrop, closes on Esc or a click outside.
 * Long content scrolls inside the dialog; the title stays in place.
 */
export function Modal({ title, onClose, children, className }: Props) {
  const { t } = useTranslation()
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // On open the focus moves to the dialog, on close it returns to the previous element.
    const previous = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          'flex max-h-full w-full max-w-xl flex-col rounded-xl border bg-card text-card-foreground shadow-lg outline-none',
          className,
        )}
      >
        <header className="flex items-center gap-2 border-b px-4 py-2.5">
          <h2 id={titleId} className="min-w-0 flex-1 truncate text-base font-semibold">
            {title}
          </h2>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('actions.close')}
            title={t('actions.close')}
            onClick={onClose}
          >
            <X />
          </Button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  )
}
