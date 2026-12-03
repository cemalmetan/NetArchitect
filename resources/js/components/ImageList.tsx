import axios from 'axios'
import { ImagePlus, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'

interface Props {
  images: string[]
  onChange: (images: string[]) => void
}

/** Device or location photos: thumbnails, adding and deleting. */
export function ImageList({ images, onChange }: Props) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function upload(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    setError(null)
    const added: string[] = []
    try {
      for (const file of files) {
        const body = new FormData()
        body.append('image', file)
        const { data } = await api.post<{ url: string }>('/uploads', body)
        added.push(data.url)
      }
    } catch (err) {
      const tooLarge = axios.isAxiosError(err) && err.response?.status === 413
      setError(t(tooLarge ? 'images.tooLarge' : 'images.failed'))
    } finally {
      // Even if interrupted midway, the ones that could be uploaded are saved.
      if (added.length) onChange([...images, ...added])
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  function remove(url: string) {
    onChange(images.filter((i) => i !== url))
    // Deleting the file on the server is best effort: even if it fails, the entry is removed from the list.
    void api.delete(`/uploads/${url.split('/').pop()}`).catch(() => undefined)
  }

  return (
    <div className="space-y-1.5">
      <span className="block text-xs text-muted-foreground">{t('images.title')}</span>
      {images.length > 0 && (
        <ul className="grid grid-cols-3 gap-1.5">
          {images.map((url) => (
            <li key={url} className="group relative">
              <a href={url} target="_blank" rel="noreferrer" title={t('images.open')}>
                <img
                  src={url}
                  alt=""
                  loading="lazy"
                  className="aspect-square w-full rounded-md border object-cover"
                />
              </a>
              <Button
                variant="destructive"
                size="icon-xs"
                className="absolute top-0.5 right-0.5 opacity-80 hover:opacity-100"
                aria-label={t('images.remove')}
                title={t('images.remove')}
                onClick={() => remove(url)}
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple
        hidden
        onChange={(e) => void upload(e.target.files)}
      />
      <Button variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
        <ImagePlus />
        {busy ? t('images.uploading') : t('images.add')}
      </Button>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
