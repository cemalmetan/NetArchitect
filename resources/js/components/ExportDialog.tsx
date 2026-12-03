import { FileImage, FileJson, FileUp, Image as ImageIcon, Printer } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal } from '@/components/Modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { companyInfo, useAuth } from '@/stores/auth'
import { useTopology } from '@/stores/topology'
import { useTheme } from '@/stores/theme'
import { download } from '@/topology/csv'
import { renderPng, renderSvg } from '@/topology/exportImage'
import { PRINT_PAGES, printDocument } from '@/topology/printDoc'
import type { PrintSettings } from '@/topology/printDoc'
import type { ExportOptions, LegendText } from '@/topology/exportImage'
import { LINK_TYPES } from '@/topology/types'
import type { LinkType } from '@/topology/types'

/** Format signature of the project backup file; verified on import. */
const FORMAT = 'netarchitect-project'

/** PDF settings are stored in the browser per project (prepared by, revision, selected pages). */
function loadPrintSettings(projectId: number | null, preparer: string): PrintSettings {
  const fallback: PrintSettings = {
    paper: 'A3',
    pages: { diagram: true, vlans: true, clients: true, tasks: false },
    preparer,
    revision: '',
    description: '',
  }
  try {
    const saved = JSON.parse(localStorage.getItem(`netarchitect:print:${projectId}`) ?? 'null') as Partial<PrintSettings> | null
    return saved ? { ...fallback, ...saved, pages: { ...fallback.pages, ...saved.pages } } : fallback
  } catch {
    return fallback
  }
}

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

/** Export: the diagram as an image / PDF, the project as a backup file. */
export function ExportDialog({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const theme = useTheme((s) => s.theme)
  const projectName = useTopology((s) => s.projectName)
  const empty = useTopology((s) => s.nodes.length === 0 && s.locations.length === 0)
  const projectId = useTopology((s) => s.projectId)
  const user = useAuth((s) => s.user)
  const [print, setPrint] = useState<PrintSettings>(() => loadPrintSettings(projectId, companyInfo(user).preparer))
  useEffect(() => {
    localStorage.setItem(`netarchitect:print:${projectId}`, JSON.stringify(print))
  }, [print, projectId])

  const [options, setOptions] = useState<ExportOptions>({
    light: true,
    transparent: false,
    scale: 2,
    legend: true,
  })
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  // The date is taken from the current time at each export (not during rendering).
  const stamp = () => new Date().toISOString().slice(0, 10)
  const base = (projectName || 'netarchitect').replace(/[^\p{L}\p{N}_-]+/gu, '-')

  const legendText = (): LegendText => ({
    company: companyInfo(user),
    title: projectName || t('app.name'),
    date: new Date().toLocaleString(i18n.language, { dateStyle: 'long', timeStyle: 'short' }),
    vlans: t('vlan.title'),
    links: t('link.legend'),
    rules: t('workflow.rules'),
    linkNames: Object.fromEntries(LINK_TYPES.map((l) => [l, t(`link.${l}`)])) as Record<LinkType, string>,
  })

  /** While the output is being prepared the button shows "Preparing…"; errors are shown in the dialog. */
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
      // Since the legend is drawn separately on the schematic sheet, the image is taken without a legend
      // and always with the light theme.
      const diagram = print.pages.diagram
        ? await renderPng({ light: true, transparent: false, legend: false, scale: Math.max(2, options.scale) }, legendText())
        : null
      const s = useTopology.getState()
      await printDocument(t, s, print, diagram, new Date().toLocaleDateString(i18n.language, { dateStyle: 'long' }), companyInfo(user))
      setMessage({ text: t('export.printHint'), error: false })
    })

  /** The whole project (locations, devices, links, VLANs, workflow) in a single file. */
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
        <div className="space-y-2 rounded-lg border p-3">
          <Card
            icon={<Printer className="size-5" />}
            title={t('export.pdf')}
            hint={t('export.pdfHint')}
            action={button('pdf', t('export.print'), pdf)}
          />
          <div className="flex flex-wrap gap-x-4 gap-y-1 pl-8 text-sm">
            {PRINT_PAGES.map((page) => (
              <Option key={page}>
                <input
                  type="checkbox"
                  checked={print.pages[page]}
                  onChange={(e) => setPrint({ ...print, pages: { ...print.pages, [page]: e.target.checked } })}
                />
                {t(`print.page.${page}`)}
              </Option>
            ))}
          </div>
          <div className="grid gap-2 pl-8 sm:grid-cols-[5rem_1fr_7rem]">
            <label className="space-y-1 text-xs text-muted-foreground">
              <span>{t('print.paper')}</span>
              <select
                value={print.paper}
                onChange={(e) => setPrint({ ...print, paper: e.target.value as PrintSettings['paper'] })}
                className="h-8 w-full rounded-md border bg-background px-2 text-sm text-foreground"
              >
                <option value="A3">A3</option>
                <option value="A4">A4</option>
              </select>
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              <span>{t('print.preparer')}</span>
              <Input value={print.preparer} onChange={(e) => setPrint({ ...print, preparer: e.target.value })} className="h-8" />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              <span>{t('print.revision')}</span>
              <Input value={print.revision} placeholder="R01" onChange={(e) => setPrint({ ...print, revision: e.target.value })} className="h-8" />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground sm:col-span-3">
              <span>{t('print.description')}</span>
              <Input
                value={print.description}
                placeholder={t('print.descriptionHint')}
                onChange={(e) => setPrint({ ...print, description: e.target.value })}
                className="h-8"
              />
            </label>
          </div>
        </div>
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
