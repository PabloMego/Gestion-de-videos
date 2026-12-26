import { useState } from 'react'
import { ImagePlus, Save, X } from 'lucide-react'
import { toast } from 'sonner'
import { VideoThumbnail } from '@/components/VideoThumbnail'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { mediaUrl } from '@/lib/utils'
import type { CompletedVideoInfo } from '@/types/workspace'

interface CompletedPublicationDialogProps {
  folderName: string
  item: CompletedVideoInfo
  onClose: () => void
  onSaved: () => Promise<void>
}

export function CompletedPublicationDialog({ folderName, item, onClose, onSaved }: CompletedPublicationDialogProps) {
  const [title, setTitle] = useState(item.publication?.youtubeTitle ?? item.name)
  const [chosenThumbnail, setChosenThumbnail] = useState<string | null>()
  const [saving, setSaving] = useState(false)
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState('')
  const thumbnail = chosenThumbnail === undefined ? item.publication?.thumbnailPath : chosenThumbnail
  const busy = saving || picking

  const chooseThumbnail = async () => {
    setPicking(true)
    setError('')
    try {
      const selected = await window.konoApi.pickCompletedThumbnail()
      if (selected) setChosenThumbnail(selected)
    } catch {
      setError('No se pudo seleccionar la imagen.')
    } finally {
      setPicking(false)
    }
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy || !title.trim()) return
    setSaving(true)
    setError('')
    try {
      await window.konoApi.saveCompletedPublication(folderName, item.path, title.trim(), chosenThumbnail)
      await onSaved()
      toast.success('Título y miniatura guardados.')
      onClose()
    } catch (problem) {
      setError(problem instanceof Error
        ? problem.message.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '')
        : 'No se pudieron guardar los cambios.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <form onSubmit={save} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Editar título y miniatura</DialogTitle>
            <DialogDescription className="truncate">{item.name}</DialogDescription>
          </DialogHeader>
          <div className="overflow-hidden rounded-xl border border-line/10 bg-[#0F0F0F]">
            <div className="aspect-video overflow-hidden bg-inset">
              {thumbnail ? (
                <img src={mediaUrl(thumbnail)} alt="Vista previa de la miniatura" className="h-full w-full object-cover" />
              ) : (
                <VideoThumbnail videoPath={item.type === 'file' ? item.path : null} />
              )}
            </div>
            <p className="line-clamp-2 break-words p-3 text-sm font-semibold text-foreground">{title.trim() || item.name}</p>
          </div>
          <label className="block space-y-1.5 text-xs font-medium text-foreground">
            Título para YouTube
            <Input required value={title} onChange={(event) => setTitle(event.target.value)} disabled={busy} />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={chooseThumbnail}>
              <ImagePlus className="h-4 w-4" />
              {thumbnail ? 'Cambiar miniatura' : 'Elegir miniatura'}
            </Button>
            {thumbnail && (
              <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setChosenThumbnail(null)}>
                <X className="h-4 w-4" />
                Quitar
              </Button>
            )}
          </div>
          {error && <p role="alert" className="text-xs text-status-danger">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={busy || !title.trim()}>
              <Save className="h-4 w-4" />
              Guardar publicación
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
