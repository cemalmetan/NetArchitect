import { create } from 'zustand'

/** Açık olan pencere. Cihaz ayrıntıları için hangi cihazın açıldığı da tutulur. */
export type Dialog = { type: 'vlans' } | { type: 'workflow' } | { type: 'device'; nodeId: string } | null

interface UiState {
  dialog: Dialog
  open: (dialog: Exclude<Dialog, null>) => void
  close: () => void
}

export const useUi = create<UiState>((set) => ({
  dialog: null,
  open: (dialog) => set({ dialog }),
  close: () => set({ dialog: null }),
}))
