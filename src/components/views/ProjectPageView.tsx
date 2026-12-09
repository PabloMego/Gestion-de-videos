import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ExternalLink,
  Film,
  FolderOpen,
  HardDriveUpload,
  Image as ImageIcon,
  ListTodo,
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
import { VideoTaskBoard } from '@/components/VideoTaskBoard'
import { ClientAvatar } from '@/components/ClientAvatar'
import { UploadDriveDialog } from '@/components/modals/UploadDriveDialog'
import { UploadYouTubeDialog } from '@/components/modals/UploadYouTubeDialog'
import { formatBytes, formatDuration, mediaUrl } from '@/lib/utils'
import type { ProjectStatus, VideoFileInfo } from '@/types/workspace'

interface ProjectPageViewProps {
  clientFolder: string
  clientDisplayName: string
  clientAvatarUrl?: string
  projectFolder: string
  projectPath: string
  status: ProjectStatus
  refreshToken: number
  onBack: () => void
  onChangeStatus: (newStatus: ProjectStatus) => void
}

export function ProjectPageView({
  clientFolder,
  clientDisplayName,
  clientAvatarUrl,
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
  const page = useRef<HTMLDivElement>(null)

  useEffect(() => {
    page.current?.closest('main')?.scrollTo({ top: 0 })
  }, [projectPath])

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
      className="flex flex-col overflow-hidden rounded-lg border border-white/[0.08] bg-surface transition-colors hover:border-white/[0.16]"
    >
      <button
        type="button"
        onClick={() => window.konoApi.openFile(video.filePath)}
        className="group relative aspect-video w-full overflow-hidden bg-inset"
      >
        <VideoThumbnail videoPath={video.filePath} alt={video.fileName} />
        <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all group-hover:bg-black/35 group-hover:opacity-100">
          <span className="flex items-center gap-1.5 rounded-full bg-black/75 px-3 py-1 text-[11px] font-medium text-white">
            <Play className="h-3 w-3" />
            Reproducir
          </span>
        </div>
        {(video.durationSeconds || video.resolution) && (
          <div className="absolute bottom-2 right-2 flex items-center gap-1.5 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] text-foreground">
            {video.resolution && <span>{video.resolution}</span>}
            {video.durationSeconds ? <span>{formatDuration(video.durationSeconds)}</span> : null}
          </div>
        )}
      </button>

      <div className="flex flex-col gap-2.5 p-3">
        <div>
          <p className="truncate text-xs font-medium text-foreground" title={video.fileName}>
            {video.fileName}
          </p>
          <p className="mt-0.5 text-[11px] text-dim">{formatBytes(video.sizeBytes)}</p>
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
    <div ref={page} className="workspace-page max-w-[1240px] space-y-6">
      <header className="space-y-4">
        <div className="flex items-center gap-2 text-xs text-soft">
          <Button size="sm" variant="ghost" onClick={onBack} className="h-7 px-2">
            <ArrowLeft className="h-3.5 w-3.5" />
            {clientDisplayName}
          </Button>
          <span>/</span>
          <span>Proyecto de vídeo</span>
        </div>

        <h1 className="workspace-heading break-words" title={projectPath}>{projectFolder}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTogglePaid}
            className={
              paid
                ? 'h-7 rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25'
                : 'h-7 rounded-md border border-white/[0.1] bg-white/[0.04] px-2.5 text-xs font-medium text-soft transition-colors hover:bg-white/[0.08] hover:text-foreground'
            }
          >
            {paid ? 'Pagado' : 'Sin pagar'}
          </button>

          <Select value={status} onValueChange={(v) => onChangeStatus(v as ProjectStatus)}>
            <SelectTrigger aria-label="Estado del proyecto" className="w-[130px]">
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
      </header>

      <nav aria-label="Secciones del vídeo" className="sticky top-0 z-10 flex flex-wrap gap-1.5 rounded-xl border border-white/[0.08] bg-inset/95 p-1.5 shadow-sm backdrop-blur-md">
        {[
          { id: 'publicacion', label: 'Publicación', icon: ImageIcon },
          { id: 'tareas', label: 'Tareas', icon: ListTodo },
          { id: 'renders', label: 'Renders', icon: Film },
          { id: 'referencias', label: 'Referencias', icon: FolderOpen },
        ].map(({ id, label, icon: Icon }) => (
          <Button
            key={id}
            size="sm"
            variant="ghost"
            onClick={() => document.getElementById(`video-${id}`)?.scrollIntoView({ block: 'start' })}
          >
            <Icon className="h-4 w-4 text-primary" />
            {label}
          </Button>
        ))}
      </nav>

      {/* Título, Miniatura y Preview de YouTube */}
      <section id="video-publicacion" className="workspace-panel grid scroll-mt-14 grid-cols-1 items-start gap-5 p-4 sm:p-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-rows-[auto_1fr]">
        <div className="min-w-0 space-y-4 rounded-xl border border-white/[0.07] bg-inset p-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Publicación en YouTube</h2>
            <p className="mt-0.5 text-xs text-soft">
              Define el título y la miniatura para previsualizar cómo se verá en YouTube.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="youtube-video-title" className="text-xs font-medium text-soft">Título del vídeo</label>
            <div className="flex items-center gap-2">
              <Input
                id="youtube-video-title"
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
            <label className="text-xs font-medium text-soft">Miniatura</label>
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

        {(['compacta', 'grande'] as const).map((size) => (
          <div key={size} className={size === 'grande' ? 'min-w-0 space-y-2 lg:col-start-2 lg:row-start-1 lg:row-span-2' : 'min-w-0 space-y-2 lg:col-start-1 lg:row-start-2'}>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-soft">
              Vista previa de YouTube · {size}
            </h3>
            <div className={size === 'grande' ? 'w-full rounded-xl border border-white/[0.08] bg-[#0F0F0F] p-2.5 shadow-lg shadow-black/20' : 'max-w-[226px] rounded-xl border border-white/[0.08] bg-[#0F0F0F] p-2'}>
              <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-[#1A1A1A]">
                {thumbnailPath ? (
                  <img
                    src={mediaUrl(thumbnailPath)}
                    alt="Miniatura YouTube"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <VideoThumbnail videoPath={primaryVideo?.filePath || null} alt={youtubeTitle} />
                )}
                {!!primaryVideo?.durationSeconds && (
                  <span className="absolute bottom-1.5 right-1.5 rounded-[4px] bg-black/85 px-1 py-0.5 font-sans text-[11px] font-semibold leading-none tracking-tight text-white">
                    {formatDuration(primaryVideo.durationSeconds)}
                  </span>
                )}
              </div>

              <div className="mt-2 flex items-start gap-2">
                {size === 'grande' && (
                  <ClientAvatar name={clientDisplayName} url={clientAvatarUrl} className="h-9 w-9 rounded-full text-sm" />
                )}
                <div className="min-w-0 flex-1">
                  <p className={size === 'grande' ? 'line-clamp-2 break-words text-base font-semibold leading-snug text-[#F1F1F1]' : 'line-clamp-2 break-words text-[13px] font-semibold leading-[1.3] text-[#F1F1F1]'}>
                    {youtubeTitle.trim() || projectFolder}
                  </p>
                  <p className={size === 'grande' ? 'mt-0.5 break-words text-sm text-[#AAAAAA]' : 'mt-1 break-words text-[11px] text-[#AAAAAA]'}>
                    {clientDisplayName}
                  </p>
                </div>
                <MoreVertical className="mt-0.5 h-4 w-4 shrink-0 text-[#AAAAAA]" />
              </div>
            </div>
          </div>
        ))}
      </section>

      <div id="video-tareas" className="scroll-mt-14">
        <VideoTaskBoard key={projectPath} folderName={clientFolder} itemPath={projectPath} />
      </div>

      {/* Vídeos Renderizados */}
      <section id="video-renders" className="scroll-mt-14 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">Vídeos renderizados</h2>
          <span className="text-xs text-dim">
            Carpetas: <code className="font-mono text-soft">Renders/Sin marca de agua</code> y{' '}
            <code className="font-mono text-soft">Renders/Con marca de agua</code>
          </span>
        </div>

        {loadingVideos ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="h-56 animate-pulse rounded-lg bg-surface" />
            <div className="h-56 animate-pulse rounded-lg bg-surface" />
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
                    <h3 className="text-xs font-semibold text-foreground">Sin marca de agua</h3>
                    <p className="text-[11px] text-dim">{normalVideos.length} archivo(s)</p>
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
                  <p className="text-xs text-dim">No hay vídeos en Sin marca de agua</p>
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
                    <h3 className="text-xs font-semibold text-foreground">Con marca de agua</h3>
                    <p className="text-[11px] text-dim">{watermarkVideos.length} archivo(s)</p>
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
                  <p className="text-xs text-dim">No hay vídeos en Con marca de agua</p>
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
      <section id="video-referencias" className="scroll-mt-14 space-y-3 border-t border-white/[0.06] pt-6">
        <h2 className="text-sm font-semibold text-foreground">Referencias del proyecto</h2>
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
