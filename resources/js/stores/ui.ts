import { create } from 'zustand'

/** The open window. For device details, which device was opened is kept too. */
export type Dialog =
  | { type: 'vlans' }
  | { type: 'workflow' }
  | { type: 'export' }
  | { type: 'profile' }
  | { type: 'catalog'; kind?: string }
  | { type: 'device'; nodeId: string }
  /** Replacing the device's model with another product from the catalog. */
  | { type: 'model'; nodeId: string }
  /** If `back` is given, closing the window returns there (e.g. the client table). */
  | { type: 'item'; itemId: string; back?: { type: 'clients'; locationId?: string } }
  /** Client table; optionally opened filtered to one location. */
  | { type: 'clients'; locationId?: string }
  | null

/** Notice shown over the canvas for a few seconds; the text is carried as a translation key. */
export interface Notice {
  key: string
  params?: Record<string, string>
  tone: 'info' | 'error'
}

const FLOW_KEY = 'netarchitect:flow'

interface UiState {
  dialog: Dialog
  open: (dialog: Exclude<Dialog, null>) => void
  close: () => void
  notice: Notice | null
  notify: (notice: Notice) => void
  clearNotice: () => void
  /** Data-flow animation on links (remembered in the browser). */
  flow: boolean
  toggleFlow: () => void
}

export const useUi = create<UiState>((set) => ({
  dialog: null,
  open: (dialog) => set({ dialog }),
  close: () => set({ dialog: null }),
  notice: null,
  notify: (notice) => set({ notice }),
  clearNotice: () => set({ notice: null }),
  flow: localStorage.getItem(FLOW_KEY) !== 'off',
  toggleFlow: () =>
    set((state) => {
      localStorage.setItem(FLOW_KEY, state.flow ? 'off' : 'on')
      return { flow: !state.flow }
    }),
}))
