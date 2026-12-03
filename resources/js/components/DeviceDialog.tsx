import { Eye, EyeOff, Replace } from 'lucide-react'
import { useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ImageList } from '@/components/ImageList'
import { Modal } from '@/components/Modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTopology } from '@/stores/topology'
import { useUi } from '@/stores/ui'

const fieldClass =
  'w-full rounded-md border bg-background px-2 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-xs text-muted-foreground">
      <span>{label}</span>
      {children}
    </label>
  )
}

/**
 * Rarely entered device details: brand, model, serial number, login credentials, note and images.
 * Frequently changed fields (name, IP, VLAN, ports) stay in the right panel.
 */
export function DeviceDialog({ nodeId, onClose }: { nodeId: string; onClose: () => void }) {
  const { t } = useTranslation()
  const node = useTopology((s) => s.nodes.find((n) => n.id === nodeId))
  const updateDevice = useTopology((s) => s.updateDevice)
  const [showPassword, setShowPassword] = useState(false)

  // If the device is deleted while the dialog is open, there is nothing left to show.
  if (!node) return null
  const { data } = node
  const set = (patch: Parameters<typeof updateDevice>[1]) => updateDevice(node.id, patch)

  return (
    <Modal
      title={`${data.name} · ${t(`kind.${data.kind}`)}`}
      onClose={onClose}
      className="max-w-2xl"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2.5">
          <Field label={t('device.name')}>
            <Input value={data.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={t('device.vendor')}>
              <Input value={data.vendor} onChange={(e) => set({ vendor: e.target.value })} />
            </Field>
            <Field label={t('device.model')}>
              <Input value={data.model} onChange={(e) => set({ model: e.target.value })} />
            </Field>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => useUi.getState().open({ type: 'model', nodeId: node.id })}
          >
            <Replace />
            {t('device.changeModel')}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Field label={t('device.ip')}>
              <Input
                value={data.ip}
                placeholder="192.168.1.1"
                className="font-mono"
                onChange={(e) => set({ ip: e.target.value })}
              />
            </Field>
            <Field label={t('device.serial')}>
              <Input
                value={data.serial}
                className="font-mono"
                onChange={(e) => set({ serial: e.target.value })}
              />
            </Field>
          </div>

          <fieldset className="space-y-2 rounded-md border p-2.5">
            <legend className="px-1 text-xs font-medium">{t('device.credentials')}</legend>
            <Field label={t('device.username')}>
              <Input
                value={data.username}
                autoComplete="off"
                className="font-mono"
                onChange={(e) => set({ username: e.target.value })}
              />
            </Field>
            <Field label={t('device.password')}>
              <div className="flex gap-1">
                <Input
                  // type="text" + CSS mask: does not trigger the browser's save-password prompt.
                  type="text"
                  value={data.password}
                  autoComplete="off"
                  spellCheck={false}
                  className="font-mono"
                  style={showPassword ? undefined : ({ WebkitTextSecurity: 'disc' } as CSSProperties)}
                  onChange={(e) => set({ password: e.target.value })}
                />
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t(showPassword ? 'device.hidePassword' : 'device.showPassword')}
                  title={t(showPassword ? 'device.hidePassword' : 'device.showPassword')}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </Button>
              </div>
            </Field>
            <p className="text-[11px] text-muted-foreground">{t('device.credentialsHint')}</p>
          </fieldset>
        </div>

        <div className="space-y-2.5">
          <Field label={t('device.note')}>
            <textarea
              rows={6}
              value={data.note}
              placeholder={t('device.notePlaceholder')}
              className={fieldClass}
              onChange={(e) => set({ note: e.target.value })}
            />
          </Field>
          <ImageList images={data.images} onChange={(images) => set({ images })} />
        </div>
      </div>
    </Modal>
  )
}
