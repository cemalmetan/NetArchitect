import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useTopology } from '@/stores/topology'

const itemInput =
  'min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-sm hover:border-border focus-visible:border-border focus-visible:outline-none'

function AddForm({ placeholder, onAdd }: { placeholder: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    const value = text.trim()
    if (!value) return
    onAdd(value)
    setText('')
  }

  return (
    <form onSubmit={submit} className="flex gap-1.5">
      <Input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      <Button type="submit" size="icon" variant="outline" aria-label={placeholder} title={placeholder}>
        <Plus />
      </Button>
    </form>
  )
}

function Rules() {
  const { t } = useTranslation()
  const rules = useTopology((s) => s.rules)
  const { addRule, updateRule, removeRule } = useTopology.getState()

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold">{t('workflow.rules')}</h3>
      {rules.length === 0 && (
        <p className="text-xs text-muted-foreground">{t('workflow.rulesEmpty')}</p>
      )}
      <ol className="space-y-1">
        {rules.map((rule, index) => (
          <li key={rule.id} className="flex items-center gap-1">
            <span className="w-4 shrink-0 text-right font-mono text-xs text-muted-foreground">
              {index + 1}
            </span>
            <input
              value={rule.text}
              onChange={(e) => updateRule(rule.id, e.target.value)}
              aria-label={t('workflow.ruleN', { n: index + 1 })}
              className={itemInput}
            />
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t('workflow.delete')}
              title={t('workflow.delete')}
              onClick={() => removeRule(rule.id)}
            >
              <X />
            </Button>
          </li>
        ))}
      </ol>
      <AddForm placeholder={t('workflow.addRule')} onAdd={addRule} />
    </div>
  )
}

function Tasks() {
  const { t } = useTranslation()
  const tasks = useTopology((s) => s.tasks)
  const { addTask, updateTask, removeTask, moveTask } = useTopology.getState()
  const done = tasks.filter((task) => task.done).length

  return (
    <div className="space-y-2">
      <h3 className="flex items-baseline justify-between text-xs font-semibold">
        {t('workflow.tasks')}
        {tasks.length > 0 && (
          <span className="font-mono font-normal text-muted-foreground">
            {done}/{tasks.length}
          </span>
        )}
      </h3>
      {tasks.length === 0 && (
        <p className="text-xs text-muted-foreground">{t('workflow.tasksEmpty')}</p>
      )}
      <ol className="space-y-1">
        {tasks.map((task, index) => (
          <li key={task.id} className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={task.done}
              onChange={(e) => updateTask(task.id, { done: e.target.checked })}
              aria-label={t('workflow.markDone', { n: index + 1 })}
              className="size-4 shrink-0"
            />
            <input
              value={task.text}
              onChange={(e) => updateTask(task.id, { text: e.target.value })}
              aria-label={t('workflow.taskN', { n: index + 1 })}
              className={cn(itemInput, task.done && 'text-muted-foreground line-through')}
            />
            <Button
              variant="ghost"
              size="icon-xs"
              disabled={index === 0}
              aria-label={t('workflow.moveUp')}
              title={t('workflow.moveUp')}
              onClick={() => moveTask(task.id, -1)}
            >
              <ArrowUp />
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              disabled={index === tasks.length - 1}
              aria-label={t('workflow.moveDown')}
              title={t('workflow.moveDown')}
              onClick={() => moveTask(task.id, 1)}
            >
              <ArrowDown />
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t('workflow.delete')}
              title={t('workflow.delete')}
              onClick={() => removeTask(task.id)}
            >
              <X />
            </Button>
          </li>
        ))}
      </ol>
      <AddForm placeholder={t('workflow.addTask')} onAdd={addTask} />
    </div>
  )
}

/** Sağ paneldeki iş akışı: kalıcı kurallar ve sıralı, işaretlenebilir geçiş adımları. */
export function Workflow() {
  const { t } = useTranslation()

  return (
    <section className="space-y-3">
      <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {t('workflow.title')}
      </h2>
      <Tasks />
      <Rules />
    </section>
  )
}
