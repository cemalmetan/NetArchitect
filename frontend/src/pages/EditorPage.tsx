import { Background, ConnectionMode, Controls, Panel, ReactFlow } from '@xyflow/react'
import type { ReactFlowInstance } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { LogOut, Network, PanelLeft, PanelRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Catalog, MODEL_MIME } from '@/components/Catalog'
import { DeviceNodeView } from '@/components/DeviceNodeView'
import { Inspector } from '@/components/Inspector'
import { LinkEdgeView } from '@/components/LinkEdgeView'
import { TopBarActions } from '@/components/TopBarActions'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useAuth } from '@/stores/auth'
import { useTopology } from '@/stores/topology'
import { LINK_STYLES, LINK_TYPES } from '@/topology/types'
import type { DeviceModel, DeviceNode, LinkEdge } from '@/topology/types'

// Bileşen dışında tanımlı: her çizimde yeni nesne React Flow'u yeniden kurdurur.
const nodeTypes = { device: DeviceNodeView }
const edgeTypes = { link: LinkEdgeView }

function Legend() {
  const { t } = useTranslation()
  const vlans = useTopology((s) => s.vlans)

  return (
    <Panel
      position="top-right"
      className="hidden max-w-56 space-y-2 rounded-lg border bg-card/95 p-2.5 text-xs shadow-sm sm:block"
    >
      {vlans.length > 0 && (
        <div className="space-y-1">
          <div className="font-semibold">{t('vlan.title')}</div>
          {vlans.map((v) => (
            <div key={v.id} className="flex items-center gap-1.5">
              <span className="size-3 shrink-0 rounded-sm" style={{ background: v.color }} />
              <span className="font-mono font-semibold">{v.id}</span>
              <span className="truncate text-muted-foreground">{v.name}</span>
            </div>
          ))}
        </div>
      )}
      <div className="space-y-1">
        <div className="font-semibold">{t('link.legend')}</div>
        {LINK_TYPES.map((type) => (
          <div key={type} className="flex items-center gap-1.5">
            <svg width="28" height="8" aria-hidden="true">
              <line
                x1="0"
                y1="4"
                x2="28"
                y2="4"
                stroke={LINK_STYLES[type].stroke}
                strokeWidth={LINK_STYLES[type].width}
                strokeDasharray={LINK_STYLES[type].dash}
              />
            </svg>
            <span className="text-muted-foreground">{t(`link.${type}`)}</span>
          </div>
        ))}
      </div>
    </Panel>
  )
}

/** Örnek şemadaki "Uyulması gereken kurallar" kutusu; kural yoksa çizilmez. */
function RulesBox() {
  const { t } = useTranslation()
  const rules = useTopology((s) => s.rules)
  if (rules.length === 0) return null

  return (
    <Panel
      position="bottom-right"
      className="mb-6 hidden max-w-72 rounded-lg border border-destructive/60 bg-card/95 p-2.5 text-xs shadow-sm sm:block"
    >
      <div className="mb-1 font-semibold text-destructive">{t('workflow.rules')}</div>
      <ol className="list-decimal space-y-0.5 pl-4">
        {rules.map((rule) => (
          <li key={rule.id}>{rule.text}</li>
        ))}
      </ol>
    </Panel>
  )
}

export function EditorPage() {
  const { t } = useTranslation()
  const user = useAuth((s) => s.user)
  const clear = useAuth((s) => s.clear)

  const status = useTopology((s) => s.status)
  const saveState = useTopology((s) => s.saveState)
  const projectName = useTopology((s) => s.projectName)
  const nodes = useTopology((s) => s.nodes)
  const edges = useTopology((s) => s.edges)
  const store = useTopology.getState()

  const flow = useRef<ReactFlowInstance<DeviceNode, LinkEdge> | null>(null)
  const canvas = useRef<HTMLElement>(null)
  const [leftOpen, setLeftOpen] = useState(false)
  const [rightOpen, setRightOpen] = useState(false)

  useEffect(() => {
    void useTopology.getState().load(t('project.defaultName'))
  }, [t])

  async function logout() {
    try {
      await api.post('/auth/logout')
    } finally {
      useTopology.getState().reset()
      clear()
    }
  }

  function onDrop(event: DragEvent) {
    const id = Number(event.dataTransfer.getData(MODEL_MIME))
    const model = store.catalog.find((m) => m.id === id)
    if (!model || !flow.current) return
    event.preventDefault()
    store.addDevice(
      model,
      flow.current.screenToFlowPosition({ x: event.clientX, y: event.clientY }),
    )
  }

  // Tıklayarak ekleme (dokunmatik ekranlar için): ilk cihaz tuvalin ortasına, sonrakiler
  // üst üste binmesin diye en alttaki cihazın altına.
  function addAtCenter(model: DeviceModel) {
    const rect = canvas.current?.getBoundingClientRect()
    if (!rect || !flow.current) return
    const center = flow.current.screenToFlowPosition({
      x: rect.left + rect.width / 2 - 120,
      y: rect.top + rect.height / 3,
    })
    const lowest = nodes.reduce<DeviceNode | null>(
      (low, n) => (!low || n.position.y > low.position.y ? n : low),
      null,
    )
    store.addDevice(
      model,
      lowest
        ? { x: lowest.position.x, y: lowest.position.y + (lowest.measured?.height ?? 120) + 60 }
        : center,
    )
    setLeftOpen(false)
  }

  // Masaüstünde paneller sabit; mobilde düğmeyle açılan çekmece.
  const drawer =
    'absolute inset-y-0 z-20 w-72 max-w-[85vw] bg-sidebar p-3 text-sidebar-foreground shadow-lg md:static md:shadow-none'

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center gap-1 border-b px-2">
        <Button
          variant="ghost"
          size="icon-sm"
          className="md:hidden"
          aria-label={t('actions.toggleMenu')}
          onClick={() => {
            setLeftOpen((v) => !v)
            setRightOpen(false)
          }}
        >
          <PanelLeft />
        </Button>
        <Network className="size-5 shrink-0" />
        <span className="hidden font-semibold sm:inline">{t('app.name')}</span>
        <input
          value={projectName}
          onChange={(e) => store.setProjectName(e.target.value)}
          aria-label={t('project.name')}
          className="ml-2 w-28 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm hover:border-border focus-visible:border-border focus-visible:outline-none sm:max-w-64"
        />
        <span
          role="status"
          className={cn(
            'hidden text-xs whitespace-nowrap text-muted-foreground sm:inline',
            saveState === 'error' && 'text-destructive',
          )}
        >
          {status === 'ready' && t(`save.${saveState}`)}
        </span>
        <span className="ml-auto hidden text-sm text-muted-foreground lg:inline">{user?.name}</span>
        <TopBarActions />
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('actions.logout')}
          title={t('actions.logout')}
          onClick={() => void logout()}
        >
          <LogOut />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="md:hidden"
          aria-label={t('actions.togglePanel')}
          onClick={() => {
            setRightOpen((v) => !v)
            setLeftOpen(false)
          }}
        >
          <PanelRight />
        </Button>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <aside className={cn(drawer, 'left-0 border-r', leftOpen ? 'block' : 'hidden md:block')}>
          <Catalog onAdd={addAtCenter} />
        </aside>

        <main ref={canvas} className="relative min-w-0 flex-1">
          {status === 'error' ? (
            <p role="alert" className="p-6 text-sm text-destructive">
              {t('project.loadError')}
            </p>
          ) : (
            status === 'ready' && (
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                onNodesChange={store.onNodesChange}
                onEdgesChange={store.onEdgesChange}
                onConnect={store.connect}
                isValidConnection={store.canConnect}
                connectionMode={ConnectionMode.Loose}
                connectOnClick={false}
                onInit={(instance) => {
                  flow.current = instance
                }}
                onDragOver={(event) => {
                  event.preventDefault()
                  event.dataTransfer.dropEffect = 'copy'
                }}
                onDrop={onDrop}
                minZoom={0.2}
                fitView
                fitViewOptions={{ maxZoom: 1, padding: 0.2 }}
              >
                <Background />
                <Controls />
                <Legend />
                <RulesBox />
                {nodes.length === 0 && (
                  <Panel position="top-center" className="text-sm text-muted-foreground">
                    {t('project.empty')}
                  </Panel>
                )}
              </ReactFlow>
            )
          )}
        </main>

        <aside
          className={cn(
            drawer,
            'right-0 overflow-y-auto border-l',
            rightOpen ? 'block' : 'hidden md:block',
          )}
        >
          <Inspector />
        </aside>
      </div>
    </div>
  )
}
