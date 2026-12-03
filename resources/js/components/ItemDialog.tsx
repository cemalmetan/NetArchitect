import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ImageList } from '@/components/ImageList'
import { Modal } from '@/components/Modal'
import { SecretInput } from '@/components/SecretInput'
import { Input } from '@/components/ui/input'
import { useTopology } from '@/stores/topology'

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

/** All details of a client device (camera, PC…): identity, network, login credentials, location and images. */
export function ItemDialog({ itemId, onClose }: { itemId: string; onClose: () => void }) {
  const { t } = useTranslation()
  const item = useTopology((s) => s.items.find((i) => i.id === itemId))
  const vlans = useTopology((s) => s.vlans)
  const location = useTopology((s) => s.locations.find((l) => l.id === item?.locationId))
  const where = useTopology((s) => {
    const node = s.nodes.find((n) => n.id === item?.nodeId)
    const port = node?.data.ports.find((p) => p.id === item?.portId)
    return node && port ? `${node.data.name} · ${port.name}` : null
  })
  const updateItem = useTopology((s) => s.updateItem)

  // If the record is deleted while the dialog is open, there is nothing left to show.
  if (!item) return null
  const set = (patch: Parameters<typeof updateItem>[1]) => updateItem(item.id, patch)

  return (
    <Modal
      title={`${item.name} · ${t(`group.${item.group}`)}`}
      onClose={onClose}
      className="max-w-2xl"
    >
      <p className="mb-3 text-xs text-muted-foreground">
        {location?.data.name}
        {' · '}
        {where ?? t('inventory.unassigned')}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2.5">
          <Field label={t('inventory.name')}>
            <Input value={item.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={t('device.vendor')}>
              <Input value={item.vendor} onChange={(e) => set({ vendor: e.target.value })} />
            </Field>
            <Field label={t('device.model')}>
              <Input value={item.model} onChange={(e) => set({ model: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label={t('inventory.ip')}>
              <Input
                value={item.ip}
                placeholder="192.168.3.11"
                className="font-mono"
                onChange={(e) => set({ ip: e.target.value })}
              />
            </Field>
            <Field label={t('port.vlan')}>
              <select
                className={fieldClass}
                value={item.vlan ?? ''}
                onChange={(e) => set({ vlan: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">—</option>
                {vlans.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.id} · {v.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label={t('device.serial')}>
              <Input
                value={item.serial}
                className="font-mono"
                onChange={(e) => set({ serial: e.target.value })}
              />
            </Field>
            <Field label={t('inventory.mac')}>
              <Input
                value={item.mac}
                placeholder="AA:BB:CC:DD:EE:FF"
                className="font-mono"
                onChange={(e) => set({ mac: e.target.value })}
              />
            </Field>
          </div>

          <fieldset className="space-y-2 rounded-md border p-2.5">
            <legend className="px-1 text-xs font-medium">{t('device.credentials')}</legend>
            <Field label={t('device.username')}>
              <Input
                value={item.username}
                autoComplete="off"
                className="font-mono"
                onChange={(e) => set({ username: e.target.value })}
              />
            </Field>
            <Field label={t('device.password')}>
              <SecretInput value={item.password} onChange={(password) => set({ password })} />
            </Field>
            <p className="text-[11px] text-muted-foreground">{t('device.credentialsHint')}</p>
          </fieldset>
        </div>

        <div className="space-y-2.5">
          <Field label={t('inventory.description')}>
            <textarea
              rows={5}
              value={item.description}
              placeholder={t('inventory.descriptionPlaceholder')}
              className={fieldClass}
              onChange={(e) => set({ description: e.target.value })}
            />
          </Field>
          <ImageList images={item.images} onChange={(images) => set({ images })} />
        </div>
      </div>
    </Modal>
  )
}
