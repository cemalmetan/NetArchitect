import type { Connection, OnEdgesChange, OnNodesChange, XYPosition } from '@xyflow/react'
import { create } from 'zustand'
import { api } from '@/lib/api'
import { useUi } from '@/stores/ui'
import {
  DEFAULT_PORTS,
  GROUP_PREFIX,
  buildPorts,
  expandPorts,
  groupKind,
  isNodeGroup,
  newId,
  planSwitches,
  renumberSwitchSfps,
} from '@/topology/types'
import { copySelection, pasteClip, type Clip } from '@/topology/clipboard'
import { History } from '@/topology/history'
import { planModelChange } from '@/topology/modelChange'
import type {
  CanvasNode,
  DeviceData,
  Brand,
  DeviceModel,
  DeviceNode,
  InventoryItem,
  ItemGroup,
  LinkData,
  LinkEdge,
  LocationData,
  LocationNode,
  Port,
  PortCounts,
  PortSpeed,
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

/** Why a connection cannot be made. */
export type ConnectBlock =
  | { reason: 'same' }
  /** A client device is registered on the port (item) or another link is attached (link). */
  | { reason: 'item' | 'link'; device: string; port: string; by: string }

interface PortSelection {
  nodeId: string
  portIds: string[]
}

export interface TopologyState {
  status: 'idle' | 'loading' | 'ready' | 'error'
  saveState: 'saved' | 'dirty' | 'saving' | 'error'
  projectId: number | null
  projectName: string
  vlans: Vlan[]
  /** Location frames. Passed to React Flow before devices (parents must come first). */
  locations: LocationNode[]
  nodes: DeviceNode[]
  edges: LinkEdge[]
  /** End devices in locations; not boxes on the canvas but records assigned to a switch port. */
  items: InventoryItem[]
  rules: Rule[]
  tasks: Task[]
  catalog: DeviceModel[]
  /** Brands (logo and web address); linked to products by name. */
  brands: Brand[]
  selectedPorts: PortSelection | null
  selectedItemId: string | null
  /** The location open in the left panel. */
  activeLocationId: string | null

  /** Undo / redo of document changes (see the history section at the end of this file). */
  canUndo: boolean
  canRedo: boolean
  undo: () => void
  redo: () => void
  /** Copy / paste / duplicate the selected devices and locations; each returns how many were affected. */
  copy: () => number
  paste: () => number
  duplicate: () => number
  load: (defaultName: string) => Promise<void>
  reset: () => void
  setProjectName: (name: string) => void
  onNodesChange: OnNodesChange<CanvasNode>
  onEdgesChange: OnEdgesChange<LinkEdge>
  canConnect: (connection: Connection | LinkEdge) => boolean
  /** Returns why a connection cannot be made (to show the user); null if it can. */
  whyNot: (nodeA: string, portA: string, nodeB: string, portB: string) => ConnectBlock | null
  connect: (connection: Connection) => void
  addDevice: (model: DeviceModel, position: XYPosition, locationId?: string | null) => void
  updateDevice: (nodeId: string, patch: Partial<DeviceData>) => void
  /**
   * Moves the device to another catalog model: brand, model, type and (if `ports` is true) ports.
   * Matching ports keep their settings, links and end devices; links on ports with no
   * counterpart are removed and their end devices are taken off the port (see topology/modelChange.ts).
   */
  changeModel: (nodeId: string, product: DeviceModel, ports: boolean) => void
  /**
   * Moves the device into a location or (null) out of it. If `keepPosition` is true its
   * on-screen position is kept (drag and drop); otherwise it is placed inside the target frame.
   */
  reparent: (nodeId: string, locationId: string | null, keepPosition?: boolean) => void
  updatePorts: (nodeId: string, portIds: string[], patch: Partial<Port>) => void
  updateEdge: (edgeId: string, patch: Partial<LinkData>) => void
  removeSelected: () => void
  selectPort: (nodeId: string, portId: string, additive: boolean) => void
  saveVlan: (vlan: Vlan) => void
  removeVlan: (id: number) => void

  addLocation: (name: string, position: XYPosition) => void
  updateLocation: (id: string, patch: Partial<LocationData>) => void
  removeLocation: (id: string) => void
  setActiveLocation: (id: string | null) => void
  /**
   * Adds devices to a location. With `ports`, each becomes a canvas box with that many LAN/WAN ports;
   * without it (and unless the group is always a box) it becomes a list record to assign to a switch port.
   */
  addInventory: (
    locationId: string,
    group: ItemGroup,
    name: string,
    count: number,
    ports?: (PortCounts & { model?: string }) | null,
    /** VLAN of the added devices; the port they are assigned to becomes access in this VLAN. */
    vlan?: number | null,
    /** Catalog product picked: brand / model come from it; a box gets the product's port layout. */
    product?: DeviceModel | null,
  ) => void
  /** Saves a catalog product (updates if id is set). `shared`: add the new product to the main list (admin). */
  saveProduct: (product: Omit<DeviceModel, 'id' | 'user_id'> & { id?: number }, shared: boolean) => Promise<DeviceModel>
  removeProduct: (id: number) => Promise<void>
  /** Saves a brand (updates if id is set); admin only. */
  saveBrand: (brand: Omit<Brand, 'id'> & { id?: number }) => Promise<Brand>
  removeBrand: (id: number) => Promise<void>
  /** Adds a LAN, WAN or SFP port (with its speed) to a device after the fact. */
  addPort: (nodeId: string, kind: 'rj45' | 'wan' | 'sfp', speed?: PortSpeed) => void
  /**
   * Picks the other end of a port (the list equivalent of dragging a link). The existing link on the port
   * is removed; if `target` is null it is only removed.
   */
  connectPorts: (
    nodeId: string,
    portId: string,
    target: { nodeId: string; portId: string } | null,
  ) => void
  /** Deletes ports with no cable or device attached; attached ones stay in place. */
  removePorts: (nodeId: string, portIds: string[]) => void

  /** The user's projects (the picker in the top bar). */
  projects: { id: number; name: string }[]
  openProject: (id: number) => Promise<void>
  /** Creates and opens a new project; `vlans` is the list of VLANs to add to the project from the start. */
  createProject: (name: string, vlans?: Vlan[]) => Promise<void>
  /** Creates and opens a new project from a project document in a backup file; the open project is unchanged. */
  importProject: (name: string, data: ProjectDoc) => Promise<void>
  /** Deletes the open project; opens another one if there is any, otherwise creates an empty one. */
  deleteProject: (fallbackName: string) => Promise<void>
  updateItem: (id: string, patch: Partial<Omit<InventoryItem, 'id'>>) => void
  /** Adds ready-made records (import). Those that come attached to a port are connected if the port is free. */
  addItems: (items: InventoryItem[]) => void
  /** Updates several records in one step (bulk fill in the table). */
  updateItems: (changes: { id: string; patch: Partial<Omit<InventoryItem, 'id'>> }[]) => void
  removeItem: (id: string) => void
  selectItem: (id: string | null) => void
  /** Connects the device to a switch port; if `nodeId` is null the connection is removed. */
  assignItem: (itemId: string, nodeId: string | null, portId: string | null) => void
  /** Distributes unassigned devices in the location to free ports, adding new switches if needed. */
  autoAssign: (locationId: string) => void

  addRule: (text: string) => void
  updateRule: (id: string, text: string) => void
  removeRule: (id: string) => void
  addTask: (text: string) => void
  updateTask: (id: string, patch: Partial<Omit<Task, 'id'>>) => void
  removeTask: (id: string) => void
  /** Moves the step one place up (-1) or down (+1). */
  moveTask: (id: string, direction: -1 | 1) => void
}

const EMPTY = {
  status: 'idle' as const,
  saveState: 'saved' as const,
  projectId: null,
  projectName: '',
  projects: [],
  vlans: [],
  locations: [],
  nodes: [],
  edges: [],
  items: [],
  rules: [],
  tasks: [],
  catalog: [],
  brands: [],
  selectedPorts: null,
  selectedItemId: null,
  activeLocationId: null,
  canUndo: false,
  canRedo: false,
}

const NAME_PREFIX: Record<DeviceData['kind'], string> = {
  wan: 'WAN',
  modem: 'MDM',
  firewall: 'FW',
  router: 'RT',
  switch: 'SW',
  server: 'SRV',
  pbx: 'SNT',
  nvr: 'NVR',
  ap: 'AP',
  camera: 'CAM',
  phone: 'TEL',
  pc: 'PC',
  iot: 'IOT',
  other: 'CHZ',
}

const PROJECT_KEY = 'na.project'

/**
 * Layer order (canvas "manual" z mode): location frames 0, links 1, boxes 10.
 * Boxes are opaque; a link passing over a box stays behind it. The box itself draws the end of a port
 * inside the box (from the port to the edge). Link labels and path handles are above everything
 * else via CSS (index.css).
 */
const EDGE_Z = 1
export const DEVICE_Z = 10

const LOCATION_SIZE = { width: 480, height: 320 }
const SLOT = { x: 24, top: 48, height: 110, gap: 18 }

function portKey(nodeId: string, portId: string | null | undefined) {
  return `${nodeId}/${portId ?? ''}`
}

/** Ports with a cable or end device attached. */
export function usedPorts(state: Pick<TopologyState, 'edges' | 'items'>): Set<string> {
  const used = new Set<string>()
  for (const edge of state.edges) {
    used.add(portKey(edge.source, edge.sourceHandle))
    used.add(portKey(edge.target, edge.targetHandle))
  }
  for (const item of state.items) {
    if (item.nodeId) used.add(portKey(item.nodeId, item.portId))
  }
  return used
}

/** Finds the largest sequence number given with the same prefix: 7 if KAM-07 exists. */
function lastNumber(names: Iterable<string>, prefix: string): number {
  let max = 0
  for (const name of names) {
    if (!name.startsWith(`${prefix}-`)) continue
    const n = Number(name.slice(prefix.length + 1))
    if (Number.isInteger(n) && n > max) max = n
  }
  return max
}

function numbered(prefix: string, n: number) {
  return `${prefix}-${String(n).padStart(2, '0')}`
}

function allNames(state: Pick<TopologyState, 'nodes' | 'items'>): string[] {
  return [...state.nodes.map((n) => n.data.name), ...state.items.map((i) => i.name)]
}

/** Next free spot for devices stacked vertically inside a location frame. */
function nextSlot(nodes: DeviceNode[], locationId: string, extra = 0): XYPosition {
  const children = nodes.filter((n) => n.parentId === locationId)
  const bottom = children.reduce(
    (max, n) => Math.max(max, n.position.y + (n.measured?.height ?? SLOT.height)),
    SLOT.top - SLOT.gap,
  )
  return { x: SLOT.x, y: bottom + SLOT.gap + extra * (SLOT.height + SLOT.gap) }
}

function makeDevice(
  data: Pick<DeviceData, 'kind' | 'name' | 'vendor' | 'model' | 'ports'>,
  position: XYPosition,
  locationId: string | null,
): DeviceNode {
  return {
    id: `n${newId()}`,
    type: 'device',
    position,
    ...(locationId ? { parentId: locationId, expandParent: true } : {}),
    data: {
      ip: '',
      vlan: null,
      serial: '',
      username: '',
      password: '',
      note: '',
      images: [],
      ...data,
    },
  }
}

/** A field expecting text: converts to an empty string if the server sends null or another type. */
const text = (value: unknown): string => (typeof value === 'string' ? value : '')

/**
 * Makes a document from the server usable:
 * - Fills in fields missing from old records.
 * - Turns null text fields into empty strings. (The old version stored empty strings as null on the
 *   server; such records still arrive that way.)
 * - Frees devices attached to a location that does not exist.
 */
function normalize(doc: ProjectDoc) {
  const locations = (doc.locations ?? []).map((l) => ({
    ...l,
    type: 'location' as const,
    deletable: false,
    data: {
      name: text(l.data?.name),
      description: text(l.data?.description),
      images: (l.data?.images as string[] | undefined) ?? [],
      locked: Boolean(l.data?.locked),
    },
  }))
  const locationIds = new Set(locations.map((l) => l.id))
  const nodes = (doc.nodes ?? []).map((n) => {
    const { parentId, expandParent: _expand, ...rest } = n
    const keep = parentId && locationIds.has(parentId)
    return {
      ...rest,
      ...(keep ? { parentId, expandParent: true } : {}),
      data: {
        ...n.data,
        name: text(n.data.name),
        vendor: text(n.data.vendor),
        model: text(n.data.model),
        ip: text(n.data.ip),
        vlan: (n.data.vlan as number | null | undefined) ?? null,
        serial: text(n.data.serial),
        username: text(n.data.username),
        password: text(n.data.password),
        note: text(n.data.note),
        images: (n.data.images as string[] | undefined) ?? [],
        ports: renumberSwitchSfps(n.data.kind, (n.data.ports ?? []).map((p) => {
          const { speed, ...port } = p
          return {
            ...port,
            name: text(p.name),
            note: text(p.note),
            vlans: p.vlans ?? [],
            ...(speed ? { speed } : {}),
          }
        })),
      },
    }
  })
  const nodeIds = new Set(nodes.map((n) => n.id))
  const items = (doc.items ?? [])
    .filter((i) => locationIds.has(i.locationId))
    .map((i) => {
      const attached = i.nodeId != null && nodeIds.has(i.nodeId)
      return {
        ...i,
        name: text(i.name),
        ip: text(i.ip),
        vlan: i.vlan ?? null,
        vendor: text(i.vendor),
        model: text(i.model),
        serial: text(i.serial),
        mac: text(i.mac),
        username: text(i.username),
        password: text(i.password),
        description: text(i.description),
        images: i.images ?? [],
        nodeId: attached ? i.nodeId : null,
        portId: attached ? i.portId : null,
      }
    })
  return {
    vlans: (doc.vlans ?? []).map((v) => ({
      ...v,
      name: text(v.name),
      subnet: text(v.subnet),
      color: text(v.color) || '#64748b',
    })),
    locations,
    nodes,
    edges: (doc.edges ?? []).map((e) => ({
      ...e,
      zIndex: EDGE_Z,
      data: {
        ...e.data,
        linkType: e.data?.linkType ?? ('primary' as const),
        label: text(e.data?.label),
        points: e.data?.points ?? [],
      },
    })),
    items,
    rules: (doc.rules ?? []).map((r) => ({ ...r, text: text(r.text) })),
    tasks: (doc.tasks ?? []).map((t) => ({ ...t, text: text(t.text), done: Boolean(t.done) })),
  }
}

export const useTopology = create<TopologyState>((set, get) => ({
  ...EMPTY,

  load: async (defaultName) => {
    if (get().status === 'loading' || get().status === 'ready') return
    set({ status: 'loading' })
    try {
      const [projects, catalog, brands] = await Promise.all([
        api.get<{ id: number; name: string }[]>('/projects'),
        api.get<DeviceModel[]>('/device-models'),
        api.get<Brand[]>('/brands'),
      ])
      // The last opened project is remembered; otherwise the first one, or a new one if there are none.
      const remembered = Number(localStorage.getItem(PROJECT_KEY))
      const target = projects.data.find((p) => p.id === remembered) ?? projects.data[0]
      const { data: project } = target
        ? await api.get<ProjectResponse>(`/projects/${target.id}`)
        : await api.post<ProjectResponse>('/projects', { name: defaultName })

      set({
        catalog: catalog.data,
        brands: brands.data,
        projects: target
          ? projects.data.map(({ id, name }) => ({ id, name }))
          : [{ id: project.id, name: project.name }],
      })
      show(project)
    } catch {
      set({ status: 'error' })
    }
  },

  reset: () => {
    clearTimeout(timer)
    lastSaved = ''
    resetHistory()
    set(EMPTY)
  },

  undo: () => step('undo'),
  redo: () => step('redo'),

  copy: () => {
    const clip = copySelection(get())
    if (!clip) return 0
    clipboard = { clip, pastes: 0 }
    return clip.locations.length + clip.nodes.length
  },

  paste: () => {
    if (!clipboard || get().status !== 'ready') return 0
    clipboard.pastes++
    return insertClip(clipboard.clip, clipboard.pastes)
  },

  // Like copy + paste, but leaves the clipboard alone.
  duplicate: () => {
    const clip = copySelection(get())
    return clip ? insertClip(clip, 1) : 0
  },

  setProjectName: (projectName) =>
    set((state) => ({
      projectName,
      projects: state.projects.map((p) =>
        p.id === state.projectId ? { ...p, name: projectName } : p,
      ),
    })),

  openProject: async (id) => {
    if (id === get().projectId) return
    // Pending changes in the open project must not be lost.
    clearTimeout(timer)
    await flush()
    set({ status: 'loading' })
    try {
      const { data } = await api.get<ProjectResponse>(`/projects/${id}`)
      show(data)
    } catch {
      set({ status: 'error' })
    }
  },

  createProject: async (name, vlans = []) => {
    clearTimeout(timer)
    await flush()
    set({ status: 'loading' })
    try {
      const { data } = await api.post<ProjectResponse>('/projects', {
        name,
        data: { vlans, nodes: [], edges: [] },
      })
      set((state) => ({ projects: [...state.projects, { id: data.id, name: data.name }] }))
      show(data)
    } catch {
      set({ status: 'error' })
    }
  },

  saveProduct: async (product, shared) => {
    const { id, ...body } = product
    const { data } = id
      ? await api.put<DeviceModel>(`/device-models/${id}`, body)
      : await api.post<DeviceModel>('/device-models', { ...body, shared })
    set((state) => ({
      catalog: id
        ? state.catalog.map((m) => (m.id === id ? data : m))
        : [...state.catalog, data],
    }))
    return data
  },

  removeProduct: async (id) => {
    await api.delete(`/device-models/${id}`)
    set((state) => ({ catalog: state.catalog.filter((m) => m.id !== id) }))
  },

  saveBrand: async (brand) => {
    const { id, ...body } = brand
    const { data } = id ? await api.put<Brand>(`/brands/${id}`, body) : await api.post<Brand>('/brands', body)
    set((state) => ({
      brands: (id ? state.brands.map((b) => (b.id === id ? data : b)) : [...state.brands, data]).sort((a, b) =>
        a.name.localeCompare(b.name, 'tr'),
      ),
    }))
    return data
  },

  removeBrand: async (id) => {
    await api.delete(`/brands/${id}`)
    set((state) => ({ brands: state.brands.filter((b) => b.id !== id) }))
  },

  importProject: async (name, doc) => {
    clearTimeout(timer)
    await flush()
    set({ status: 'loading' })
    try {
      const { data } = await api.post<ProjectResponse>('/projects', {
        name,
        data: {
          vlans: doc.vlans ?? [],
          nodes: doc.nodes ?? [],
          edges: doc.edges ?? [],
          locations: doc.locations ?? [],
          items: doc.items ?? [],
          rules: doc.rules ?? [],
          tasks: doc.tasks ?? [],
        },
      })
      set((state) => ({ projects: [...state.projects, { id: data.id, name: data.name }] }))
      show(data)
    } catch {
      set({ status: 'error' })
    }
  },

  deleteProject: async (fallbackName) => {
    const id = get().projectId
    if (id === null) return
    clearTimeout(timer)
    // No need to save the project being deleted; stop the save loop.
    set({ status: 'loading' })
    try {
      await api.delete(`/projects/${id}`)
      const remaining = get().projects.filter((p) => p.id !== id)
      const { data } = remaining.length
        ? await api.get<ProjectResponse>(`/projects/${remaining[0].id}`)
        : await api.post<ProjectResponse>('/projects', { name: fallbackName })
      set({ projects: remaining.length ? remaining : [{ id: data.id, name: data.name }] })
      show(data)
    } catch {
      set({ status: 'error' })
    }
  },

  onNodesChange: (changes) =>
    set((state) => {
      const all = changes.applyTo([...state.locations, ...state.nodes])
      const nodes = all.filter((n): n is DeviceNode => n.type === 'device')
      const locations = growToFit(
        all.filter((n): n is LocationNode => n.type === 'location'),
        nodes,
      )

      const selectedNode = nodes.find((n) => n.selected)
      const selectedLocation = locations.find((n) => n.selected)
      const picked = selectedLocation?.id ?? selectedNode?.parentId
      const previouslyPicked =
        state.locations.find((n) => n.selected)?.id ?? state.nodes.find((n) => n.selected)?.parentId

      // A port selection is valid only while the node that owns it is selected.
      const ports = state.selectedPorts
      const keepPorts = ports && nodes.some((n) => n.id === ports.nodeId && n.selected)

      // End devices attached to the deleted switch become "unassigned".
      const nodeIds = new Set(nodes.map((n) => n.id))
      const orphaned = state.items.some((i) => i.nodeId && !nodeIds.has(i.nodeId))

      return {
        locations,
        nodes,
        edges: followMoves(state, locations, nodes),
        items: orphaned
          ? state.items.map((i) =>
              i.nodeId && !nodeIds.has(i.nodeId) ? { ...i, nodeId: null, portId: null } : i,
            )
          : state.items,
        selectedPorts: keepPorts ? ports : null,
        selectedItemId: selectedNode || selectedLocation ? null : state.selectedItemId,
        // The open location in the left panel follows the canvas selection only when it changes; otherwise
        // every change such as a measurement would revert the location the user opened from the list.
        activeLocationId:
          picked !== previouslyPicked && picked !== undefined ? picked : state.activeLocationId,
      }
    }),

  onEdgesChange: (changes) => set((state) => ({ edges: changes.applyTo(state.edges) })),

  // Physical rule: one cable or one device per port, and a device is not connected to itself.
  canConnect: ({ source, target, sourceHandle, targetHandle }) => {
    if (!sourceHandle || !targetHandle) return false
    return get().whyNot(source, sourceHandle, target, targetHandle) === null
  },

  whyNot: (nodeA, portA, nodeB, portB) => blockOf(get(), nodeA, portA, nodeB, portB),

  connect: (connection) => {
    if (!get().canConnect(connection)) return
    const edge: LinkEdge = {
      id: `e${newId()}`,
      type: 'link',
      source: connection.source,
      target: connection.target,
      sourceHandle: connection.sourceHandle,
      targetHandle: connection.targetHandle,
      zIndex: EDGE_Z,
      data: { linkType: 'primary', label: '' },
    }
    set((state) => ({
      ...takeOver(state, edge.source, edge.sourceHandle, edge.target, edge.targetHandle),
      edges: [...state.edges, edge],
    }))
  },

  addDevice: (model, position, locationId = null) =>
    set((state) => {
      const location = locationId ? state.locations.find((l) => l.id === locationId) : undefined
      const prefix = NAME_PREFIX[model.kind]
      const node = makeDevice(
        {
          kind: model.kind,
          name: numbered(prefix, lastNumber(allNames(state), prefix) + 1),
          vendor: model.vendor,
          model: model.model,
          ports: expandPorts(model.ports),
        },
        location
          ? { x: position.x - location.position.x, y: position.y - location.position.y }
          : position,
        location?.id ?? null,
      )
      return {
        locations: state.locations.map((l) => ({ ...l, selected: false })),
        nodes: [...state.nodes.map((n) => ({ ...n, selected: false })), { ...node, selected: true }],
        edges: state.edges.map((e) => ({ ...e, selected: false })),
        selectedPorts: null,
        selectedItemId: null,
      }
    }),

  updateDevice: (nodeId, patch) =>
    set((state) => ({
      nodes: state.nodes.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n)),
    })),

  changeModel: (nodeId, product, ports) =>
    set((state) => {
      const node = state.nodes.find((n) => n.id === nodeId)
      if (!node) return state
      const info = { vendor: product.vendor, model: product.model, kind: product.kind }
      if (!ports) {
        return { nodes: state.nodes.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, ...info } } : n)) }
      }
      const plan = planModelChange(nodeId, node.data.ports, product, state.edges, state.items)
      const lostEdges = new Set(plan.lostEdges.map((e) => e.id))
      const lostItems = new Set(plan.lostItems.map((i) => i.id))
      return {
        selectedPorts: null,
        nodes: state.nodes.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, ...info, ports: plan.ports } } : n)),
        edges: state.edges.filter((e) => !lostEdges.has(e.id)),
        items: state.items.map((i) => (lostItems.has(i.id) ? { ...i, nodeId: null, portId: null } : i)),
      }
    }),

  reparent: (nodeId, locationId, keepPosition = false) =>
    set((state) => {
      const node = state.nodes.find((n) => n.id === nodeId)
      if (!node || (node.parentId ?? null) === locationId) return state
      const from = state.locations.find((l) => l.id === node.parentId)
      const to = state.locations.find((l) => l.id === locationId)
      const absolute = {
        x: node.position.x + (from?.position.x ?? 0),
        y: node.position.y + (from?.position.y ?? 0),
      }
      const { parentId: _parent, expandParent: _expand, ...rest } = node
      let moved: DeviceNode
      if (to) {
        moved = {
          ...rest,
          parentId: to.id,
          expandParent: true,
          // If dropped by dragging it stays where it was dropped; if chosen from the list it moves to
          // the next free spot inside the frame.
          position: keepPosition
            ? { x: absolute.x - to.position.x, y: absolute.y - to.position.y }
            : nextSlot(state.nodes, to.id),
        }
      } else {
        // A device removed from a location goes to the right of the old frame, so it does not look like it stayed inside.
        const width = from ? (from.width ?? from.measured?.width ?? LOCATION_SIZE.width) : 0
        moved = {
          ...rest,
          position: from ? { x: from.position.x + width + 40, y: absolute.y } : absolute,
        }
      }
      return { nodes: state.nodes.map((n) => (n.id === nodeId ? moved : n)) }
    }),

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

  addPort: (nodeId, kind, speed) =>
    set((state) => ({
      nodes: state.nodes.map((n) => {
        if (n.id !== nodeId) return n
        const prefix =
          kind === 'wan' ? 'WAN' : kind === 'sfp' ? 'SFP' : n.data.kind === 'switch' ? '' : 'LAN'
        const isSfp = (p: Port) => p.kind === 'sfp' || p.kind === 'sfp+'
        const sameKind = (p: Port) => (kind === 'sfp' ? isSfp(p) : p.kind === kind)
        const taken = new Set(n.data.ports.map((p) => p.name))
        // On a switch the SFP number continues after the copper ports: with 24 LAN + 2 SFP a new SFP → SFP27.
        const copper = n.data.ports.filter((p) => p.kind === 'rj45').length
        let number =
          n.data.ports.filter(sameKind).length +
          1 +
          (kind === 'sfp' && n.data.kind === 'switch' ? copper : 0)
        while (taken.has(`${prefix}${number}`)) number++
        const port: Port = {
          id: `p${newId()}`,
          name: `${prefix}${number}`,
          kind,
          ...(kind === 'sfp' && speed ? { speed } : {}),
          mode: 'unset',
          vlans: [],
          note: '',
        }
        // Order: WANs first, LANs in the middle, SFPs last.
        const wans = n.data.ports.filter((p) => p.kind === 'wan')
        const sfps = n.data.ports.filter(isSfp)
        const lans = n.data.ports.filter((p) => p.kind !== 'wan' && !isSfp(p))
        const ports =
          kind === 'wan'
            ? [...wans, port, ...lans, ...sfps]
            : kind === 'sfp'
              ? [...wans, ...lans, ...sfps, port]
              : [...wans, ...lans, port, ...sfps]
        return { ...n, data: { ...n.data, ports } }
      }),
    })),

  connectPorts: (nodeId, portId, target) =>
    set((state) => {
      const touches = (e: LinkEdge) =>
        (e.source === nodeId && e.sourceHandle === portId) ||
        (e.target === nodeId && e.targetHandle === portId)
      const edges = state.edges.filter((e) => !touches(e))
      if (!target) return { edges }
      // No connection if the target port is taken by another cable or holds a record that cannot be replaced.
      const probe = { ...state, edges }
      if (blockOf(probe, nodeId, portId, target.nodeId, target.portId)) return state
      const previous = state.edges.find(touches)
      const edge: LinkEdge = {
        id: `e${newId()}`,
        type: 'link',
        source: nodeId,
        target: target.nodeId,
        sourceHandle: portId,
        targetHandle: target.portId,
        zIndex: EDGE_Z,
        // When the target is changed, the link type and label are kept; the breakpoints belonged to the old path.
        data: previous?.data
          ? { ...previous.data, points: [] }
          : { linkType: 'primary', label: '' },
      }
      return { ...takeOver(state, nodeId, portId, target.nodeId, target.portId), edges: [...edges, edge] }
    }),

  removePorts: (nodeId, portIds) =>
    set((state) => {
      const used = usedPorts(state)
      const removable = new Set(portIds.filter((id) => !used.has(portKey(nodeId, id))))
      if (removable.size === 0) return state
      return {
        selectedPorts: null,
        nodes: state.nodes.map((n) =>
          n.id === nodeId
            ? { ...n, data: { ...n.data, ports: n.data.ports.filter((p) => !removable.has(p.id)) } }
            : n,
        ),
      }
    }),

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
        items: state.items.map((i) =>
          i.nodeId && gone.has(i.nodeId) ? { ...i, nodeId: null, portId: null } : i,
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
        selectedItemId: null,
        locations: state.locations.map((l) => ({ ...l, selected: false })),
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
      items: state.items.map((i) => (i.vlan === id ? { ...i, vlan: null } : i)),
      nodes: state.nodes.map((n) => ({
        ...n,
        data: {
          ...n.data,
          vlan: n.data.vlan === id ? null : n.data.vlan,
          ports: n.data.ports.map((p) =>
            p.vlans.includes(id) ? { ...p, vlans: p.vlans.filter((v) => v !== id) } : p,
          ),
        },
      })),
    })),

  // ---- Locations -----------------------------------------------------------

  addLocation: (name, position) =>
    set((state) => {
      const location: LocationNode = {
        id: `l${newId()}`,
        type: 'location',
        position,
        ...LOCATION_SIZE,
        deletable: false,
        selected: true,
        data: { name, description: '', images: [], locked: false },
      }
      return {
        locations: [...state.locations.map((l) => ({ ...l, selected: false })), location],
        nodes: state.nodes.map((n) => ({ ...n, selected: false })),
        edges: state.edges.map((e) => ({ ...e, selected: false })),
        activeLocationId: location.id,
        selectedItemId: null,
        selectedPorts: null,
      }
    }),

  updateLocation: (id, patch) =>
    set((state) => ({
      locations: state.locations.map((l) => (l.id === id ? { ...l, data: { ...l.data, ...patch } } : l)),
    })),

  // When a location is deleted its boxes stay on the canvas (positions unchanged); end device records are deleted.
  removeLocation: (id) =>
    set((state) => {
      const location = state.locations.find((l) => l.id === id)
      if (!location) return state
      const locations = state.locations.filter((l) => l.id !== id)
      return {
        locations,
        nodes: state.nodes.map((n) => {
          if (n.parentId !== id) return n
          const { parentId: _parent, expandParent: _expand, ...rest } = n
          return {
            ...rest,
            position: {
              x: n.position.x + location.position.x,
              y: n.position.y + location.position.y,
            },
          }
        }),
        items: state.items.filter((i) => i.locationId !== id),
        activeLocationId:
          state.activeLocationId === id ? (locations[0]?.id ?? null) : state.activeLocationId,
        selectedItemId: null,
      }
    }),

  // A location opened from the list is also selected on the canvas, so the right panel shows the same location.
  setActiveLocation: (activeLocationId) =>
    set((state) =>
      activeLocationId === null
        ? { activeLocationId }
        : {
            activeLocationId,
            selectedItemId: null,
            selectedPorts: null,
            locations: state.locations.map((l) => ({ ...l, selected: l.id === activeLocationId })),
            nodes: state.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)),
            edges: state.edges.map((e) => (e.selected ? { ...e, selected: false } : e)),
          },
    ),

  addInventory: (locationId, group, name, count, ports = null, vlan = null, product = null) =>
    set((state) => {
      if (!state.locations.some((l) => l.id === locationId)) return state
      const quantity = Math.max(1, Math.min(200, Math.floor(count) || 1))
      const typed = name.trim()
      const prefix = typed || GROUP_PREFIX[group]
      // A single device with a name is used as is; otherwise numbered KAM-01, KAM-02…
      const first = lastNumber(allNames(state), prefix) + 1
      const names =
        quantity === 1 && typed
          ? [typed]
          : Array.from({ length: quantity }, (_, i) => numbered(prefix, first + i))

      // If a port count is given (or the group is always a box), it becomes a box with ports on the canvas.
      const boxPorts = ports ?? (isNodeGroup(group) ? DEFAULT_PORTS[group] : null)
      if (boxPorts && product) {
        // Catalog product: ports are created with the product's own layout (names, speeds, PoE).
        const kind = groupKind(group)
        const created = names.map((deviceName, i) =>
          makeDevice(
            {
              kind,
              name: deviceName,
              vendor: product.vendor,
              model: product.model,
              ports: expandPorts(product.ports),
            },
            nextSlot(state.nodes, locationId, i),
            locationId,
          ),
        )
        const nodes = [
          ...state.nodes,
          ...created.map((n) => (vlan === null ? n : { ...n, data: { ...n.data, vlan } })),
        ]
        return { nodes, locations: growToFit(state.locations, nodes) }
      }
      if (boxPorts) {
        const clamp = (value: number, max: number) => Math.max(0, Math.min(max, Math.floor(value) || 0))
        const lan = clamp(boxPorts.lan, 96)
        const wan = clamp(boxPorts.wan, 16)
        const sfp = clamp(boxPorts.sfp, 48)
        const kind = groupKind(group)
        const created = names.map((deviceName, i) =>
          makeDevice(
            {
              kind,
              name: deviceName,
              vendor: '',
              model: ports?.model?.trim() ?? '',
              ports: buildPorts(kind, {
                // A box with no ports cannot take a link; make sure it has at least one LAN port.
                lan: lan + wan + sfp === 0 ? 1 : lan,
                wan,
                sfp,
                speed: boxPorts.speed,
              }),
            },
            nextSlot(state.nodes, locationId, i),
            locationId,
          ),
        )
        const nodes = [
          ...state.nodes,
          ...created.map((n) => (vlan === null ? n : { ...n, data: { ...n.data, vlan } })),
        ]
        return { nodes, locations: growToFit(state.locations, nodes) }
      }

      const created: InventoryItem[] = names.map((itemName) => ({
        id: `i${newId()}`,
        locationId,
        group,
        name: itemName,
        ip: '',
        vlan,
        vendor: product?.vendor ?? '',
        model: product?.model ?? '',
        serial: '',
        mac: '',
        username: '',
        password: '',
        description: '',
        images: [],
        nodeId: null,
        portId: null,
      }))
      return { items: [...state.items, ...created] }
    }),

  updateItem: (id, patch) => get().updateItems([{ id, patch }]),

  addItems: (created) =>
    set((state) => {
      // Records that come attached to a port: connected if the port is free (and the port becomes access in the
      // record's VLAN, if it has one); if taken, the record is added as unassigned.
      const used = usedPorts(state)
      const items = created.map((item) => {
        if (!item.nodeId || !item.portId) return { ...item, nodeId: null, portId: null }
        const key = portKey(item.nodeId, item.portId)
        if (used.has(key)) return { ...item, nodeId: null, portId: null }
        used.add(key)
        return item
      })
      const attached = items
        .filter((i) => i.nodeId && i.portId)
        .map((i) => ({ nodeId: i.nodeId as string, portId: i.portId as string, vlan: i.vlan }))
      return { items: [...state.items, ...items], nodes: applyVlans(state.nodes, attached) }
    }),

  updateItems: (changes) =>
    set((state) => {
      const byId = new Map(changes.map((c) => [c.id, c.patch]))
      const items = state.items.map((i) => {
        const patch = byId.get(i.id)
        return patch ? { ...i, ...patch } : i
      })
      // Ports of devices attached to a port whose VLAN changed become access in that VLAN.
      const retagged = items
        .filter((i) => byId.get(i.id)?.vlan !== undefined && i.nodeId && i.portId)
        .map((i) => ({ nodeId: i.nodeId as string, portId: i.portId as string, vlan: i.vlan }))
      return { items, nodes: applyVlans(state.nodes, retagged) }
    }),

  removeItem: (id) =>
    set((state) => ({
      items: state.items.filter((i) => i.id !== id),
      selectedItemId: state.selectedItemId === id ? null : state.selectedItemId,
    })),

  selectItem: (id) =>
    set((state) => {
      const item = state.items.find((i) => i.id === id)
      return {
        selectedItemId: item?.id ?? null,
        activeLocationId: item?.locationId ?? state.activeLocationId,
        selectedPorts: null,
        locations: state.locations.map((l) => (l.selected ? { ...l, selected: false } : l)),
        nodes: state.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)),
        edges: state.edges.map((e) => (e.selected ? { ...e, selected: false } : e)),
      }
    }),

  assignItem: (itemId, nodeId, portId) =>
    set((state) => {
      const item = state.items.find((i) => i.id === itemId)
      if (!item) return state
      if (!nodeId || !portId) {
        return {
          items: state.items.map((i) => (i.id === itemId ? { ...i, nodeId: null, portId: null } : i)),
        }
      }
      // No assignment if the target port is used by another cable or device.
      const others = { edges: state.edges, items: state.items.filter((i) => i.id !== itemId) }
      if (usedPorts(others).has(portKey(nodeId, portId))) return state
      return {
        items: state.items.map((i) => (i.id === itemId ? { ...i, nodeId, portId } : i)),
        nodes: applyVlans(state.nodes, [{ nodeId, portId, vlan: item.vlan }]),
      }
    }),

  autoAssign: (locationId) =>
    set((state) => {
      const queue = state.items.filter((i) => i.locationId === locationId && !i.nodeId)
      if (queue.length === 0) return state

      const used = usedPorts(state)
      const placed: { itemId: string; nodeId: string; portId: string; vlan: number | null }[] = []
      const place = (nodeId: string, portId: string) => {
        const item = queue.shift()
        if (item) placed.push({ itemId: item.id, nodeId, portId, vlan: item.vlan })
      }

      // 1) Free copper ports of existing switches in the location. Trunk ports count as uplinks.
      for (const sw of state.nodes) {
        if (sw.parentId !== locationId || sw.data.kind !== 'switch') continue
        for (const port of sw.data.ports) {
          if (queue.length === 0) break
          if (port.kind !== 'rj45' || port.mode === 'trunk') continue
          if (used.has(portKey(sw.id, port.id))) continue
          place(sw.id, port.id)
        }
      }

      // 2) If that is not enough, new switches: 8/16/24/48 ports, the last port is reserved for the uplink.
      const created: DeviceNode[] = []
      let number = lastNumber(allNames(state), 'SW')
      for (const size of planSwitches(queue.length)) {
        const ports = expandPorts([{ prefix: '', count: size, kind: 'rj45' }])
        ports[size - 1] = { ...ports[size - 1], mode: 'trunk', note: 'Uplink' }
        const sw = makeDevice(
          {
            kind: 'switch',
            name: numbered('SW', ++number),
            vendor: 'Generic',
            model: `Switch ${size} port`,
            ports,
          },
          nextSlot(state.nodes, locationId, created.length),
          locationId,
        )
        created.push(sw)
        for (const port of ports.slice(0, size - 1)) {
          if (queue.length === 0) break
          place(sw.id, port.id)
        }
      }

      const byItem = new Map(placed.map((p) => [p.itemId, p]))
      const grown = applyVlans([...state.nodes, ...created], placed)
      return {
        locations: growToFit(state.locations, grown),
        nodes: grown,
        items: state.items.map((i) => {
          const target = byItem.get(i.id)
          return target ? { ...i, nodeId: target.nodeId, portId: target.portId } : i
        }),
      }
    }),

  // ---- Workflow ------------------------------------------------------------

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

/** Client device types that are not network devices, i.e. plugged into a switch port. */
const NETWORK_KINDS: readonly DeviceData['kind'][] = ['switch', 'router', 'firewall', 'modem', 'wan']
const isClientKind = (kind: DeviceData['kind']) => !NETWORK_KINDS.includes(kind)

type LinkState = Pick<TopologyState, 'nodes' | 'edges' | 'items'>

/** Why a link cannot be made between two ports; null if it can. */
function blockOf(
  state: LinkState,
  nodeA: string,
  portA: string,
  nodeB: string,
  portB: string,
): ConnectBlock | null {
  if (nodeA === nodeB) return { reason: 'same' }
    for (const [nodeId, portId] of [
      [nodeA, portA],
      [nodeB, portB],
    ]) {
      const node = state.nodes.find((n) => n.id === nodeId)
      const where = {
        device: node?.data.name ?? '?',
        port: node?.data.ports.find((p) => p.id === portId)?.name ?? '?',
      }
      const item = state.items.find((i) => i.nodeId === nodeId && i.portId === portId)
      // A client record on the port can be replaced by the real client box at the other end (AP, camera…);
      // in that case it is not a blocker. If the other end is a network device such as a switch, the record stays.
      const otherId = nodeId === nodeA ? nodeB : nodeA
      const other = state.nodes.find((n) => n.id === otherId)
      if (item && !(other && isClientKind(other.data.kind))) {
        return { reason: 'item', ...where, by: item.name }
      }
      const edge = state.edges.find(
        (e) =>
          (e.source === nodeId && e.sourceHandle === portId) ||
          (e.target === nodeId && e.targetHandle === portId),
      )
      if (edge) {
        const linkedId = edge.source === nodeId ? edge.target : edge.source
        return {
          reason: 'link',
          ...where,
          by: state.nodes.find((n) => n.id === linkedId)?.data.name ?? '?',
        }
      }
    }
  return null
}

/**
 * When a link is made, replaces the client device recorded on the port with the real box at the other end:
 * the record is deleted, the box's empty fields (IP, VLAN, serial no, note, images) are filled from it and
 * the port's VLAN setting stays as is. Example: port 23 was reserved as "Wifi-03"; once the real AP box
 * is connected to that port, the record turns into the AP.
 */
function takeOver(
  state: LinkState,
  nodeA: string,
  portA: string | null | undefined,
  nodeB: string,
  portB: string | null | undefined,
): Partial<Pick<TopologyState, 'nodes' | 'items'>> {
  let nodes = state.nodes
  let items = state.items
  for (const [nodeId, portId, boxId] of [
    [nodeA, portA, nodeB],
    [nodeB, portB, nodeA],
  ] as const) {
    const item = items.find((i) => i.nodeId === nodeId && i.portId === portId)
    const box = nodes.find((n) => n.id === boxId)
    if (!item || !box || !isClientKind(box.data.kind)) continue

    const holder = nodes.find((n) => n.id === nodeId)
    items = items.filter((i) => i.id !== item.id)
    nodes = nodes.map((n) =>
      n.id === boxId
        ? {
            ...n,
            data: {
              ...n.data,
              ip: n.data.ip || item.ip,
              vendor: n.data.vendor || item.vendor,
              model: n.data.model || item.model,
              username: n.data.username || item.username,
              password: n.data.password || item.password,
              vlan: n.data.vlan ?? item.vlan,
              serial: n.data.serial || item.serial,
              note: n.data.note || item.description,
              images: n.data.images.length ? n.data.images : item.images,
            },
          }
        : n,
    )
    useUi.getState().notify({
      key: 'link.replaced',
      tone: 'info',
      params: {
        item: item.name,
        box: box.data.name,
        device: holder?.data.name ?? '?',
        port: holder?.data.ports.find((p) => p.id === portId)?.name ?? '?',
      },
    })
  }
  return nodes === state.nodes && items === state.items ? {} : { nodes, items }
}

/**
 * The box's rectangle on the canvas; null if its size has not been measured yet. Both the link and box views
 * use it to decide which edge a link leaves from.
 */
export function nodeRect(
  state: Pick<TopologyState, 'locations' | 'nodes'>,
  id: string,
): { x: number; y: number; width: number; height: number } | null {
  const node = state.nodes.find((n) => n.id === id)
  const width = node?.measured?.width
  const height = node?.measured?.height
  if (!node || !width || !height) return null
  const frame = node.parentId ? state.locations.find((l) => l.id === node.parentId) : undefined
  return {
    x: node.position.x + (frame?.position.x ?? 0),
    y: node.position.y + (frame?.position.y ?? 0),
    width,
    height,
  }
}

/** Estimated size for a box whose size is not known yet. */
const BOX_ESTIMATE = { width: 220, height: 130 }
/** Gap left between the boxes inside a frame and its edge. */
const FRAME_PAD = 24

/**
 * Grows location frames to cover the boxes inside them (only grows; the frame's position and a larger
 * size set by the user are kept). Boxes cannot be dragged out of a locked frame, so this only
 * applies to newly added or growing boxes.
 * Returns the same array if nothing changed.
 */
function growToFit(locations: LocationNode[], nodes: DeviceNode[]): LocationNode[] {
  let changed = false
  const next = locations.map((l) => {
    let right = 0
    let bottom = 0
    for (const n of nodes) {
      if (n.parentId !== l.id) continue
      right = Math.max(right, n.position.x + (n.measured?.width ?? BOX_ESTIMATE.width) + FRAME_PAD)
      bottom = Math.max(bottom, n.position.y + (n.measured?.height ?? BOX_ESTIMATE.height) + FRAME_PAD)
    }
    const width = l.width ?? l.measured?.width ?? LOCATION_SIZE.width
    const height = l.height ?? l.measured?.height ?? LOCATION_SIZE.height
    if (right <= width && bottom <= height) return l
    changed = true
    return { ...l, width: Math.max(width, Math.ceil(right)), height: Math.max(height, Math.ceil(bottom)) }
  })
  return changed ? next : locations
}

/** Absolute position of boxes on the canvas (for those in a location, the frame's position is added). */
function absolutePositions(locations: LocationNode[], nodes: DeviceNode[]): Map<string, XYPosition> {
  const frames = new Map(locations.map((l) => [l.id, l.position]))
  return new Map(
    nodes.map((n) => {
      const frame = n.parentId ? frames.get(n.parentId) : undefined
      return [n.id, { x: n.position.x + (frame?.x ?? 0), y: n.position.y + (frame?.y ?? 0) }]
    }),
  )
}

/**
 * When boxes or a location frame are moved, also moves the user-placed corners of the links;
 * otherwise the corners stay in the old place and the link breaks.
 * - If both ends moved together by the same amount (location or multi-select): all corners move.
 * - If only one end moved: the corner next to it follows the box horizontally, so the
 *   perpendicular segment leaving the port stays perpendicular; other corners stay in place.
 * Returns the same array if no link changed.
 */
function followMoves(
  state: Pick<TopologyState, 'locations' | 'nodes' | 'edges'>,
  locations: LocationNode[],
  nodes: DeviceNode[],
): LinkEdge[] {
  if (!state.edges.some((e) => e.data?.points?.length)) return state.edges

  const before = absolutePositions(state.locations, state.nodes)
  const after = absolutePositions(locations, nodes)
  const delta = (id: string): XYPosition => {
    const a = before.get(id)
    const b = after.get(id)
    return a && b ? { x: b.x - a.x, y: b.y - a.y } : { x: 0, y: 0 }
  }

  let changed = false
  const edges = state.edges.map((edge) => {
    const points = edge.data?.points
    if (!edge.data || !points?.length) return edge
    const s = delta(edge.source)
    const t = delta(edge.target)
    if (!s.x && !s.y && !t.x && !t.y) return edge

    let next: XYPosition[]
    if (s.x === t.x && s.y === t.y) {
      next = points.map((p) => ({ x: p.x + s.x, y: p.y + s.y }))
    } else {
      next = points.map((p) => ({ ...p }))
      if (s.x) next[0].x += s.x
      if (t.x && next.length > 1) next[next.length - 1].x += t.x
    }
    changed = true
    return { ...edge, data: { ...edge.data, points: next } }
  })
  return changed ? edges : state.edges
}

/** Makes the project from the server the open project and resets temporary state such as the selection. */
function show(project: ProjectResponse) {
  const doc = normalize(project.data)
  lastSaved = serialize({ projectName: project.name, ...doc })
  resetHistory()
  localStorage.setItem(PROJECT_KEY, String(project.id))
  useTopology.setState({
    ...doc,
    status: 'ready',
    saveState: 'saved',
    projectId: project.id,
    projectName: project.name,
    selectedPorts: null,
    selectedItemId: null,
    activeLocationId: doc.locations[0]?.id ?? null,
  })
}

/** If the device's VLAN is known, makes the port it is connected to access in that VLAN. */
function applyVlans(
  nodes: DeviceNode[],
  targets: { nodeId: string; portId: string; vlan: number | null }[],
): DeviceNode[] {
  const byPort = new Map(
    targets.filter((t) => t.vlan !== null).map((t) => [portKey(t.nodeId, t.portId), t.vlan as number]),
  )
  if (byPort.size === 0) return nodes
  return nodes.map((n) => {
    if (!n.data.ports.some((p) => byPort.has(portKey(n.id, p.id)))) return n
    return {
      ...n,
      data: {
        ...n.data,
        ports: n.data.ports.map((p) => {
          const vlan = byPort.get(portKey(n.id, p.id))
          return vlan === undefined ? p : { ...p, mode: 'access' as const, vlans: [vlan] }
        }),
      },
    }
  })
}

// ---- Auto-save ------------------------------------------------------------

type Persisted = Pick<
  TopologyState,
  'projectName' | 'vlans' | 'locations' | 'nodes' | 'edges' | 'items' | 'rules' | 'tasks'
>

/** Persistent fields only; temporary React Flow state (selection, measurements) does not trigger a save. */
function serialize(state: Persisted) {
  return JSON.stringify({
    name: state.projectName,
    data: {
      vlans: state.vlans,
      locations: state.locations.map(({ id, type, position, width, height, data }) => ({
        id,
        type,
        position,
        width,
        height,
        data,
      })),
      nodes: state.nodes.map(({ id, type, position, parentId, data }) => ({
        id,
        type,
        position,
        parentId,
        data,
      })),
      edges: state.edges.map(({ id, type, source, target, sourceHandle, targetHandle, data }) => ({
        id,
        type,
        source,
        target,
        sourceHandle,
        targetHandle,
        data,
      })),
      items: state.items,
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
    // If a new change arrived while saving, the timer will save it separately.
    if (serialize(useTopology.getState()) === snapshot) useTopology.setState({ saveState: 'saved' })
  } catch {
    useTopology.setState({ saveState: 'error' })
  }
}

useTopology.subscribe((state, previous) => {
  if (state.status !== 'ready') return
  if (
    state.nodes === previous.nodes &&
    state.locations === previous.locations &&
    state.edges === previous.edges &&
    state.items === previous.items &&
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

// ---- Undo / redo ------------------------------------------------------------

type Doc = Pick<TopologyState, 'vlans' | 'locations' | 'nodes' | 'edges' | 'items' | 'rules' | 'tasks'>

/** Changes that follow each other within this time (a drag, typing a word) form one undo step. */
const SETTLE_MS = 500
/** Right after a project opens, React Flow measures boxes and frames grow to fit; that is not a user change. */
const OPEN_GRACE_MS = 1500

const history = new History<Doc>(100)
/** The last settled document; the next settled change records it as an undo step. */
let baseline: { doc: Doc; key: string } | null = null
let settleTimer: ReturnType<typeof setTimeout> | undefined
let graceUntil = 0
let applying = false

const pickDoc = (state: TopologyState): Doc => ({
  vlans: state.vlans,
  locations: state.locations,
  nodes: state.nodes,
  edges: state.edges,
  items: state.items,
  rules: state.rules,
  tasks: state.tasks,
})

/** Comparison key: only what is saved (no selection, measurements or the project name). */
const keyOf = (doc: Doc) => serialize({ projectName: '', ...doc })

function syncFlags() {
  const { canUndo, canRedo } = useTopology.getState()
  if (canUndo !== history.canUndo || canRedo !== history.canRedo) {
    useTopology.setState({ canUndo: history.canUndo, canRedo: history.canRedo })
  }
}

function resetHistory() {
  clearTimeout(settleTimer)
  history.clear()
  baseline = null
  graceUntil = Date.now() + OPEN_GRACE_MS
  syncFlags()
}

/** Turns pending changes into an undo step. While a box is being dragged it waits for the drop. */
function settle(force = false) {
  clearTimeout(settleTimer)
  const state = useTopology.getState()
  if (state.status !== 'ready') return
  const dragging = state.nodes.some((n) => n.dragging) || state.locations.some((n) => n.dragging)
  if (dragging && !force) {
    settleTimer = setTimeout(() => settle(), SETTLE_MS)
    return
  }
  const doc = pickDoc(state)
  const key = keyOf(doc)
  if (baseline && key !== baseline.key && Date.now() >= graceUntil) history.record(baseline.doc)
  baseline = { doc, key }
  syncFlags()
}

function step(direction: 'undo' | 'redo') {
  const state = useTopology.getState()
  if (state.status !== 'ready') return
  settle(true)
  const current = pickDoc(useTopology.getState())
  const target = direction === 'undo' ? history.undo(current) : history.redo(current)
  if (!target) return
  const unselect = <N extends { selected?: boolean }>(list: N[]) =>
    list.map((n) => (n.selected ? { ...n, selected: false } : n))
  applying = true
  useTopology.setState({
    ...target,
    nodes: unselect(target.nodes),
    locations: unselect(target.locations),
    edges: unselect(target.edges),
    selectedPorts: null,
    selectedItemId: null,
  })
  applying = false
  const restored = pickDoc(useTopology.getState())
  baseline = { doc: restored, key: keyOf(restored) }
  syncFlags()
}

useTopology.subscribe((state, previous) => {
  if (applying || state.status !== 'ready') return
  if (
    state.nodes === previous.nodes &&
    state.locations === previous.locations &&
    state.edges === previous.edges &&
    state.items === previous.items &&
    state.vlans === previous.vlans &&
    state.rules === previous.rules &&
    state.tasks === previous.tasks
  ) {
    return
  }
  clearTimeout(settleTimer)
  settleTimer = setTimeout(() => settle(), SETTLE_MS)
})

// ---- Copy / paste -------------------------------------------------------------

/** Kept in memory, so it also works between projects of the same session. */
let clipboard: { clip: Clip; pastes: number } | null = null

/** Adds the n-th paste of `clip`, selects only the copies, and returns how many devices and locations were added. */
function insertClip(clip: Clip, n: number): number {
  // A paste is one undo step of its own, even right after another change or paste.
  settle(true)
  const state = useTopology.getState()
  const added = pasteClip(clip, state, n)
  const unselect = <N extends { selected?: boolean }>(list: N[]) =>
    list.map((n) => (n.selected ? { ...n, selected: false } : n))
  useTopology.setState({
    locations: [...unselect(state.locations), ...added.locations.map((l) => ({ ...l, deletable: false }))],
    nodes: [...unselect(state.nodes), ...added.nodes],
    edges: [...unselect(state.edges), ...added.edges.map((e) => ({ ...e, zIndex: EDGE_Z }))],
    items: added.items.length ? [...state.items, ...added.items] : state.items,
    selectedPorts: null,
    selectedItemId: null,
    activeLocationId: added.locations[0]?.id ?? state.activeLocationId,
  })
  settle(true)
  return added.locations.length + added.nodes.length
}
