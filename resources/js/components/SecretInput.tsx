import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

interface Props {
  value: string
  onChange: (value: string) => void
  /** Externally managed visibility ("show all passwords" in the table); without it the field gets its own button. */
  revealed?: boolean
  className?: string
  'aria-label'?: string
}

/**
 * Masked password field. Uses type="text" + a CSS mask: it does not trigger the browser's
 * save-password prompt and does not autofill saved passwords.
 */
export function SecretInput({ value, onChange, revealed, className, ...rest }: Props) {
  const { t } = useTranslation()
  const [own, setOwn] = useState(false)
  const visible = revealed ?? own
  const input = (
    <Input
      type="text"
      value={value}
      autoComplete="off"
      spellCheck={false}
      aria-label={rest['aria-label']}
      className={cn('font-mono', className)}
      style={visible ? undefined : ({ WebkitTextSecurity: 'disc' } as CSSProperties)}
      onChange={(e) => onChange(e.target.value)}
    />
  )
  if (revealed !== undefined) return input
  return (
    <div className="flex gap-1">
      {input}
      <Button
        variant="outline"
        size="icon"
        aria-label={t(visible ? 'device.hidePassword' : 'device.showPassword')}
        title={t(visible ? 'device.hidePassword' : 'device.showPassword')}
        onClick={() => setOwn((v) => !v)}
      >
        {visible ? <EyeOff /> : <Eye />}
      </Button>
    </div>
  )
}
