import { FolderPlus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NewProjectDialog } from '@/components/NewProjectDialog'
import { Button } from '@/components/ui/button'
import { useTopology } from '@/stores/topology'

/** Üst çubuk: proje seçme, yeniden adlandırma, yeni proje ve silme. */
export function ProjectBar() {
  const { t } = useTranslation()
  const projects = useTopology((s) => s.projects)
  const projectId = useTopology((s) => s.projectId)
  const projectName = useTopology((s) => s.projectName)
  const busy = useTopology((s) => s.status !== 'ready')
  const { openProject, deleteProject, setProjectName } = useTopology.getState()
  const [creating, setCreating] = useState(false)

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
