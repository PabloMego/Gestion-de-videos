import { useEffect, useState } from 'react'
import { Check, Copy, ExternalLink, Video } from 'lucide-react'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'

interface UploadYouTubeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  videoPath: string
  videoName: string
  publicationTitle?: string
}

export function UploadYouTubeDialog({
  open,
  onOpenChange,
  videoPath,
  videoName,
  publicationTitle,
}: UploadYouTubeDialogProps) {
  const defaultTitle = publicationTitle ?? videoName.replace(/\.[^/.]+$/, '')
  const [title, setTitle] = useState(defaultTitle)
  const [description, setDescription] = useState('Video subido desde Kono Workspace')
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [statusText, setStatusText] = useState('')
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setTitle(defaultTitle)
      setDescription('Video subido desde Kono Workspace')
      setUploading(false)
      setProgress(0)
      setStatusText('')
      setUploadedUrl(null)
      setErrorMsg(null)
    }
  }, [open, defaultTitle])

  const handleUpload = async () => {
    if (!title.trim()) {
      toast.error('El título no puede estar vacío.')
      return
    }
    const uploadId = `yt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    setUploading(true)
    setErrorMsg(null)
    setProgress(2)
    setStatusText('Iniciando subida...')

    const unsub = window.konoApi.onUploadProgress((evt) => {
      if (evt.uploadId === uploadId) {
        setProgress(evt.percent)
        setStatusText(evt.statusText)
      }
    })

    try {
      const res = await window.konoApi.uploadToYouTube({
        uploadId,
        videoPath,
        title: title.trim(),
        description: description.trim(),
      })
      if (res.success && res.url) {
        setUploadedUrl(res.url)
        toast.success('Vídeo subido a YouTube como oculto. Enlace copiado al portapapeles.')
      } else {
        setErrorMsg(res.error || 'No se pudo completar la subida a YouTube.')
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Error inesperado al subir a YouTube.')
    } finally {
      unsub()
      setUploading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !uploading && onOpenChange(v)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Video className="h-4 w-4 text-status-danger" />
            Subir a YouTube (Oculto)
          </DialogTitle>
          <DialogDescription className="truncate">{videoName}</DialogDescription>
        </DialogHeader>

        {!uploadedUrl ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-soft">Título del vídeo</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={uploading}
                placeholder="Título..."
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-soft">Descripción</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={uploading}
                rows={3}
                className="w-full rounded-md border border-line/[0.08] bg-inset px-3 py-2 text-xs text-foreground placeholder:text-dim focus:border-blue-500/60 focus:outline-none disabled:opacity-50"
              />
            </div>

            {uploading && (
              <div className="space-y-1.5 rounded-lg border border-line/[0.06] bg-inset p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-soft">{statusText}</span>
                  <span className="font-mono text-foreground">{progress}%</span>
                </div>
                <Progress value={progress} />
              </div>
            )}

            {errorMsg && (
              <div className="rounded-lg border border-red-500/25 bg-red-500/10 p-3 text-xs text-status-danger">
                {errorMsg}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium text-status-success">
              <Check className="h-4 w-4" />
              Vídeo subido como oculto y enlace copiado
            </div>
            <div className="flex items-center gap-2">
              <Input readOnly value={uploadedUrl} className="font-mono text-xs" />
              <Button
                size="icon"
                variant="secondary"
                onClick={() => {
                  window.konoApi.copyToClipboard(uploadedUrl)
                  toast.success('Enlace copiado')
                }}
                title="Copiar enlace"
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="icon"
                variant="secondary"
                onClick={() => window.konoApi.openExternalUrl(uploadedUrl)}
                title="Abrir en YouTube"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        <DialogFooter>
          {!uploadedUrl ? (
            <>
              <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={uploading}>
                Cancelar
              </Button>
              <Button variant="youtube" onClick={handleUpload} disabled={uploading}>
                {uploading ? 'Subiendo...' : 'Subir a YouTube'}
              </Button>
            </>
          ) : (
            <Button onClick={() => onOpenChange(false)}>Cerrar</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
