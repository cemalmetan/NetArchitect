import { create } from 'zustand'

/** Açık olan pencere. Cihaz ayrıntıları için hangi cihazın açıldığı da tutulur. */
export type Dialog =
  | { type: 'vlans' }
  | { type: 'workflow' }
  | { type: 'export' }
  | { type: 'profile' }
  | { type: 'catalog'; kind?: string }
  | { type: 'device'; nodeId: string }
  /** Cihazın modelini katalogdaki başka bir ürünle değiştirme. */
  | { type: 'model'; nodeId: string }
  /** `back` verilirse pencere kapanınca oraya dönülür (ör. client tablosu). */
  | { type: 'item'; itemId: string; back?: { type: 'clients'; locationId?: string } }
  /** Client tablosu; isteğe bağlı olarak bir lokasyona süzülmüş açılır. */
  | { type: 'clients'; locationId?: string }
  | null

/** Tuvalin üstünde birkaç saniye görünen bildirim; metin çeviri anahtarı olarak taşınır. */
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
  /** Hatlarda veri akışı animasyonu (tarayıcıda hatırlanır). */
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
