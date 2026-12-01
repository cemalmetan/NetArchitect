import { Trash2, X } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Workflow } from '@/components/Workflow'
import { cn } from '@/lib/utils'
import { useTopology } from '@/stores/topology'
import { LINK_TYPES, VLAN_COLORS } from '@/topology/types'
import type { DeviceNode, LinkEdge, PortMode } from '@/topology/types'

const fieldClass =
  'w-full rounded-md border bg-background px-2 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</h2>
      {children}
    </section>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-xs text-muted-foreground">
      <span>{label}</span>
      {children}
    </label>
  )
}

function DeviceEditor({ node }: { node: DeviceNode }) {
  const { t } = useTranslation()
  const updateDevice = useTopology((s) => s.updateDevice)
  const removeSelected = useTopology((s) => s.removeSelected)
  const { data } = node

  return (
    <Section title={`${t('device.title')} · ${t(`kind.${data.kind}`)}`}>
      <Field label={t('device.name')}>
        <Input value={data.name} onChange={(e) => updateDevice(node.id, { name: e.target.value })} />
      </Field>
      <Field label={t('device.ip')}>
        <Input
          value={data.ip}
          placeholder="192.168.1.1"
          className="font-mono"
          onChange={(e) => updateDevice(node.id, { ip: e.target.value })}
        />
      </Field>
      <Field label={t('device.note')}>
        <textarea
          rows={3}
          value={data.note}
          placeholder={t('device.notePlaceholder')}
          className={fieldClass}
          onChange={(e) => updateDevice(node.id, { note: e.target.value })}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            useTopology.setState({
              selectedPorts: { nodeId: node.id, portIds: data.ports.map((p) => p.id) },
            })
          }
        >
          {t('device.selectAll')}
        </Button>
        <Button variant="destructive" size="sm" onClick={removeSelected}>
          <Trash2 />
          {t('device.delete')}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{t('device.portHint')}</p>
    </Section>
  )
}

function PortEditor({ node, portIds }: { node: DeviceNode; portIds: string[] }) {
  const { t } = useTranslation()
  const vlans = useTopology((s) => s.vlans)
  const updatePorts = useTopology((s) => s.updatePorts)

  const ports = node.data.ports.filter((p) => portIds.includes(p.id))
  if (ports.length === 0) return null
  const first = ports[0]
  const single = ports.length === 1
  const patch = (change: Parameters<typeof updatePorts>[2]) => updatePorts(node.id, portIds, change)

  function setMode(mode: PortMode) {
    const kept = first.vlans.filter((id) => vlans.some((v) => v.id === id))
    patch({
      mode,
      vlans: mode === 'unset' ? [] : mode === 'access' ? kept.slice(0, 1) : kept,
    })
  }

  return (
    <Section
      title={
        single ? `${t('port.title')} · ${first.name}` : t('port.titleMany', { count: ports.length })
      }
    >
      {single && (
        <Field label={t('port.name')}>
          <Input value={first.name} onChange={(e) => patch({ name: e.target.value })} />
        </Field>
      )}

      <div className="space-y-1 text-xs text-muted-foreground">
        <span>{t('port.mode')}</span>
        <div className="grid grid-cols-3 gap-1" role="group" aria-label={t('port.mode')}>
          {(['unset', 'access', 'trunk'] as const).map((mode) => (
            <Button
              key={mode}
              size="sm"
              variant={first.mode === mode ? 'default' : 'outline'}
              aria-pressed={first.mode === mode}
              onClick={() => setMode(mode)}
            >
              {t(`port.${mode}`)}
            </Button>
          ))}
        </div>
      </div>

      {first.mode !== 'unset' && vlans.length === 0 && (
        <p className="text-xs text-destructive">{t('port.needVlan')}</p>
      )}

      {first.mode === 'access' && vlans.length > 0 && (
        <Field label={t('port.vlan')}>
          <select
            className={fieldClass}
            value={first.vlans[0] ?? ''}
            onChange={(e) => patch({ vlans: e.target.value ? [Number(e.target.value)] : [] })}
          >
            <option value="">—</option>
            {vlans.map((v) => (
              <option key={v.id} value={v.id}>
                {v.id} · {v.name}
              </option>
            ))}
          </select>
        </Field>
      )}

      {first.mode === 'trunk' && vlans.length > 0 && (
        <fieldset className="space-y-1">
          <legend className="text-xs text-muted-foreground">{t('port.vlans')}</legend>
          {vlans.map((v) => (
            <label key={v.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={first.vlans.includes(v.id)}
                onChange={(e) =>
                  patch({
                    vlans: e.target.checked
                      ? [...first.vlans, v.id]
                      : first.vlans.filter((id) => id !== v.id),
                  })
                }
              />
              <span className="size-3 rounded-sm" style={{ background: v.color }} />
              <span className="font-mono">{v.id}</span>
              <span className="truncate">{v.name}</span>
            </label>
          ))}
        </fieldset>
      )}

      {single && (
        <Field label={t('port.note')}>
          <Input value={first.note} onChange={(e) => patch({ note: e.target.value })} />
        </Field>
      )}
    </Section>
  )
}

function LinkEditor({ edge }: { edge: LinkEdge }) {
  const { t } = useTranslation()
  const updateEdge = useTopology((s) => s.updateEdge)
  const removeSelected = useTopology((s) => s.removeSelected)

  return (
    <Section title={t('link.title')}>
      <Field label={t('link.type')}>
        <select
          className={fieldClass}
          value={edge.data?.linkType ?? 'primary'}
          onChange={(e) =>
            updateEdge(edge.id, { linkType: e.target.value as (typeof LINK_TYPES)[number] })
          }
        >
          {LINK_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`link.${type}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('link.label')}>
        <Input
          value={edge.data?.label ?? ''}
          placeholder={t('link.labelPlaceholder')}
          onChange={(e) => updateEdge(edge.id, { label: e.target.value })}
        />
      </Field>
      <Button variant="destructive" size="sm" onClick={removeSelected}>
        <Trash2 />
        {t('link.delete')}
      </Button>
    </Section>
  )
}

function VlanManager() {
  const { t } = useTranslation()
  const vlans = useTopology((s) => s.vlans)
  const saveVlan = useTopology((s) => s.saveVlan)
  const removeVlan = useTopology((s) => s.removeVlan)
  const [id, setId] = useState('')
  const [name, setName] = useState('')
  const [subnet, setSubnet] = useState('')
  const [color, setColor] = useState<string | null>(null)

  // Renk seçilmediyse sıradaki palet rengini öner.
  const shownColor = color ?? VLAN_COLORS[vlans.length % VLAN_COLORS.length]

  function submit(event: FormEvent) {
    event.preventDefault()
    const number = Number(id)
    if (!Number.isInteger(number) || number < 1 || number > 4094) return
    saveVlan({ id: number, name: name.trim(), subnet: subnet.trim(), color: shownColor })
    setId('')
    setName('')
    setSubnet('')
    setColor(null)
  }

  return (
    <Section title={t('vlan.title')}>
      {vlans.length === 0 && <p className="text-sm text-muted-foreground">{t('vlan.none')}</p>}
      <ul className="space-y-1">
        {vlans.map((v) => (
          <li key={v.id} className="flex items-center gap-2 text-sm">
            <span className="size-3 shrink-0 rounded-sm" style={{ background: v.color }} />
            <span className="font-mono font-semibold">{v.id}</span>
            <span className="min-w-0 flex-1 truncate">
              {v.name}
              {v.subnet && <span className="text-muted-foreground"> · {v.subnet}</span>}
            </span>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t('vlan.delete', { id: v.id })}
              title={t('vlan.delete', { id: v.id })}
              onClick={() => removeVlan(v.id)}
            >
              <X />
            </Button>
          </li>
        ))}
      </ul>

      <form onSubmit={submit} className="space-y-1.5 rounded-md border p-2">
        <div className="flex gap-1.5">
          <Input
            type="number"
            min={1}
            max={4094}
            required
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder={t('vlan.id')}
            aria-label={t('vlan.id')}
            className="w-20 font-mono"
          />
          <Input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('vlan.name')}
            aria-label={t('vlan.name')}
          />
        </div>
        <Input
          value={subnet}
          onChange={(e) => setSubnet(e.target.value)}
          placeholder={t('vlan.subnet')}
          aria-label={t('vlan.subnet')}
          className="font-mono"
        />
        <div className="flex items-center gap-1.5">
          <input
            type="color"
            value={shownColor}
            onChange={(e) => setColor(e.target.value)}
            aria-label={t('vlan.color')}
            className="h-8 w-10 shrink-0 cursor-pointer rounded border bg-background"
          />
          <Button type="submit" size="sm" className="flex-1">
            {t('vlan.add')}
          </Button>
        </div>
      </form>
    </Section>
  )
}

export function Inspector({ className }: { className?: string }) {
  const { t } = useTranslation()
  const node = useTopology((s) => s.nodes.find((n) => n.selected))
  const edge = useTopology((s) => s.edges.find((e) => e.selected))
  const selectedPorts = useTopology((s) => s.selectedPorts)

  return (
    <div className={cn('space-y-5', className)}>
      {node ? (
        <>
          <DeviceEditor node={node} />
          {selectedPorts?.nodeId === node.id && (
            <PortEditor node={node} portIds={selectedPorts.portIds} />
          )}
        </>
      ) : edge ? (
        <LinkEditor edge={edge} />
      ) : (
        <Section title={t('panel.title')}>
          <p className="text-sm text-muted-foreground">{t('panel.empty')}</p>
        </Section>
      )}
      <VlanManager />
      <Workflow />
    </div>
  )
}
