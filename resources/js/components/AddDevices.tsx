import { Plus } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useTopology } from '@/stores/topology'
import {
  CLIENT_GROUPS,
  DEFAULT_PORTS,
  DEVICE_GROUPS,
  GROUP_PREFIX,
  PORT_SPEEDS,
  groupKind,
  isNodeGroup,
  portSummary,
} from '@/topology/types'
import type { ItemGroup, PortSpeed } from '@/topology/types'

const fieldClass =
  'h-8 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

type Section = 'devices' | 'clients'

const SECTION_GROUPS: Record<Section, readonly ItemGroup[]> = {
  devices: DEVICE_GROUPS,
  clients: CLIENT_GROUPS,
}

function Count({
  label,
  value,
  max,
  onChange,
}: {
  label: string
  value: string
  max: number
  onChange: (value: string) => void
}) {
  return (
    <label className="space-y-0.5 text-[11px] text-muted-foreground">
      <span>{label}</span>
      <Input
        type="number"
        min={0}
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 font-mono"
      />
    </label>
  )
}

/**
 * Form for adding devices to a location. Two sections:
 * - Devices: router, modem, firewall, switch, fiber WAN. They become boxes on the canvas, with the
 *   given model and port counts.
 * - Client devices: camera, PC, phone… They are added to the list; optionally also as a box with ports.
 */
export function AddDevices({ locationId }: { locationId: string }) {
  const { t } = useTranslation()
  const addInventory = useTopology((s) => s.addInventory)
  const [section, setSection] = useState<Section>('devices')
  const [group, setGroup] = useState<ItemGroup>('switch')
  const [name, setName] = useState('')
  const [model, setModel] = useState('')
  const [count, setCount] = useState('1')
  const [asBox, setAsBox] = useState(false)
  const [lan, setLan] = useState(String(DEFAULT_PORTS.switch.lan))
  const [wan, setWan] = useState(String(DEFAULT_PORTS.switch.wan))
  const [sfp, setSfp] = useState(String(DEFAULT_PORTS.switch.sfp))
  const [speed, setSpeed] = useState<PortSpeed>(DEFAULT_PORTS.switch.speed)
  const vlans = useTopology((s) => s.vlans)
  const catalog = useTopology((s) => s.catalog)
  const [productId, setProductId] = useState('')
  const [vlan, setVlan] = useState('')
  // Ignore the selected VLAN if it was deleted later.
  const vlanId = vlans.some((v) => String(v.id) === vlan) ? Number(vlan) : null

  const box = isNodeGroup(group) || asBox
  // Catalog products matching the selected group (e.g. Camera → camera section).
  const products = catalog
    .filter((m) => m.kind === groupKind(group))
    .sort((a, b) => a.vendor.localeCompare(b.vendor, 'tr') || a.model.localeCompare(b.model, 'tr', { numeric: true }))
  const product = products.find((m) => String(m.id) === productId) ?? null

  function changeGroup(next: ItemGroup) {
    const defaults = DEFAULT_PORTS[next]
    setGroup(next)
    setLan(String(defaults.lan))
    setWan(String(defaults.wan))
    setSfp(String(defaults.sfp))
    setSpeed(defaults.speed)
    setProductId('')
    // The VLAN is group-specific; keep the camera VLAN from carrying over to the next group by mistake.
    setVlan('')
  }

  function changeSection(next: Section) {
    setSection(next)
    changeGroup(next === 'devices' ? 'switch' : 'camera')
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    addInventory(
      locationId,
      group,
      name,
      Number(count),
      box ? { lan: Number(lan), wan: Number(wan), sfp: Number(sfp), speed, model } : null,
      section === 'clients' ? vlanId : null,
      product,
    )
    setName('')
    setCount('1')
  }

  return (
    <form onSubmit={submit} className="space-y-1.5 rounded-md border p-2">
      <div className="grid grid-cols-2 gap-1" role="tablist" aria-label={t('inventory.section')}>
        {(['devices', 'clients'] as const).map((s) => (
          <Button
            key={s}
            type="button"
            role="tab"
            aria-selected={section === s}
            size="xs"
            variant={section === s ? 'secondary' : 'ghost'}
            onClick={() => changeSection(s)}
          >
            {t(`inventory.${s}`)}
          </Button>
        ))}
      </div>

      <select
        value={group}
        onChange={(e) => changeGroup(e.target.value as ItemGroup)}
        aria-label={t('inventory.group')}
        className={cn(fieldClass, 'w-full')}
      >
        {SECTION_GROUPS[section].map((g) => (
          <option key={g} value={g}>
            {t(`group.${g}`)}
          </option>
        ))}
      </select>

      <div className="flex gap-1.5">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('inventory.namePlaceholder', { prefix: GROUP_PREFIX[group] })}
          aria-label={t('inventory.name')}
          className="h-8 min-w-0 flex-1"
        />
        <Input
          type="number"
          min={1}
          max={200}
          value={count}
          onChange={(e) => setCount(e.target.value)}
          aria-label={t('inventory.count')}
          title={t('inventory.count')}
          className="h-8 w-16 font-mono"
        />
      </div>

      {section === 'clients' && (
        <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <span className="shrink-0">VLAN</span>
          <select
            value={vlanId === null ? '' : vlan}
            onChange={(e) => setVlan(e.target.value)}
            aria-label={t('inventory.vlan')}
            className={cn(fieldClass, 'min-w-0 flex-1')}
          >
            <option value="">{t('inventory.vlanDefault')}</option>
            {vlans.map((v) => (
              <option key={v.id} value={v.id}>
                {v.id} · {v.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {section === 'clients' && (
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={asBox}
            onChange={(e) => setAsBox(e.target.checked)}
            aria-label={t('inventory.asBox')}
          />
          {t('inventory.asBox')}
        </label>
      )}

      {products.length > 0 && (
        <select
          value={product ? productId : ''}
          onChange={(e) => setProductId(e.target.value)}
          aria-label={t('catalog.pick')}
          title={t('catalog.pick')}
          className={cn(fieldClass, 'w-full')}
        >
          <option value="">{t('catalog.pickNone')}</option>
          {products.map((m) => (
            <option key={m.id} value={m.id}>
              {m.vendor === 'Generic' ? t('catalog.generic') : m.vendor} {m.model}
            </option>
          ))}
        </select>
      )}
      {box && product && (
        <p className="font-mono text-[11px] text-muted-foreground">{portSummary(product.ports)}</p>
      )}

      {box && !product && (
        <>
          <Input
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder={t('inventory.modelPlaceholder')}
            aria-label={t('device.model')}
            className="h-8"
          />
          <div className="grid grid-cols-3 gap-1.5">
            <Count label={t('inventory.lanPorts')} value={lan} max={96} onChange={setLan} />
            <Count label={t('inventory.wanPorts')} value={wan} max={16} onChange={setWan} />
            <Count label={t('inventory.sfpPorts')} value={sfp} max={48} onChange={setSfp} />
          </div>
          {Number(sfp) > 0 && (
            <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <span>{t('inventory.sfpSpeed')}</span>
              <select
                value={speed}
                onChange={(e) => setSpeed(e.target.value as PortSpeed)}
                className={cn(fieldClass, 'flex-1 font-mono')}
              >
                {PORT_SPEEDS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      )}

      <Button type="submit" size="sm" variant="outline" className="w-full">
        <Plus />
        {t('inventory.add')}
      </Button>
      <p className="text-[11px] text-muted-foreground">
        {t(box ? 'inventory.hintNode' : 'inventory.hintItem')}
      </p>
    </form>
  )
}
