import { Background, ConnectionMode, ControlButton, Controls, Panel, ReactFlow } from '@xyflow/react'
import type { FinalConnectionState, ReactFlowInstance, XYPosition } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  Activity,
  BookOpen,
  ListChecks,
  LogOut,
  MonitorSmartphone,
  Network,
  PanelLeft,
  PanelRight,
  Pencil,
  Printer,
  Tags,
  UserRound,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Catalog, MODEL_MIME } from '@/components/Catalog'
import { CatalogDialog } from '@/components/CatalogDialog'
import { ClientTable } from '@/components/ClientTable'
import { DeviceDialog } from '@/components/DeviceDialog'
import { ModelDialog } from '@/components/ModelDialog'
import { ExportDialog } from '@/components/ExportDialog'
import { ItemDialog } from '@/components/ItemDialog'
import { DeviceNodeView } from '@/components/DeviceNodeView'
import { Inspector } from '@/components/Inspector'
import { LinkEdgeView } from '@/components/LinkEdgeView'
import { LocationNodeView } from '@/components/LocationNodeView'
import { Locations } from '@/components/Locations'
import { Modal } from '@/components/Modal'
import { ProfileDialog } from '@/components/ProfileDialog'
import { ProjectBar } from '@/components/ProjectBar'
import { TopBarActions } from '@/components/TopBarActions'
import { VlanDialog } from '@/components/VlanDialog'
import { Rules, Tasks } from '@/components/Workflow'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useAuth } from '@/stores/auth'
import { DEVICE_Z, useTopology } from '@/stores/topology'
import { useUi } from '@/stores/ui'
import { LINK_STYLES, LINK_TYPES } from '@/topology/types'
import type { CanvasNode, DeviceModel, DeviceNode, LinkEdge, LocationNode } from '@/topology/types'

// Defined outside the component: a new object on every render makes React Flow rebuild itself.
const nodeTypes = { device: DeviceNodeView, location: LocationNodeView }
const edgeTypes = { link: LinkEdgeView }

const LOCATION_FALLBACK = { width: 480, height: 320 }

function sizeOf(location: LocationNode) {
  return {
    width: location.width ?? location.measured?.width ?? LOCATION_FALLBACK.width,
    height: location.height ?? location.measured?.height ?? LOCATION_FALLBACK.height,
  }
}

/** The location frame that contains the given canvas point. */
function locationAt(locations: LocationNode[], point: XYPosition): LocationNode | undefined {
  return locations.find((l) => {
    const { width, height } = sizeOf(l)
    return (
      point.x >= l.position.x &&
      point.x <= l.position.x + width &&
      point.y >= l.position.y &&
      point.y <= l.position.y + height
    )
  })
}

function Legend() {
  const { t } = useTranslation()
  const vlans = useTopology((s) => s.vlans)

  return (
    <Panel
      position="top-right"
      className="hidden max-w-56 space-y-2 rounded-lg border bg-card/95 p-2.5 text-xs shadow-sm sm:block"
    >
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 font-semibold">
          {t('vlan.title')}
          <button
            type="button"
            onClick={() => useUi.getState().open({ type: 'vlans' })}
            aria-label={t('vlan.edit')}
            title={t('vlan.edit')}
            className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          >
            <Pencil className="size-3" />
          </button>
        </div>
        {vlans.length === 0 && <div className="text-muted-foreground">{t('vlan.none')}</div>}
      </div>
      {vlans.length > 0 && (
        <div className="space-y-1">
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

/** The open window (VLAN list, workflow or device details). */
function Dialogs({ onLogout }: { onLogout: () => void }) {
  const { t } = useTranslation()
  const dialog = useUi((s) => s.dialog)
  const close = useUi((s) => s.close)

  if (dialog?.type === 'vlans') return <VlanDialog onClose={close} />
  if (dialog?.type === 'device') return <DeviceDialog nodeId={dialog.nodeId} onClose={close} />
  if (dialog?.type === 'model') return <ModelDialog nodeId={dialog.nodeId} onClose={close} />
  if (dialog?.type === 'export') return <ExportDialog onClose={close} />
  if (dialog?.type === 'profile') return <ProfileDialog onClose={close} onLogout={onLogout} />
  if (dialog?.type === 'catalog') return <CatalogDialog kind={dialog.kind} onClose={close} />
  if (dialog?.type === 'clients') return <ClientTable locationId={dialog.locationId} onClose={close} />
  if (dialog?.type === 'item') {
    const back = dialog.back
    return (
      <ItemDialog
        itemId={dialog.itemId}
        onClose={() => (back ? useUi.getState().open(back) : close())}
      />
    )
  }
  if (dialog?.type === 'workflow') {
    return (
      <Modal title={t('workflow.title')} onClose={close} className="max-w-3xl">
        <div className="grid gap-6 sm:grid-cols-2">
          <Tasks />
          <Rules />
        </div>
      </Modal>
    )
  }
  return null
}

/** The "Rules to follow" box in the sample diagram; not drawn when there are no rules. */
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
  // When the project changes, the canvas is rebuilt from scratch; the view is fitted to the new project.
  const projectId = useTopology((s) => s.projectId)
  const locations = useTopology((s) => s.locations)
  const nodes = useTopology((s) => s.nodes)
  const edges = useTopology((s) => s.edges)
  const store = useTopology.getState()

  // React Flow wants parent nodes before their children: frames first.
  // Layers: frames at the bottom (0), links 1, boxes 10 (see stores/topology.ts).
  const lockedIds = useMemo(
    () => new Set(locations.filter((l) => l.data.locked).map((l) => l.id)),
    [locations],
  )
  const canvasNodes = useMemo<CanvasNode[]>(
    () => [
      ...locations.map((l) => ({ ...l, zIndex: 0, draggable: !l.data.locked })),
      ...nodes.map((n) => {
        // A box in a locked location stays inside the frame and cannot enlarge it.
        const locked = n.parentId && lockedIds.has(n.parentId)
        return locked
          ? { ...n, zIndex: DEVICE_Z, extent: 'parent' as const, expandParent: false }
          : { ...n, zIndex: DEVICE_Z }
      }),
    ],
    [locations, nodes, lockedIds],
  )

  const flow = useRef<ReactFlowInstance<CanvasNode, LinkEdge> | null>(null)
  const canvas = useRef<HTMLElement>(null)
  const [leftOpen, setLeftOpen] = useState(false)
  const [rightOpen, setRightOpen] = useState(false)
  const [leftTab, setLeftTab] = useState<'locations' | 'catalog'>('locations')
  // The reason a connection could not be made; disappears by itself after a few seconds.
  const notice = useUi((s) => s.notice)
  const flowOn = useUi((s) => s.flow)
  const toggleFlow = useUi((s) => s.toggleFlow)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => useUi.getState().clearNotice(), 8000)
    return () => clearTimeout(timer)
  }, [notice])

  // A connection dropped on a port but not made: state the reason instead of silently ignoring it.
  function onConnectEnd(_event: unknown, connection: FinalConnectionState) {
    const from = connection.fromHandle
    const to = connection.toHandle
    if (connection.isValid || !from?.id || !to?.id) return
    const block = store.whyNot(from.nodeId, from.id, to.nodeId, to.id)
    if (!block) return
    useUi.getState().notify(
      block.reason === 'same'
        ? { key: 'link.blocked.same', tone: 'error' }
        : {
            key: `link.blocked.${block.reason}`,
            tone: 'error',
            params: { device: block.device, port: block.port, by: block.by },
          },
    )
  }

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

  function canvasCenter(): XYPosition | null {
    const rect = canvas.current?.getBoundingClientRect()
    if (!rect || !flow.current) return null
    return flow.current.screenToFlowPosition({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 3,
    })
  }

  function onDrop(event: DragEvent) {
    const id = Number(event.dataTransfer.getData(MODEL_MIME))
    const model = store.catalog.find((m) => m.id === id)
    if (!model || !flow.current) return
    event.preventDefault()
    const point = flow.current.screenToFlowPosition({ x: event.clientX, y: event.clientY })
    // A device dropped onto a location frame belongs to that location.
    store.addDevice(model, point, locationAt(locations, point)?.id ?? null)
  }

  // Adding by click (for touch screens): the first device goes to the canvas centre, the following ones
  // below the lowest free device so they do not overlap.
  function addAtCenter(model: DeviceModel) {
    const center = canvasCenter()
    if (!center) return
    const lowest = nodes
      .filter((n) => !n.parentId)
      .reduce<DeviceNode | null>((low, n) => (!low || n.position.y > low.position.y ? n : low), null)
    store.addDevice(
      model,
      lowest
        ? { x: lowest.position.x, y: lowest.position.y + (lowest.measured?.height ?? 120) + 60 }
        : { x: center.x - 120, y: center.y },
    )
    setLeftOpen(false)
  }

  // New location: in the centre if the canvas is empty, otherwise next to the rightmost frame or box.
  function addLocation(name: string) {
    const center = canvasCenter()
    if (!center) return
    // Everything already on the canvas: frames and boxes without a location.
    const occupied = [
      ...locations.map((l) => ({ ...l.position, width: sizeOf(l).width })),
      ...nodes
        .filter((n) => !n.parentId)
        .map((n) => ({ ...n.position, width: n.measured?.width ?? 220 })),
    ]
    const position = occupied.length
      ? {
          x: Math.max(...occupied.map((o) => o.x + o.width)) + 60,
          y: Math.min(...occupied.map((o) => o.y)),
        }
      : { x: center.x - LOCATION_FALLBACK.width / 2, y: center.y - 80 }
    store.addLocation(name, position)
  }

  // A free device dragged and dropped onto a frame joins that location.
  // (To remove it from a location, use the "Location" selection in the right panel.)
  function onNodeDragStop(_event: unknown, node: CanvasNode) {
    if (node.type !== 'device' || node.parentId) return
    const center = {
      x: node.position.x + (node.measured?.width ?? 0) / 2,
      y: node.position.y + (node.measured?.height ?? 0) / 2,
    }
    const target = locationAt(locations, center)
    if (target) store.reparent(node.id, target.id, true)
  }

  // On desktop the panels are fixed; on mobile they are a drawer opened with a button.
  const drawer =
    'absolute inset-y-0 z-20 w-72 max-w-[85vw] bg-sidebar p-3 text-sidebar-foreground shadow-lg md:static md:shadow-none'

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-0.5 border-b px-1.5 py-1 sm:flex-nowrap sm:gap-1 sm:px-2 sm:py-0">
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
        <ProjectBar />
        <span
          role="status"
          className={cn(
            'hidden text-xs whitespace-nowrap text-muted-foreground sm:inline',
            saveState === 'error' && 'text-destructive',
          )}
        >
          {status === 'ready' && t(`save.${saveState}`)}
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          title={t('vlan.title')}
          aria-label={t('vlan.title')}
          onClick={() => useUi.getState().open({ type: 'vlans' })}
        >
          <Tags />
          <span className="hidden xl:inline">{t('vlan.title')}</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          title={t('clients.title')}
          aria-label={t('clients.title')}
          onClick={() => useUi.getState().open({ type: 'clients' })}
        >
          <MonitorSmartphone />
          <span className="hidden xl:inline">{t('clients.short')}</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="hidden sm:inline-flex"
          title={t('catalog.title')}
          aria-label={t('catalog.title')}
          onClick={() => useUi.getState().open({ type: 'catalog' })}
        >
          <BookOpen />
          <span className="hidden xl:inline">{t('catalog.short')}</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          title={t('workflow.title')}
          aria-label={t('workflow.title')}
          onClick={() => useUi.getState().open({ type: 'workflow' })}
        >
          <ListChecks />
          <span className="hidden xl:inline">{t('workflow.title')}</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          title={t('export.title')}
          aria-label={t('export.title')}
          onClick={() => useUi.getState().open({ type: 'export' })}
        >
          <Printer />
          <span className="hidden xl:inline">{t('export.short')}</span>
        </Button>
        {/* Right to left: sign out, user (profile and company), language, theme. */}
        <TopBarActions />
        <Button
          variant="ghost"
          size="sm"
          className="max-w-48 px-1.5 text-muted-foreground lg:px-2.5"
          title={t('profile.title')}
          aria-label={t('profile.title')}
          onClick={() => useUi.getState().open({ type: 'profile' })}
        >
          <UserRound />
          <span className="hidden truncate lg:inline">{user?.name}</span>
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="hidden sm:inline-flex"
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
        <aside
          className={cn(
            drawer,
            'left-0 flex-col gap-2 border-r',
            leftOpen ? 'flex' : 'hidden md:flex',
          )}
        >
          <div className="grid grid-cols-2 gap-1" role="tablist">
            {(['locations', 'catalog'] as const).map((tab) => (
              <Button
                key={tab}
                role="tab"
                aria-selected={leftTab === tab}
                size="sm"
                variant={leftTab === tab ? 'default' : 'outline'}
                onClick={() => setLeftTab(tab)}
              >
                {t(`tabs.${tab}`)}
              </Button>
            ))}
          </div>
          <div className="min-h-0 flex-1">
            {leftTab === 'locations' ? (
              <Locations onAddLocation={addLocation} />
            ) : (
              <Catalog onAdd={addAtCenter} />
            )}
          </div>
        </aside>

        <main
          ref={canvas}
          className="relative min-w-0 flex-1"
          onDragOver={(event) => {
            event.preventDefault()
            event.dataTransfer.dropEffect = 'copy'
          }}
          onDrop={onDrop}
        >
          {status === 'error' ? (
            <p role="alert" className="p-6 text-sm text-destructive">
              {t('project.loadError')}
            </p>
          ) : (
            status === 'ready' && (
              <ReactFlow
                key={projectId}
                nodes={canvasNodes}
                edges={edges}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                onNodesChange={store.onNodesChange}
                onEdgesChange={store.onEdgesChange}
                onConnect={store.connect}
                isValidConnection={store.canConnect}
                onConnectEnd={onConnectEnd}
                onNodeDragStop={onNodeDragStop}
                connectionMode={ConnectionMode.Loose}
                // Let the layer order come only from zIndex values; a selected box or a box inside
                // a frame must not raise links by itself.
                zIndexMode="manual"
                connectOnClick={false}
                onInit={(instance) => {
                  flow.current = instance
                }}
                minZoom={0.2}
                fitView
                fitViewOptions={{ maxZoom: 1, padding: 0.2 }}
              >
                <Background />
                <Controls>
                  {/* Turns the data-flow animation on links on / off. */}
                  <ControlButton
                    onClick={toggleFlow}
                    title={t(flowOn ? 'link.flowOff' : 'link.flowOn')}
                    aria-label={t(flowOn ? 'link.flowOff' : 'link.flowOn')}
                    aria-pressed={flowOn}
                    className={flowOn ? 'text-primary' : 'opacity-60'}
                  >
                    <Activity />
                  </ControlButton>
                </Controls>
                <Legend />
                <RulesBox />
                {notice && (
                  <Panel
                    position="top-center"
                    className={cn(
                      'max-w-md rounded-lg border bg-card px-3 py-2 text-sm shadow-md',
                      notice.tone === 'error' ? 'border-destructive text-destructive' : 'border-ring',
                    )}
                  >
                    <div role={notice.tone === 'error' ? 'alert' : 'status'}>
                      {t(notice.key, notice.params ?? {})}
                    </div>
                  </Panel>
                )}
                {canvasNodes.length === 0 && (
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
      <Dialogs onLogout={() => void logout()} />
    </div>
  )
}
