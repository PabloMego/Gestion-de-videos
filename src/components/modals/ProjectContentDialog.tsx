import { useCallback, useEffect, useState } from 'react'
import {
  ExternalLink,
  Film,
  FolderOpen,
  HardDriveUpload,
  Image as ImageIcon,
  Play,
  ShieldAlert,
  Video,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { VideoThumbnail } from '@/components/VideoThumbnail'
import { UploadYouTubeDialog } from '@/components/modals/UploadYouTubeDialog'
import { UploadDriveDialog } from '@/components/modals/UploadDriveDialog'
import { formatBytes, formatDuration } from '@/lib/utils'
import type { VideoFileInfo } from '@/types/workspace'

interface ProjectContentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectPath: string
  projectName: string
  onOpenReferences?: () => void
  refreshToken?: number
}

export function ProjectContentDialog({
  open,
  onOpenChange,
  projectPath,
  projectName,
  onOpenReferences,
  refreshToken = 0,
}: ProjectContentDialogProps) {
  const [normalVideos, setNormalVideos] = useState<VideoFileInfo[]>([])
  const [watermarkVideos, setWatermarkVideos] = useState<VideoFileInfo[]>([])
  const [loading, setLoading] = useState(true)

  const [ytTarget, setYtTarget] = useState<VideoFileInfo | null>(null)
  const [driveTarget, setDriveTarget] = useState<VideoFileInfo | null>(null)

  const loadVideos = useCallback(async () => {
    if (!projectPath) return
    setLoading(true)
    try {
      const res = await window.konoApi.listProjectVideos(projectPath)
      setNormalVideos(res.normal)
      setWatermarkVideos(res.watermark)
    } catch {
      toast.error('No se pudieron leer los vídeos del proyecto.')
    } finally {
      setLoading(false)
    }
  }, [projectPath])

  useEffect(() => {
    if (open) {
      loadVideos()
    }
  }, [open, loadVideos, refreshToken])

  const renderVideoCard = (video: VideoFileInfo) => (
    <div
      key={video.filePath}
      className="flex flex-col overflow-hidden rounded-lg border border-white/[0.08] bg-[#16171B] transition-colors hover:border-white/[0.16]"
    >
      <button
        type="button"
        onClick={() => window.konoApi.openFile(video.filePath)}
        className="group relative aspect-video w-full overflow-hidden bg-[#0E0F12]"
      >
        <VideoThumbnail videoPath={video.filePath} alt={video.fileName} />
        <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all group-hover:bg-black/35 group-hover:opacity-100">
          <span className="flex items-center gap-1.5 rounded-full bg-black/75 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
            <Play className="h-3 w-3" />
            Reproducir
          </span>
        </div>
        {(video.durationSeconds || video.resolution) && (
          <div className="absolute bottom-2 right-2 flex items-center gap-1.5 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] text-[#EDEDEF] backdrop-blur-sm">
            {video.resolution && <span>{video.resolution}</span>}
            {video.durationSeconds ? <span>{formatDuration(video.durationSeconds)}</span> : null}
          </div>
        )}
      </button>

      <div className="flex flex-col gap-2.5 p-3">
        <div>
          <p className="truncate text-xs font-medium text-[#EDEDEF]" title={video.fileName}>
            {video.fileName}
          </p>
          <p className="mt-0.5 text-[11px] text-[#6B7280]">{formatBytes(video.sizeBytes)}</p>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => window.konoApi.openFile(video.filePath)}
          >
            <Play className="h-3 w-3" />
            Ver
          </Button>
          <Button size="sm" variant="youtube" onClick={() => setYtTarget(video)}>
            <Video className="h-3 w-3" />
            YouTube
          </Button>
          <Button size="sm" variant="drive" onClick={() => setDriveTarget(video)}>
            <HardDriveUpload className="h-3 w-3" />
            Drive
          </Button>
        </div>
      </div>
    </div>
  )

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[88vh] max-w-5xl flex-col overflow-hidden">
          <DialogHeader className="pr-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <DialogTitle className="text-base">{projectName}</DialogTitle>
                <DialogDescription className="mt-0.5 truncate">{projectPath}</DialogDescription>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => window.konoApi.openInExplorer(projectPath)}
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  Abrir carpeta
                </Button>
                {onOpenReferences && (
                  <Button size="sm" variant="secondary" onClick={onOpenReferences}>
                    <ImageIcon className="h-3.5 w-3.5" />
                    Referencias
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    window.konoApi.openExternalUrl('https://drive.google.com/drive/my-drive')
                  }
                >
                  <ExternalLink className="h-3.5 w-3.5 text-emerald-400" />
                  Google Drive
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => window.konoApi.openExternalUrl('https://studio.youtube.com')}
                >
                  <ExternalLink className="h-3.5 w-3.5 text-red-400" />
                  YouTube Studio
                </Button>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto pr-1 space-y-3">
            <div className="rounded-lg border border-blue-500/15 bg-blue-500/5 px-3.5 py-2.5 text-xs text-[#9BA1A6]">
              Guarda tus exportaciones en{' '}
              <code className="rounded bg-white/[0.08] px-1 py-0.5 font-mono text-[11px] text-[#EDEDEF]">Renders/Sin marca de agua</code>{' '}
              o{' '}
              <code className="rounded bg-white/[0.08] px-1 py-0.5 font-mono text-[11px] text-[#EDEDEF]">Renders/Con marca de agua</code>{' '}
              (también se detectan vídeos en la raíz del proyecto).
            </div>

            {loading ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="h-64 animate-pulse rounded-lg bg-[#16171B]" />
                <div className="h-64 animate-pulse rounded-lg bg-[#16171B]" />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {/* Vídeos Normales */}
                <div className="space-y-3 rounded-xl border border-white/[0.06] bg-[#111215] p-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-xs font-semibold text-[#EDEDEF]">
                      <Film className="h-3.5 w-3.5 text-blue-400" />
                      Vídeos normales
                    </h3>
                    <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] text-[#9BA1A6]">
                      {normalVideos.length}
                    </span>
                  </div>

                  {normalVideos.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-white/[0.06] py-12 text-center text-xs text-[#6B7280]">
                      No hay vídeos sin marca de agua en esta carpeta
                    </div>
                  ) : (
                    <div className="space-y-3">{normalVideos.map(renderVideoCard)}</div>
                  )}
                </div>

                {/* Vídeos con Marca de Agua */}
                <div className="space-y-3 rounded-xl border border-white/[0.06] bg-[#111215] p-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-xs font-semibold text-[#EDEDEF]">
                      <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                      Vídeos con marca de agua (MA)
                    </h3>
                    <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] text-[#9BA1A6]">
                      {watermarkVideos.length}
                    </span>
                  </div>

                  {watermarkVideos.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-white/[0.06] py-12 text-center text-xs text-[#6B7280]">
                      No hay vídeos con "MA" en el nombre
                    </div>
                  ) : (
                    <div className="space-y-3">{watermarkVideos.map(renderVideoCard)}</div>
                  )}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {ytTarget && (
        <UploadYouTubeDialog
          open={Boolean(ytTarget)}
          onOpenChange={(o) => !o && setYtTarget(null)}
          videoPath={ytTarget.filePath}
          videoName={ytTarget.fileName}
        />
      )}

      {driveTarget && (
        <UploadDriveDialog
          open={Boolean(driveTarget)}
          onOpenChange={(o) => !o && setDriveTarget(null)}
          filePath={driveTarget.filePath}
          fileName={driveTarget.fileName}
        />
      )}
    </>
  )
}
