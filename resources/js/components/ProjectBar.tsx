import { FolderPlus, Redo2, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NewProjectDialog } from '@/components/NewProjectDialog'
import { copySelection, duplicateSelection, pasteClipboard } from '@/lib/editActions'
import { Button } from '@/components/ui/button'
import { useTopology } from '@/stores/topology'
import { useUi } from '@/stores/ui'

/**
 * Ctrl+Z / Cmd+Z undoes, Ctrl+Y / Ctrl+Shift+Z redoes, Ctrl+C / Ctrl+V copy and paste the selected
 * devices and locations, Ctrl+D duplicates them. Text fields keep their own shortcuts, and Ctrl+C
 * still copies text when some is selected on the page.
 */
function useEditShortcuts() {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
      const key = event.key.toLowerCase()
      const { undo, redo } = useTopology.getState()
      if (key === 'z' && !event.shiftKey) undo()
      else if (key === 'y' || (key === 'z' && event.shiftKey)) redo()
      // Copy / paste act on the canvas; not while a dialog covers it.
      else if (useUi.getState().dialog && ['c', 'v', 'd'].includes(key)) return
      else if (key === 'c' && !event.shiftKey) {
        if (window.getSelection()?.toString()) return
        copySelection()
      } else if (key === 'v' && !event.shiftKey) pasteClipboard()
      else if (key === 'd' && !event.shiftKey) duplicateSelection()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

/** Üst çubuk: proje seçme, yeniden adlandırma, geri al / yinele, yeni proje ve silme. */
export function ProjectBar() {
  const { t } = useTranslation()
  const projects = useTopology((s) => s.projects)
  const projectId = useTopology((s) => s.projectId)
  const projectName = useTopology((s) => s.projectName)
  const busy = useTopology((s) => s.status !== 'ready')
  const canUndo = useTopology((s) => s.canUndo)
  const canRedo = useTopology((s) => s.canRedo)
  const { openProject, deleteProject, setProjectName, undo, redo } = useTopology.getState()
  const [creating, setCreating] = useState(false)
  useEditShortcuts()

  function remove() {
    if (window.confirm(t('project.confirmDelete', { name: projectName }))) {
      void deleteProject(t('project.defaultName'))
    }
  }

  return (
    <div className="order-last flex w-full min-w-0 items-center gap-1 sm:order-none sm:ml-2 sm:w-auto sm:flex-1">
      {projects.length > 1 && (
        <select
          value={projectId ?? ''}
          disabled={busy}
          onChange={(e) => void openProject(Number(e.target.value))}
          aria-label={t('project.switch')}
          title={t('project.switch')}
          className="h-8 max-w-40 min-w-0 rounded-md border bg-background px-1.5 text-sm"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name || `#${p.id}`}
            </option>
          ))}
        </select>
      )}
      <input
        value={projectName}
        disabled={busy}
        onChange={(e) => setProjectName(e.target.value)}
        aria-label={t('project.name')}
        title={t('project.name')}
        className="w-24 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm hover:border-border focus-visible:border-border focus-visible:outline-none sm:max-w-56"
      />
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={busy || !canUndo}
        aria-label={t('history.undo')}
        title={t('history.undo')}
        onClick={undo}
      >
        <Undo2 />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={busy || !canRedo}
        aria-label={t('history.redo')}
        title={t('history.redo')}
        onClick={redo}
      >
        <Redo2 />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={busy}
        aria-label={t('project.new')}
        title={t('project.new')}
        onClick={() => setCreating(true)}
      >
        <FolderPlus />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={busy}
        aria-label={t('project.delete')}
        title={t('project.delete')}
        onClick={remove}
      >
        <Trash2 />
      </Button>
      {creating && <NewProjectDialog onClose={() => setCreating(false)} />}
    </div>
  )
}
