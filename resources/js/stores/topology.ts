import type { Connection, OnEdgesChange, OnNodesChange, XYPosition } from '@xyflow/react'
import { create } from 'zustand'
import { api } from '@/lib/api'
import { expandPorts, newId } from '@/topology/types'
import type {
  DeviceData,
  DeviceModel,
  DeviceNode,
  LinkData,
  LinkEdge,
  Port,
  ProjectDoc,
  Rule,
  Task,
  Vlan,
} from '@/topology/types'

interface ProjectResponse {
  id: number
  name: string
  data: ProjectDoc
}

interface PortSelection {
  nodeId: string
  portIds: string[]
}

interface TopologyState {
  status: 'idle' | 'loading' | 'ready' | 'error'
  saveState: 'saved' | 'dirty' | 'saving' | 'error'
  projectId: number | null
  projectName: string
  vlans: Vlan[]
  nodes: DeviceNode[]
  edges: LinkEdge[]
  rules: Rule[]
  tasks: Task[]
  catalog: DeviceModel[]
  selectedPorts: PortSelection | null

  load: (defaultName: string) => Promise<void>
  reset: () => void
  setProjectName: (name: string) => void
  onNodesChange: OnNodesChange<DeviceNode>
  onEdgesChange: OnEdgesChange<LinkEdge>
  canConnect: (connection: Connection | LinkEdge) => boolean
  connect: (connection: Connection) => void
  addDevice: (model: DeviceModel, position: XYPosition) => void
  updateDevice: (nodeId: string, patch: Partial<DeviceData>) => void
  updatePorts: (nodeId: string, portIds: string[], patch: Partial<Port>) => void
  updateEdge: (edgeId: string, patch: Partial<LinkData>) => void
  removeSelected: () => void
  selectPort: (nodeId: string, portId: string, additive: boolean) => void
  saveVlan: (vlan: Vlan) => void
  removeVlan: (id: number) => void
  addRule: (text: string) => void
  updateRule: (id: string, text: string) => void
  removeRule: (id: string) => void
  addTask: (text: string) => void
  updateTask: (id: string, patch: Partial<Omit<Task, 'id'>>) => void
  removeTask: (id: string) => void
  /** Adımı bir sıra yukarı (-1) ya da aşağı (+1) taşır. */
  moveTask: (id: string, direction: -1 | 1) => void
}

const EMPTY = {
  status: 'idle' as const,
  saveState: 'saved' as const,
  projectId: null,
  projectName: '',
  vlans: [],
  nodes: [],
  edges: [],
  rules: [],
  tasks: [],
  catalog: [],
  selectedPorts: null,
}

const NAME_PREFIX: Record<DeviceData['kind'], string> = {
  firewall: 'FW',
  router: 'RT',
  modem: 'MDM',
  switch: 'SW',
  ap: 'AP',
  camera: 'CAM',
  phone: 'TEL',
}

function portKey(nodeId: string, portId: string | null | undefined) {
  return `${nodeId}/${portId ?? ''}`
}

export const useTopology = create<TopologyState>((set, get) => ({
  ...EMPTY,

  load: async (defaultName) => {
    if (get().status === 'loading' || get().status === 'ready') return
    set({ status: 'loading' })
    try {
      const [projects, catalog] = await Promise.all([
        api.get<{ id: number }[]>('/projects'),
        api.get<DeviceModel[]>('/device-models'),
      ])
      const { data: project } = projects.data.length
        ? await api.get<ProjectResponse>(`/projects/${projects.data[0].id}`)
        : await api.post<ProjectResponse>('/projects', { name: defaultName })

      const doc = {
        vlans: project.data.vlans ?? [],
        nodes: project.data.nodes ?? [],
        edges: project.data.edges ?? [],
        rules: project.data.rules ?? [],
        tasks: project.data.tasks ?? [],
      }
      lastSaved = serialize({ projectName: project.name, ...doc })
      set({
        ...doc,
        status: 'ready',
        saveState: 'saved',
        projectId: project.id,
        projectName: project.name,
        catalog: catalog.data,
      })
    } catch {
      set({ status: 'error' })
    }
  },

  reset: () => {
    lastSaved = ''
    set(EMPTY)
  },

  setProjectName: (projectName) => set({ projectName }),

  onNodesChange: (changes) =>
    set((state) => {
      const nodes = changes.applyTo(state.nodes)
      const selection = state.selectedPorts
      // Port seçimi yalnızca sahibi olan düğüm seçiliyken geçerlidir.
      const keep = selection && nodes.some((n) => n.id === selection.nodeId && n.selected)
      return { nodes, selectedPorts: keep ? selection : null }
    }),

  onEdgesChange: (changes) => set((state) => ({ edges: changes.applyTo(state.edges) })),

  // Fiziksel kural: bir porta tek kablo takılır ve cihaz kendine bağlanmaz.
  canConnect: ({ source, target, sourceHandle, targetHandle }) => {
    if (source === target || !sourceHandle || !targetHandle) return false
    const used = new Set(
      get().edges.flatMap((e) => [
        portKey(e.source, e.sourceHandle),
        portKey(e.target, e.targetHandle),
      ]),
    )
    return !used.has(portKey(source, sourceHandle)) && !used.has(portKey(target, targetHandle))
  },

  connect: (connection) => {
    if (!get().canConnect(connection)) return
    const edge: LinkEdge = {
      id: `e${newId()}`,
      type: 'link',
      source: connection.source,
      target: connection.target,
      sourceHandle: connection.sourceHandle,
      targetHandle: connection.targetHandle,
      data: { linkType: 'primary', label: '' },
    }
    set((state) => ({ edges: [...state.edges, edge] }))
  },

  addDevice: (model, position) =>
    set((state) => {
      const prefix = NAME_PREFIX[model.kind]
      const taken = new Set(state.nodes.map((n) => n.data.name))
      let n = 1
      while (taken.has(`${prefix}-${String(n).padStart(2, '0')}`)) n++

      const node: DeviceNode = {
        id: `n${newId()}`,
        type: 'device',
        position,
        selected: true,
        data: {
          kind: model.kind,
          name: `${prefix}-${String(n).padStart(2, '0')}`,
          vendor: model.vendor,
          model: model.model,
          ip: '',
          note: '',
          ports: expandPorts(model.ports),
        },
      }
      return {
        nodes: [...state.nodes.map((x) => ({ ...x, selected: false })), node],
        edges: state.edges.map((e) => ({ ...e, selected: false })),
        selectedPorts: null,
      }
    }),

  updateDevice: (nodeId, patch) =>
    set((state) => ({
      nodes: state.nodes.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n)),
    })),

  updatePorts: (nodeId, portIds, patch) =>
    set((state) => ({
      nodes: state.nodes.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              data: {
                ...n.data,
                ports: n.data.ports.map((p) => (portIds.includes(p.id) ? { ...p, ...patch } : p)),
              },
            }
          : n,
      ),
    })),

  updateEdge: (edgeId, patch) =>
    set((state) => ({
      edges: state.edges.map((e) =>
        e.id === edgeId ? { ...e, data: { linkType: 'primary', label: '', ...e.data, ...patch } } : e,
      ),
    })),

  removeSelected: () =>
    set((state) => {
      const gone = new Set(state.nodes.filter((n) => n.selected).map((n) => n.id))
      return {
        nodes: state.nodes.filter((n) => !gone.has(n.id)),
        edges: state.edges.filter(
          (e) => !e.selected && !gone.has(e.source) && !gone.has(e.target),
        ),
        selectedPorts: null,
      }
    }),

  selectPort: (nodeId, portId, additive) =>
    set((state) => {
      const current = state.selectedPorts?.nodeId === nodeId ? state.selectedPorts.portIds : []
      const portIds = !additive
        ? [portId]
        : current.includes(portId)
          ? current.filter((id) => id !== portId)
          : [...current, portId]
      return {
        selectedPorts: portIds.length ? { nodeId, portIds } : null,
        nodes: state.nodes.map((n) => ({ ...n, selected: n.id === nodeId })),
        edges: state.edges.map((e) => ({ ...e, selected: false })),
      }
    }),

  saveVlan: (vlan) =>
    set((state) => ({
      vlans: [...state.vlans.filter((v) => v.id !== vlan.id), vlan].sort((a, b) => a.id - b.id),
    })),

  removeVlan: (id) =>
    set((state) => ({
      vlans: state.vlans.filter((v) => v.id !== id),
      nodes: state.nodes.map((n) => ({
        ...n,
        data: {
          ...n.data,
          ports: n.data.ports.map((p) =>
            p.vlans.includes(id) ? { ...p, vlans: p.vlans.filter((v) => v !== id) } : p,
          ),
        },
      })),
    })),

  addRule: (text) => set((state) => ({ rules: [...state.rules, { id: `r${newId()}`, text }] })),

  updateRule: (id, text) =>
    set((state) => ({ rules: state.rules.map((r) => (r.id === id ? { ...r, text } : r)) })),

  removeRule: (id) => set((state) => ({ rules: state.rules.filter((r) => r.id !== id) })),

  addTask: (text) =>
    set((state) => ({ tasks: [...state.tasks, { id: `t${newId()}`, text, done: false }] })),

  updateTask: (id, patch) =>
    set((state) => ({ tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),

  removeTask: (id) => set((state) => ({ tasks: state.tasks.filter((t) => t.id !== id) })),

  moveTask: (id, direction) =>
    set((state) => {
      const from = state.tasks.findIndex((t) => t.id === id)
      const to = from + direction
      if (from < 0 || to < 0 || to >= state.tasks.length) return state
      const tasks = [...state.tasks]
      ;[tasks[from], tasks[to]] = [tasks[to], tasks[from]]
      return { tasks }
    }),
}))

// ---- Otomatik kayıt -------------------------------------------------------

/** Yalnızca kalıcı alanlar; seçim ve ölçüm gibi geçici React Flow durumu kaydı tetiklemez. */
function serialize(
  state: Pick<TopologyState, 'projectName' | 'vlans' | 'nodes' | 'edges' | 'rules' | 'tasks'>,
) {
  return JSON.stringify({
    name: state.projectName,
    data: {
      vlans: state.vlans,
      nodes: state.nodes.map(({ id, type, position, data }) => ({ id, type, position, data })),
      edges: state.edges.map(({ id, type, source, target, sourceHandle, targetHandle, data }) => ({
        id,
        type,
        source,
        target,
        sourceHandle,
        targetHandle,
        data,
      })),
      rules: state.rules,
      tasks: state.tasks,
    },
  })
}

let lastSaved = ''
let timer: ReturnType<typeof setTimeout> | undefined

async function flush() {
  const state = useTopology.getState()
  if (state.status !== 'ready' || state.projectId === null) return
  const snapshot = serialize(state)
  if (snapshot === lastSaved) return

  useTopology.setState({ saveState: 'saving' })
  try {
    await api.put(`/projects/${state.projectId}`, JSON.parse(snapshot))
    lastSaved = snapshot
    // Kayıt sürerken yeni değişiklik geldiyse zamanlayıcı onu ayrıca kaydedecek.
    if (serialize(useTopology.getState()) === snapshot) useTopology.setState({ saveState: 'saved' })
  } catch {
    useTopology.setState({ saveState: 'error' })
  }
}

useTopology.subscribe((state, previous) => {
  if (state.status !== 'ready') return
  if (
    state.nodes === previous.nodes &&
    state.edges === previous.edges &&
    state.vlans === previous.vlans &&
    state.rules === previous.rules &&
    state.tasks === previous.tasks &&
    state.projectName === previous.projectName
  ) {
    return
  }
  if (serialize(state) === lastSaved) return
  if (state.saveState !== 'dirty') useTopology.setState({ saveState: 'dirty' })
  clearTimeout(timer)
  timer = setTimeout(() => void flush(), 700)
})
