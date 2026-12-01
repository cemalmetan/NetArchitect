import { FileImage, FileJson, FileUp, Image as ImageIcon, Printer } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal } from '@/components/Modal'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useTopology } from '@/stores/topology'
import { useTheme } from '@/stores/theme'
import { download } from '@/topology/csv'
import { printImage, renderPng, renderSvg } from '@/topology/exportImage'
import type { ExportOptions, LegendText } from '@/topology/exportImage'
import { LINK_TYPES } from '@/topology/types'
import type { LinkType } from '@/topology/types'

/** Proje yedek dosyasının biçim imi; içe aktarırken doğrulanır. */
const FORMAT = 'netarchitect-project'

function Option({ children }: { children: ReactNode }) {
  return <label className="flex items-center gap-2 text-sm">{children}</label>
}

function Card({
  icon,
  title,
  hint,
  action,
}: {
  icon: ReactNode
  title: string
  hint: string
  action: ReactNode
}) {
  return (
    <div className="flex items-start gap-3 rounded-lg border p-3">
      <div className="mt-0.5 text-muted-foreground">{icon}</div>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="text-sm font-medium">{title}</div>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      {action}
    </div>
  )
}

/** Çıktı al: diyagramı resim / PDF olarak, projeyi yedek dosyası olarak dışa aktarma. */
export function ExportDialog({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const theme = useTheme((s) => s.theme)
  const projectName = useTopology((s) => s.projectName)
  const empty = useTopology((s) => s.nodes.length === 0 && s.locations.length === 0)

  const [options, setOptions] = useState<ExportOptions>({
    light: true,
    transparent: false,
    scale: 2,
    legend: true,
  })
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  // Tarih her dışa aktarmada o anki zamandan alınır (çizim sırasında değil).
  const stamp = () => new Date().toISOString().slice(0, 10)
  const base = (projectName || 'netarchitect').replace(/[^\p{L}\p{N}_-]+/gu, '-')

  const legendText = (): LegendText => ({
    title: projectName || t('app.name'),
    date: new Date().toLocaleString(i18n.language, { dateStyle: 'long', timeStyle: 'short' }),
    vlans: t('vlan.title'),
    links: t('link.legend'),
    rules: t('workflow.rules'),
    linkNames: Object.fromEntries(LINK_TYPES.map((l) => [l, t(`link.${l}`)])) as Record<LinkType, string>,
  })

  /** Çıktı hazırlanırken düğmede "Hazırlanıyor…" görünür; hata olursa pencerede yazılır. */
  async function run(kind: string, work: () => Promise<void>) {
    setBusy(kind)
    setMessage(null)
    try {
      await work()
    } catch (error) {
      setMessage({
        text: error instanceof Error && error.message === 'empty' ? t('export.empty') : t('export.failed'),
        error: true,
      })
    } finally {
      setBusy(null)
    }
  }

  const png = () =>
    run('png', async () => {
      const url = await renderPng(options, legendText())
      const link = document.createElement('a')
      link.href = url
      link.download = `${base}-${stamp()}.png`
      link.click()
      setMessage({ text: t('export.done'), error: false })
    })

  const svg = () =>
    run('svg', async () => {
      const url = await renderSvg(options)
      const link = document.createElement('a')
      link.href = url
      link.download = `${base}-${stamp()}.svg`
      link.click()
      setMessage({ text: t('export.done'), error: false })
    })

  const pdf = () =>
    run('pdf', async () => {
      // Baskı her zaman açık tema ve lejantlı yapılır; saydam zemin baskıda anlamsız.
      const url = await renderPng({ ...options, light: true, transparent: false, legend: options.legend }, legendText())
      printImage(url, `${projectName} ${stamp()}`)
      setMessage({ text: t('export.printHint'), error: false })
    })

  /** Projenin tamamı (lokasyonlar, cihazlar, hatlar, VLAN'lar, iş akışı) tek dosyada. */
  function backup() {
    const s = useTopology.getState()
    const file = {
      format: FORMAT,
      version: 1,
      exportedAt: new Date().toISOString(),
      name: s.projectName,
      data: {
        vlans: s.vlans,
        locations: s.locations.map(({ id, type, position, width, height, data }) => ({ id, type, position, width, height, data })),
        nodes: s.nodes.map(({ id, type, position, parentId, data }) => ({ id, type, position, parentId, data })),
        edges: s.edges.map(({ id, type, source, target, sourceHandle, targetHandle, data }) => ({
          id,
          type,
          source,
          target,
          sourceHandle,
          targetHandle,
          data,
        })),
        items: s.items,
        rules: s.rules,
        tasks: s.tasks,
      },
    }
    download(`${base}-${stamp()}.json`, JSON.stringify(file, null, 2), 'application/json')
    setMessage({ text: t('export.backupDone'), error: false })
  }

  async function restore(file: File | undefined) {
    if (!file) return
    if (fileInput.current) fileInput.current.value = ''
    try {
      const parsed = JSON.parse(await file.text())
      if (parsed?.format !== FORMAT || !parsed.data || !Array.isArray(parsed.data.nodes)) {
        setMessage({ text: t('export.badFile'), error: true })
        return
      }
      const name = `${parsed.name || t('project.newDefault')} (${t('export.imported')})`
      await useTopology.getState().importProject(name, parsed.data)
      onClose()
    } catch {
      setMessage({ text: t('export.badFile'), error: true })
    }
  }

  const button = (kind: string, label: string, onClick: () => void) => (
    <Button size="sm" onClick={onClick} disabled={busy !== null || empty}>
      {busy === kind ? t('export.working') : label}
    </Button>
  )

  return (
    <Modal title={t('export.title')} onClose={onClose} className="max-w-xl">
      <div className="space-y-4">
        <section className="space-y-2 rounded-lg bg-muted/40 p-3">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t('export.options')}
          </h3>
          <Option>
            <input
              type="checkbox"
              checked={options.legend}
              onChange={(e) => setOptions({ ...options, legend: e.target.checked })}
            />
            {t('export.legend')}
          </Option>
          <Option>
            <input
              type="checkbox"
              checked={options.light}
              onChange={(e) => setOptions({ ...options, light: e.target.checked })}
            />
            {t('export.light')}
            {theme === 'dark' && !options.light && (
              <span className="text-xs text-muted-foreground">({t('export.darkNote')})</span>
            )}
          </Option>
          <Option>
            <input
              type="checkbox"
              checked={options.transparent}
              disabled={options.legend}
              onChange={(e) => setOptions({ ...options, transparent: e.target.checked })}
            />
            <span className={cn(options.legend && 'text-muted-foreground')}>{t('export.transparent')}</span>
          </Option>
          <div className="flex items-center gap-2 text-sm">
            <span>{t('export.quality')}</span>
            {[1, 2, 3].map((scale) => (
              <Button
                key={scale}
                size="xs"
                variant={options.scale === scale ? 'default' : 'outline'}
                onClick={() => setOptions({ ...options, scale })}
              >
                {t(`export.scale.${scale}`)}
              </Button>
            ))}
          </div>
        </section>

        <Card
          icon={<ImageIcon className="size-5" />}
          title={t('export.png')}
          hint={t('export.pngHint')}
          action={button('png', 'PNG', png)}
        />
        <Card
          icon={<Printer className="size-5" />}
          title={t('export.pdf')}
          hint={t('export.pdfHint')}
          action={button('pdf', t('export.print'), pdf)}
        />
        <Card
          icon={<FileImage className="size-5" />}
          title={t('export.svg')}
          hint={t('export.svgHint')}
          action={button('svg', 'SVG', svg)}
        />

        <section className="space-y-2 border-t pt-3">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t('export.backupTitle')}
          </h3>
          <Card
            icon={<FileJson className="size-5" />}
            title={t('export.backup')}
            hint={t('export.backupHint')}
            action={
              <Button size="sm" variant="outline" onClick={backup}>
                JSON
              </Button>
            }
          />
          <Card
            icon={<FileUp className="size-5" />}
            title={t('export.restore')}
            hint={t('export.restoreHint')}
            action={
              <>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={(e) => void restore(e.target.files?.[0])}
                />
                <Button size="sm" variant="outline" onClick={() => fileInput.current?.click()}>
                  {t('export.choose')}
                </Button>
              </>
            }
          />
        </section>

        {empty && <p className="text-sm text-muted-foreground">{t('export.empty')}</p>}
        {message && (
          <p role="status" className={cn('text-sm', message.error ? 'text-destructive' : 'text-muted-foreground')}>
            {message.text}
          </p>
        )}
      </div>
    </Modal>
  )
}
