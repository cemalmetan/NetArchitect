import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal } from '@/components/Modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTopology } from '@/stores/topology'
import { VLAN_COLORS } from '@/topology/types'

/** The project's VLAN list: color, name and network are edited inline; new VLANs are added at the bottom. */
export function VlanDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const vlans = useTopology((s) => s.vlans)
  const nodes = useTopology((s) => s.nodes)
  const items = useTopology((s) => s.items)
  const { saveVlan, removeVlan } = useTopology.getState()

  const [id, setId] = useState('')
  const [name, setName] = useState('')
  const [subnet, setSubnet] = useState('')
  const [color, setColor] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // If no color was chosen, suggest the next palette color.
  const shownColor = color ?? VLAN_COLORS[vlans.length % VLAN_COLORS.length]

  /** Number of ports and devices using the VLAN; to show before deleting. */
  function usage(vlanId: number) {
    const ports = nodes.reduce(
      (sum, n) => sum + n.data.ports.filter((p) => p.vlans.includes(vlanId)).length,
      0,
    )
    const devices =
      nodes.filter((n) => n.data.vlan === vlanId).length +
      items.filter((i) => i.vlan === vlanId).length
    return { ports, devices }
  }

  function remove(vlanId: number) {
    const { ports, devices } = usage(vlanId)
    if (
      ports + devices === 0 ||
      window.confirm(t('vlan.confirmDelete', { id: vlanId, ports, devices }))
    ) {
      removeVlan(vlanId)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const number = Number(id)
    if (!Number.isInteger(number) || number < 1 || number > 4094) {
      setError(t('project.vlanRange'))
      return
    }
    if (vlans.some((v) => v.id === number)) {
      setError(t('vlan.exists', { id: number }))
      return
    }
    saveVlan({ id: number, name: name.trim(), subnet: subnet.trim(), color: shownColor })
    setId('')
    setName('')
    setSubnet('')
    setColor(null)
    setError(null)
  }

  return (
    <Modal title={t('vlan.title')} onClose={onClose} className="max-w-2xl">
      <div className="space-y-3">
        {vlans.length === 0 && <p className="text-sm text-muted-foreground">{t('vlan.none')}</p>}

        <ul className="space-y-1.5">
          {vlans.map((v) => {
            const { ports, devices } = usage(v.id)
            return (
              <li key={v.id} className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={v.color}
                  onChange={(e) => saveVlan({ ...v, color: e.target.value })}
                  aria-label={t('vlan.color')}
                  className="h-8 w-9 shrink-0 cursor-pointer rounded border bg-background"
                />
                {/* The number cannot be changed because it is used as an identifier in ports. */}
                <span className="w-14 shrink-0 text-right font-mono text-sm font-semibold">{v.id}</span>
                <Input
                  value={v.name}
                  onChange={(e) => saveVlan({ ...v, name: e.target.value })}
                  placeholder={t('vlan.name')}
                  aria-label={t('vlan.name')}
                  className="h-8 min-w-0 flex-1"
                />
                <Input
                  value={v.subnet}
                  onChange={(e) => saveVlan({ ...v, subnet: e.target.value })}
                  placeholder="192.168.1.0/24"
                  aria-label={t('vlan.subnet')}
                  className="hidden h-8 w-40 shrink-0 font-mono sm:block"
                />
                <span
                  className="hidden w-24 shrink-0 text-right text-[11px] text-muted-foreground md:block"
                  title={t('vlan.usage', { ports, devices })}
                >
                  {t('vlan.usage', { ports, devices })}
                </span>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t('vlan.delete', { id: v.id })}
                  title={t('vlan.delete', { id: v.id })}
                  onClick={() => remove(v.id)}
                >
                  <X />
                </Button>
              </li>
            )
          })}
        </ul>

        <form onSubmit={submit} className="space-y-2 rounded-md border p-2.5">
          <h3 className="text-sm font-medium">{t('vlan.add')}</h3>
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="color"
              value={shownColor}
              onChange={(e) => setColor(e.target.value)}
              aria-label={t('vlan.color')}
              className="h-8 w-9 shrink-0 cursor-pointer rounded border bg-background"
            />
            <Input
              type="number"
              min={1}
              max={4094}
              required
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder={t('vlan.id')}
              aria-label={t('vlan.id')}
              className="h-8 w-20 font-mono"
            />
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('vlan.name')}
              aria-label={t('vlan.name')}
              className="h-8 min-w-32 flex-1"
            />
            <Input
              value={subnet}
              onChange={(e) => setSubnet(e.target.value)}
              placeholder="192.168.1.0/24"
              aria-label={t('vlan.subnet')}
              className="h-8 w-40 font-mono"
            />
            <Button type="submit" size="sm">
              <Plus />
              {t('vlan.add')}
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </form>
      </div>
    </Modal>
  )
}
