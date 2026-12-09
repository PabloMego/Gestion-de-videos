import { useEffect, useState } from 'react'
import { Check, Copy, ExternalLink, HardDriveUpload } from 'lucide-react'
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

interface UploadDriveDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  filePath: string
  fileName: string
}

export function UploadDriveDialog({
  open,
  onOpenChange,
  filePath,
  fileName,
}: UploadDriveDialogProps) {
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [statusText, setStatusText] = useState('')
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setUploading(false)
      setProgress(0)
      setStatusText('')
      setUploadedUrl(null)
      setErrorMsg(null)
    }
  }, [open, fileName])

  const handleUpload = async () => {
    const uploadId = `gd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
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
      const res = await window.konoApi.uploadToDrive({
        uploadId,
        filePath,
        fileName,
      })
      if (res.success && res.url) {
        setUploadedUrl(res.url)
        toast.success('Archivo subido a Google Drive. Enlace compartible copiado.')
      } else {
        setErrorMsg(res.error || 'No se pudo completar la subida a Google Drive.')
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Error inesperado al subir a Google Drive.')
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
            <HardDriveUpload className="h-4 w-4 text-emerald-500" />
            Subir a Google Drive
          </DialogTitle>
          <DialogDescription className="truncate">{fileName}</DialogDescription>
        </DialogHeader>

        {!uploadedUrl ? (
          <div className="space-y-3">
            <p className="text-xs text-[#9BA1A6]">
              El archivo se subirá a tu cuenta de Google Drive y se generará un enlace público de lectura listo para compartir con el cliente.
            </p>

            {uploading && (
              <div className="space-y-1.5 rounded-lg border border-white/[0.06] bg-[#0E0F12] p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9BA1A6]">{statusText}</span>
                  <span className="font-mono text-[#EDEDEF]">{progress}%</span>
                </div>
                <Progress value={progress} />
              </div>
            )}

            {errorMsg && (
              <div className="rounded-lg border border-red-500/25 bg-red-500/10 p-3 text-xs text-red-300">
                {errorMsg}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
              <Check className="h-4 w-4" />
              Enlace compartible generado y copiado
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
                title="Abrir en Google Drive"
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
              <Button variant="drive" onClick={handleUpload} disabled={uploading}>
                {uploading ? 'Subiendo...' : 'Subir a Drive'}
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
