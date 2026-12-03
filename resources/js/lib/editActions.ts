import { useTopology } from '@/stores/topology'
import { useUi } from '@/stores/ui'

/** Copy / paste / duplicate with a short notice on the canvas, for shortcuts and buttons. */
export function copySelection() {
  const count = useTopology.getState().copy()
  useUi.getState().notify(count ? { key: 'clipboard.copied', params: { count: String(count) }, tone: 'info' } : { key: 'clipboard.nothing', tone: 'error' })
}

export function pasteClipboard() {
  const count = useTopology.getState().paste()
  useUi.getState().notify(count ? { key: 'clipboard.pasted', params: { count: String(count) }, tone: 'info' } : { key: 'clipboard.empty', tone: 'error' })
}

export function duplicateSelection() {
  const count = useTopology.getState().duplicate()
  useUi.getState().notify(count ? { key: 'clipboard.duplicated', params: { count: String(count) }, tone: 'info' } : { key: 'clipboard.nothing', tone: 'error' })
}
