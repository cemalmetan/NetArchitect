import {
  Background,
  Controls,
  ReactFlow,
  addEdge,
  useEdgesState,
  useNodesState,
} from '@xyflow/react'
import type { Connection, Edge, Node } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  Camera,
  LogOut,
  Network,
  PanelLeft,
  PanelRight,
  Phone,
  Router,
  Shield,
  Tags,
  Wifi,
} from 'lucide-react'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TopBarActions } from '@/components/TopBarActions'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useAuth } from '@/stores/auth'

// Kurulumun çalıştığını göstermek için yer tutucu düğümler; gerçek cihaz düğümleri sonraki aşamada.
const initialNodes: Node[] = [
  { id: 'fw', position: { x: 160, y: 40 }, data: { label: 'FWALL-01' } },
  { id: 'core', position: { x: 160, y: 180 }, data: { label: 'MD01-CORE' } },
]
const initialEdges: Edge[] = [{ id: 'fw-core', source: 'fw', target: 'core', type: 'smoothstep' }]

const palette = [
  { key: 'firewall', icon: Shield },
  { key: 'router', icon: Router },
  { key: 'switch', icon: Network },
  { key: 'ap', icon: Wifi },
  { key: 'camera', icon: Camera },
  { key: 'phone', icon: Phone },
] as const

export function EditorPage() {
  const { t } = useTranslation()
  const user = useAuth((s) => s.user)
  const clear = useAuth((s) => s.clear)
  const [nodes, , onNodesChange] = useNodesState(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges)
  const [selected, setSelected] = useState<Node | null>(null)
  const [leftOpen, setLeftOpen] = useState(false)
  const [rightOpen, setRightOpen] = useState(false)

  const onConnect = useCallback(
    (connection: Connection) =>
      setEdges((current) => addEdge({ ...connection, type: 'smoothstep' }, current)),
    [setEdges],
  )

  async function logout() {
    try {
      await api.post('/auth/logout')
    } finally {
      clear()
    }
  }

  // Masaüstünde paneller sabit; mobilde düğmeyle açılan çekmece.
  const drawer = 'absolute inset-y-0 z-20 w-64 bg-sidebar text-sidebar-foreground md:static'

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
        <Network className="size-5" />
        <span className="font-semibold">{t('app.name')}</span>
        <span className="ml-auto hidden text-sm text-muted-foreground sm:inline">{user?.name}</span>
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
        <aside
          className={cn(drawer, 'left-0 border-r p-3', leftOpen ? 'block' : 'hidden md:block')}
        >
          <h2 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {t('menu.title')}
          </h2>
          <ul className="space-y-1">
            {palette.map(({ key, icon: Icon }) => (
              <li
                key={key}
                title={t('menu.soon')}
                className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm opacity-60"
              >
                <Icon className="size-4" />
                {t(`menu.${key}`)}
              </li>
            ))}
          </ul>
          <h2 className="mt-4 mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {t('menu.vlans')}
          </h2>
          <div
            title={t('menu.soon')}
            className="flex items-center gap-2 px-2 py-1.5 text-sm opacity-60"
          >
            <Tags className="size-4" />
            {t('menu.soon')}
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onSelectionChange={({ nodes: picked }) => setSelected(picked[0] ?? null)}
            fitView
            fitViewOptions={{ maxZoom: 1 }}
          >
            <Background />
            <Controls />
          </ReactFlow>
        </main>

        <aside
          className={cn(drawer, 'right-0 border-l p-3', rightOpen ? 'block' : 'hidden md:block')}
        >
          <h2 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {t('panel.title')}
          </h2>
          {selected ? (
            <dl className="text-sm">
              <dt className="text-muted-foreground">{t('panel.name')}</dt>
              <dd className="font-medium">{String(selected.data.label)}</dd>
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">{t('panel.empty')}</p>
          )}
          <h2 className="mt-4 mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {t('panel.workflow')}
          </h2>
          <p className="text-sm text-muted-foreground">{t('menu.soon')}</p>
        </aside>
      </div>
    </div>
  )
}
