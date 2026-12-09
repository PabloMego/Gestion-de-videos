import { useCallback, useEffect, useState } from 'react'
import {
  ArrowLeft,
  ExternalLink,
  Film,
  FolderOpen,
  HardDriveUpload,
  Image as ImageIcon,
  MoreVertical,
  Play,
  Save,
  ShieldAlert,
  Trash2,
  Video,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ReferencesGrid } from '@/components/ReferencesGrid'
import { VideoThumbnail } from '@/components/VideoThumbnail'
import { UploadDriveDialog } from '@/components/modals/UploadDriveDialog'
import { UploadYouTubeDialog } from '@/components/modals/UploadYouTubeDialog'
import { formatBytes, formatDuration, mediaUrl } from '@/lib/utils'
import type { ProjectStatus, VideoFileInfo } from '@/types/workspace'

interface ProjectPageViewProps {
  clientFolder: string
  clientDisplayName: string
  projectFolder: string
  projectPath: string
  status: ProjectStatus
  refreshToken: number
  onBack: () => void
  onChangeStatus: (newStatus: ProjectStatus) => void
}

export function ProjectPageView({
  clientDisplayName,
  projectFolder,
  projectPath,
  status,
  refreshToken,
  onBack,
  onChangeStatus,
}: ProjectPageViewProps) {
  const [youtubeTitle, setYoutubeTitle] = useState(projectFolder)
  const [savedTitle, setSavedTitle] = useState(projectFolder)
  const [thumbnailPath, setThumbnailPath] = useState<string | null>(null)
  const [paid, setPaid] = useState(false)
  const [savingMeta, setSavingMeta] = useState(false)

  const [normalVideos, setNormalVideos] = useState<VideoFileInfo[]>([])
  const [watermarkVideos, setWatermarkVideos] = useState<VideoFileInfo[]>([])
  const [loadingVideos, setLoadingVideos] = useState(true)

  const [ytTarget, setYtTarget] = useState<VideoFileInfo | null>(null)
  const [driveTarget, setDriveTarget] = useState<VideoFileInfo | null>(null)

  const loadPage = useCallback(async () => {
    setLoadingVideos(true)
    try {
      const [meta, videos] = await Promise.all([
        window.konoApi.getProjectMeta(projectPath),
        window.konoApi.listProjectVideos(projectPath),
      ])
      setYoutubeTitle(meta.youtubeTitle)
      setSavedTitle(meta.youtubeTitle)
      setThumbnailPath(meta.thumbnailPath)
      setPaid(Boolean(meta.paid))
      setNormalVideos(videos.normal)
      setWatermarkVideos(videos.watermark)
    } catch {
      toast.error('No se pudieron cargar los datos del proyecto.')
    } finally {
      setLoadingVideos(false)
    }
  }, [projectPath])

  useEffect(() => {
    loadPage()
  }, [loadPage, refreshToken])

  const handleSaveTitle = async () => {
    const clean = youtubeTitle.trim() || projectFolder
    setSavingMeta(true)
    try {
      const updated = await window.konoApi.saveProjectMeta(projectPath, { youtubeTitle: clean })
      setYoutubeTitle(updated.youtubeTitle)
      setSavedTitle(updated.youtubeTitle)
      toast.success('Título guardado.')
    } catch {
      toast.error('No se pudo guardar el título.')
    } finally {
      setSavingMeta(false)
    }
  }

  const handleSelectThumbnail = async () => {
    try {
      const chosen = await window.konoApi.selectProjectThumbnail(projectPath)
      if (chosen) {
        setThumbnailPath(chosen)
        toast.success('Miniatura actualizada.')
      }
    } catch {
      toast.error('No se pudo seleccionar la miniatura.')
    }
  }

  const handleClearThumbnail = async () => {
    try {
      await window.konoApi.saveProjectMeta(projectPath, { thumbnailPath: null })
      setThumbnailPath(null)
      toast.success('Miniatura personalizada quitada.')
    } catch {
      toast.error('No se pudo quitar la miniatura.')
    }
  }

  const handleTogglePaid = async () => {
    const next = !paid
    setPaid(next)
    await window.konoApi.saveProjectMeta(projectPath, { paid: next })
    toast.success(next ? 'Vídeo marcado como pagado.' : 'Vídeo marcado como sin pagar.')
  }

  const handleOpenRendersSubfolder = async (subfolder: string) => {
    const target = `${projectPath}\\Renders\\${subfolder}`
    try {
      await window.konoApi.openInExplorer(target)
    } catch {
      await window.konoApi.openInExplorer(projectPath)
    }
  }

  const primaryVideo = normalVideos[0] || watermarkVideos[0] || null
  const titleDirty = youtubeTitle !== savedTitle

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
          <span className="flex items-center gap-1.5 rounded-full bg-black/75 px-3 py-1 text-[11px] font-medium text-white">
            <Play className="h-3 w-3" />
            Reproducir
          </span>
        </div>
        {(video.durationSeconds || video.resolution) && (
          <div className="absolute bottom-2 right-2 flex items-center gap-1.5 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] text-[#EDEDEF]">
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
          <Button size="sm" variant="secondary" onClick={() => window.konoApi.openFile(video.filePath)}>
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
    <div className="mx-auto max-w-5xl space-y-8 p-6">
      {/* Notion-style Top Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
        <div className="flex items-center gap-2 text-xs text-[#9BA1A6]">
          <Button size="sm" variant="ghost" onClick={onBack} className="h-7 px-2">
            <ArrowLeft className="h-3.5 w-3.5" />
            {clientDisplayName}
          </Button>
          <span>/</span>
          <span className="font-medium text-[#EDEDEF]">{projectFolder}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTogglePaid}
            className={
              paid
                ? 'h-7 rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25'
                : 'h-7 rounded-md border border-white/[0.1] bg-white/[0.04] px-2.5 text-xs font-medium text-[#9BA1A6] transition-colors hover:bg-white/[0.08] hover:text-[#EDEDEF]'
            }
          >
            {paid ? 'Pagado' : 'Sin pagar'}
          </button>

          <Select value={status} onValueChange={(v) => onChangeStatus(v as ProjectStatus)}>
            <SelectTrigger className="w-[130px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Pendiente">Pendiente</SelectItem>
              <SelectItem value="Revisión">En revisión</SelectItem>
              <SelectItem value="Pagado">Pagado</SelectItem>
              <SelectItem value="Terminado">Terminado</SelectItem>
            </SelectContent>
          </Select>

          <Button size="sm" variant="secondary" onClick={() => window.konoApi.openInExplorer(projectPath)}>
            <FolderOpen className="h-3.5 w-3.5" />
            Abrir carpeta
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => window.konoApi.openExternalUrl('https://drive.google.com/drive/my-drive')}
          >
            <ExternalLink className="h-3.5 w-3.5 text-emerald-400" />
            Drive
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => window.konoApi.openExternalUrl('https://studio.youtube.com')}
          >
            <ExternalLink className="h-3.5 w-3.5 text-red-400" />
            YT Studio
          </Button>
        </div>
      </div>

      {/* Notion-style Page Title */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#EDEDEF]">{projectFolder}</h1>
        <p className="mt-1 font-mono text-[11px] text-[#6B7280]">{projectPath}</p>
      </div>

      {/* Título, Miniatura y Preview de YouTube */}
      <section className="grid grid-cols-1 gap-6 rounded-xl border border-white/[0.08] bg-[#141519] p-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-6">
          <div>
            <h2 className="text-sm font-semibold text-[#EDEDEF]">Publicación en YouTube</h2>
            <p className="mt-0.5 text-xs text-[#9BA1A6]">
              Define el título y la miniatura para previsualizar cómo se verá en YouTube.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#9BA1A6]">Título del vídeo</label>
            <div className="flex items-center gap-2">
              <Input
                value={youtubeTitle}
                onChange={(e) => setYoutubeTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSaveTitle()}
                placeholder="Escribe el título final del vídeo..."
              />
              <Button size="sm" onClick={handleSaveTitle} disabled={savingMeta || !titleDirty}>
                <Save className="h-3.5 w-3.5" />
                {titleDirty ? 'Guardar' : 'Guardado'}
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#9BA1A6]">Miniatura</label>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" onClick={handleSelectThumbnail}>
                <ImageIcon className="h-3.5 w-3.5" />
                {thumbnailPath ? 'Cambiar miniatura' : 'Elegir miniatura'}
              </Button>
              {thumbnailPath && (
                <Button size="sm" variant="ghost" onClick={handleClearThumbnail}>
                  <Trash2 className="h-3.5 w-3.5 text-red-400" />
                  Quitar
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* YouTube Preview Card */}
        <div className="space-y-2 lg:col-span-6">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
            Vista previa de YouTube
          </span>
          <div className="rounded-xl bg-[#0F0F0F] p-3">
            <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-[#1A1A1A]">
              {thumbnailPath ? (
                <img
                  src={mediaUrl(thumbnailPath)}
                  alt="Miniatura YouTube"
                  className="h-full w-full object-cover"
                />
              ) : (
                <VideoThumbnail videoPath={primaryVideo?.filePath || null} alt={youtubeTitle} />
              )}
              <span className="absolute bottom-2 right-2 rounded-[4px] bg-black/80 px-1.5 py-0.5 font-sans text-[12px] font-semibold leading-none tracking-tight text-white">
                {primaryVideo?.durationSeconds
                  ? formatDuration(primaryVideo.durationSeconds)
                  : '0:00'}
              </span>
            </div>

            <div className="mt-3 flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600/25 text-xs font-bold text-blue-300">
                {clientDisplayName.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-[15px] font-semibold leading-[1.35] text-[#F1F1F1]">
                  {youtubeTitle.trim() || projectFolder}
                </p>
                <p className="mt-1 text-[13px] text-[#AAAAAA]">
                  {clientDisplayName} · 9,4 K visualizaciones · hace 2 h
                </p>
              </div>
              <MoreVertical className="mt-0.5 h-5 w-5 shrink-0 text-[#AAAAAA]" />
            </div>
          </div>
        </div>
      </section>

      {/* Vídeos Renderizados */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#EDEDEF]">Vídeos renderizados</h2>
          <span className="text-xs text-[#6B7280]">
            Carpetas: <code className="font-mono text-[#9BA1A6]">Renders/Sin marca de agua</code> y{' '}
            <code className="font-mono text-[#9BA1A6]">Renders/Con marca de agua</code>
          </span>
        </div>

        {loadingVideos ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="h-56 animate-pulse rounded-lg bg-[#141519]" />
            <div className="h-56 animate-pulse rounded-lg bg-[#141519]" />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Sin marca de agua */}
            <div className="flex flex-col gap-3 rounded-xl border border-blue-500/15 bg-[#12141A] p-4">
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400">
                    <Film className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-[#EDEDEF]">Sin marca de agua</h3>
                    <p className="text-[11px] text-[#6B7280]">{normalVideos.length} archivo(s)</p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 px-2.5 text-[11px]"
                  onClick={() => handleOpenRendersSubfolder('Sin marca de agua')}
                >
                  <FolderOpen className="h-3 w-3" />
                  Abrir carpeta
                </Button>
              </div>
              {normalVideos.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-white/[0.08] bg-[#0D0E12] py-10 text-center">
                  <p className="text-xs text-[#6B7280]">No hay vídeos en Sin marca de agua</p>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-[11px] text-blue-400 hover:text-blue-300"
                    onClick={() => handleOpenRendersSubfolder('Sin marca de agua')}
                  >
                    <FolderOpen className="h-3 w-3" />
                    Abrir carpeta para guardar vídeo
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">{normalVideos.map(renderVideoCard)}</div>
              )}
            </div>

            {/* Con marca de agua */}
            <div className="flex flex-col gap-3 rounded-xl border border-amber-500/20 bg-[#151412] p-4">
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
                    <ShieldAlert className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-[#EDEDEF]">Con marca de agua</h3>
                    <p className="text-[11px] text-[#6B7280]">{watermarkVideos.length} archivo(s)</p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 px-2.5 text-[11px]"
                  onClick={() => handleOpenRendersSubfolder('Con marca de agua')}
                >
                  <FolderOpen className="h-3 w-3" />
                  Abrir carpeta
                </Button>
              </div>
              {watermarkVideos.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-amber-500/15 bg-[#0E0D0C] py-10 text-center">
                  <p className="text-xs text-[#6B7280]">No hay vídeos en Con marca de agua</p>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-[11px] text-amber-400 hover:text-amber-300"
                    onClick={() => handleOpenRendersSubfolder('Con marca de agua')}
                  >
                    <FolderOpen className="h-3 w-3" />
                    Abrir carpeta para guardar vídeo
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">{watermarkVideos.map(renderVideoCard)}</div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Referencias del Proyecto */}
      <section className="space-y-3 border-t border-white/[0.06] pt-6">
        <h2 className="text-sm font-semibold text-[#EDEDEF]">Referencias del proyecto</h2>
        <ReferencesGrid
          targetDir={projectPath}
          emptyMessage="No hay referencias para este proyecto"
          refreshToken={refreshToken}
        />
      </section>

      {ytTarget && (
        <UploadYouTubeDialog
          open={Boolean(ytTarget)}
          onOpenChange={(o) => !o && setYtTarget(null)}
          videoPath={ytTarget.filePath}
          videoName={youtubeTitle.trim() || ytTarget.fileName}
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
    </div>
  )
}
