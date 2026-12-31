import { ClientProfilePanel } from '@/components/ProductionPanels'
import { MotionWorkspacePanel } from '@/components/MotionWorkspacePanel'
import { ReviewManagementPanel } from '@/components/ReviewManagementPanel'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Film,
  FolderOpen,
  HardDriveUpload,
  Image as ImageIcon,
  ListTodo,
  Link2,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Video,
} from 'lucide-react'
import { motion } from 'motion/react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import { Input } from '@/components/ui/input'

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ReferencesGrid } from '@/components/ReferencesGrid'
import { ClientChannels } from '@/components/ClientChannels'
import { ClientAvatar } from '@/components/ClientAvatar'
import { VideoThumbnail } from '@/components/VideoThumbnail'
import { VideoTaskBoard } from '@/components/VideoTaskBoard'
import { ProjectPageView } from '@/components/views/ProjectPageView'
import { ProjectContentDialog } from '@/components/modals/ProjectContentDialog'
import { ReferencesDialog } from '@/components/modals/ReferencesDialog'
import { UploadDriveDialog } from '@/components/modals/UploadDriveDialog'
import { UploadYouTubeDialog } from '@/components/modals/UploadYouTubeDialog'
import { CompletedPublicationDialog } from '@/components/modals/CompletedPublicationDialog'
import { formatBytes, mediaUrl, statusLabel, projectDisplayName } from '@/lib/utils'
import { clickPackSlot, resizePack, syncPackApprovals, MAX_PACK_SIZE, type PackProgress } from '@/lib/packProgress'
import type {
  ClientInfo,
  CompletedVideoInfo,
  ProjectInfo,
  ProjectStatus,
} from '@/types/workspace'

interface ClientViewProps {
  client: ClientInfo
  requestedProjectFolder: string | null
  onClearRequestedProject: () => void
  refreshToken: number
  onWorkspaceMutated: () => void
  onClientRenamed: (newFolderName: string) => void
  onRequestDeleteClient: (client: ClientInfo) => void
}

function getStatusBadgeVariant(status: ProjectStatus) {
  switch (status) {
    case 'Pendiente':
      return 'pendiente'
    case 'Revisión':
      return 'revision'
    case 'Pagado':
      return 'pagado'
    case 'Terminado':
      return 'terminado'
  }
}

export function ClientView({
  client,
  requestedProjectFolder,
  onClearRequestedProject,
  refreshToken,
  onWorkspaceMutated,
  onClientRenamed,
  onRequestDeleteClient,
}: ClientViewProps) {
  const [pendingProjects, setPendingProjects] = useState<ProjectInfo[]>([])
  const [completedItems, setCompletedItems] = useState<CompletedVideoInfo[]>([])
  const [loading, setLoading] = useState(true)

  const [newProjectName, setNewProjectName] = useState('')
  const [creatingProject, setCreatingProject] = useState(false)

  // Notes state
  const [notes, setNotes] = useState('')
  const [savedNotes, setSavedNotes] = useState('')
  const [savingNotes, setSavingNotes] = useState(false)

  // Motion Graphics state
  const [mgFolderPath, setMgFolderPath] = useState('')
  const [mgDesc, setMgDesc] = useState('')
  const [savedMgDesc, setSavedMgDesc] = useState('')
  const [savingMgDesc, setSavingMgDesc] = useState(false)
  const [mgFiles, setMgFiles] = useState<
    Array<{ fileName: string; filePath: string; sizeBytes: number }>
  >([])

  // Client Pack state
  const [approvedPack, setApprovedPack] = useState(0)
  const [savingPack, setSavingPack] = useState(false)
  const [confirmRemovePack, setConfirmRemovePack] = useState(false)
  const packSaveLock = useRef(false)
  const [pack, setPack] = useState<{ total: number; completed: number; paid?: boolean }>({
    total: 0,
    completed: 0,
    paid: false,
  })

  // Active project page (Notion-style) & modals
  const [activeProjectPage, setActiveProjectPage] = useState<ProjectInfo | null>(null)
  const [contentModal, setContentModal] = useState<{ path: string; name: string } | null>(null)
  const [refsModal, setRefsModal] = useState<{ path: string; name: string } | null>(null)
  const [ytTarget, setYtTarget] = useState<{ path: string; name: string; title?: string } | null>(null)
  const [publicationTarget, setPublicationTarget] = useState<CompletedVideoInfo | null>(null)
  const [taskTarget, setTaskTarget] = useState<CompletedVideoInfo | null>(null)
  const [driveTarget, setDriveTarget] = useState<{ path: string; name: string } | null>(null)

  // Confirmations
  const [confirmFinish, setConfirmFinish] = useState<ProjectInfo | null>(null)
  const [confirmRestore, setConfirmRestore] = useState<CompletedVideoInfo | null>(null)
  const [confirmDeleteProj, setConfirmDeleteProj] = useState<ProjectInfo | null>(null)
  const [confirmDeleteCompleted, setConfirmDeleteCompleted] = useState<CompletedVideoInfo | null>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)

  // Rename client dialog
  const [renameOpen, setRenameOpen] = useState(false)
  const [renameValue, setRenameValue] = useState(client.displayName)
  const [renaming, setRenaming] = useState(false)

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = renameValue.trim()
    if (!clean || renaming) return
    setRenaming(true)
    try {
      const updated = await window.konoApi.renameClient(client.folderName, clean)
      toast.success(`Cliente renombrado a "${updated.folderName}".`)
      setRenameOpen(false)
      onClientRenamed(updated.folderName)
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : 'No se pudo renombrar el cliente.'
      toast.error(raw.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, ''))
    } finally {
      setRenaming(false)
    }
  }

  const loadClientData = useCallback(async () => {
    setLoading(true)
    try {
      const [projRes, notesRes, mgRes, packRes, approvedRes] = await Promise.all([
        window.konoApi.listProjects(client.folderName),
        window.konoApi.getClientNotes(client.folderName),
        window.konoApi.getMotionGraphics(client.folderName),
        window.konoApi.getClientPack(client.folderName),
        window.konoApi.getApprovedPackCount(client.folderName),
      ])
      setPendingProjects(projRes.pending)
      setCompletedItems(projRes.completed)
      setNotes(notesRes)
      setSavedNotes(notesRes)
      setMgFolderPath(mgRes.folderPath)
      setMgDesc(mgRes.description)
      setSavedMgDesc(mgRes.description)
      setMgFiles(mgRes.files)
      setPack(packRes)
      setApprovedPack(approvedRes)
    } catch {
      toast.error('No se pudieron cargar los proyectos del cliente.')
    } finally {
      setLoading(false)
    }
  }, [client.folderName])

  useEffect(() => {
    loadClientData()
  }, [loadClientData, refreshToken])

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = newProjectName.trim()
    if (!clean || creatingProject) return
    setCreatingProject(true)
    try {
      await window.konoApi.createProject(client.folderName, clean)
      setNewProjectName('')
      toast.success(`Proyecto "${clean}" creado con sus subcarpetas.`)
      await loadClientData()
      onWorkspaceMutated()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'No se pudo crear el proyecto.')
    } finally {
      setCreatingProject(false)
    }
  }

  const handleImportCompleted = async () => {
    try {
      const count = await window.konoApi.importCompletedVideos(client.folderName)
      if (count > 0) {
        toast.success(`Se importaron ${count} vídeo(s) terminado(s).`)
        await loadClientData()
        onWorkspaceMutated()
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al importar vídeos.')
    }
  }

  const handleStatusChange = async (project: ProjectInfo, nextStatus: ProjectStatus) => {
    if (nextStatus === 'Terminado') {
      setConfirmFinish(project)
      return
    }
    try {
      await window.konoApi.setProjectStatus(client.folderName, project.folderName, nextStatus)
      toast.success(`Estado actualizado a ${statusLabel(nextStatus)}.`)
      await loadClientData()
      onWorkspaceMutated()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cambiar el estado.')
    }
  }

  const handleConfirmFinish = async () => {
    if (!confirmFinish) return
    setConfirmBusy(true)
    try {
      await window.konoApi.setProjectStatus(
        client.folderName,
        confirmFinish.folderName,
        'Terminado'
      )
      toast.success(`"${confirmFinish.folderName}" movido a Terminados correctamente.`)
      setConfirmFinish(null)
      await loadClientData()
      onWorkspaceMutated()
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : 'Error al finalizar el proyecto.'
      const clean = raw.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '')
      toast.error(clean)
    } finally {
      setConfirmBusy(false)
    }
  }

  const handleConfirmRestore = async () => {
    if (!confirmRestore) return
    setConfirmBusy(true)
    try {
      await window.konoApi.restoreProjectToPending(client.folderName, confirmRestore.name)
      toast.success(`"${confirmRestore.name}" restaurado a Pendientes.`)
      setConfirmRestore(null)
      await loadClientData()
      onWorkspaceMutated()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al restaurar el proyecto.')
    } finally {
      setConfirmBusy(false)
    }
  }

  const handleConfirmDeleteProject = async () => {
    if (!confirmDeleteProj) return
    setConfirmBusy(true)
    try {
      await window.konoApi.deleteProject(client.folderName, confirmDeleteProj.folderName)
      toast.success('Proyecto eliminado.')
      setConfirmDeleteProj(null)
      await loadClientData()
      onWorkspaceMutated()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar el proyecto.')
    } finally {
      setConfirmBusy(false)
    }
  }

  const handleConfirmDeleteCompleted = async () => {
    if (!confirmDeleteCompleted) return
    setConfirmBusy(true)
    try {
      await window.konoApi.deleteCompletedItem(
        client.folderName,
        confirmDeleteCompleted.path,
        confirmDeleteCompleted.name
      )
      toast.success('Elemento eliminado.')
      setConfirmDeleteCompleted(null)
      await loadClientData()
      onWorkspaceMutated()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar el elemento.')
    } finally {
      setConfirmBusy(false)
    }
  }

  const handleSaveNotes = useCallback(async () => {
    setSavingNotes(true)
    try {
      await window.konoApi.saveClientNotes(client.folderName, notes)
      setSavedNotes(notes)
      toast.success('Notas guardadas.')
    } catch {
      toast.error('No se pudieron guardar las notas.')
    } finally {
      setSavingNotes(false)
    }
  }, [client.folderName, notes])

  const notesDirty = notes !== savedNotes
  const mgDescDirty = mgDesc !== savedMgDesc

  const updatePack = async (next: PackProgress) => {
    if (packSaveLock.current) return false
    packSaveLock.current = true
    setSavingPack(true)
    try {
      const saved = await window.konoApi.saveClientPack(client.folderName, {
        ...next,
        paid: next.total > 0 && (next.paid ?? pack.paid ?? false),
      })
      setPack(saved)
      return true
    } catch {
      toast.error('No se pudo actualizar el pack.')
      return false
    } finally {
      packSaveLock.current = false
      setSavingPack(false)
    }
  }

  const handleSaveMgDesc = useCallback(async () => {
    setSavingMgDesc(true)
    try {
      await window.konoApi.saveMotionGraphicsDescription(client.folderName, mgDesc)
      setSavedMgDesc(mgDesc)
      toast.success('Descripción de Motion Graphics guardada.')
    } catch {
      toast.error('No se pudo guardar la descripción.')
    } finally {
      setSavingMgDesc(false)
    }
  }, [client.folderName, mgDesc])

  const liveProj = pendingProjects.find((p) => p.folderName === (requestedProjectFolder ?? activeProjectPage?.folderName)) ?? activeProjectPage
  const closeProject = () => {
    onClearRequestedProject()
    setActiveProjectPage(null)
  }

  if (requestedProjectFolder && loading && !liveProj) {
    return <div role="status" className="workspace-page text-sm text-soft">Abriendo proyecto…</div>
  }

  if (liveProj) {
    return (
      <>
        <ProjectPageView
          clientFolder={client.folderName}
          clientDisplayName={client.displayName}
          clientAvatarUrl={client.avatarUrl}
          projectFolder={liveProj.folderName}
          projectPath={liveProj.path}
          status={liveProj.status}
          refreshToken={refreshToken}
          onBack={closeProject}
          onChangeStatus={(nextStatus) => handleStatusChange(liveProj, nextStatus)}
        />
        <ConfirmDialog
          open={Boolean(confirmFinish)}
          onOpenChange={(o) => !o && setConfirmFinish(null)}
          title="Marcar proyecto como terminado"
          description={`¿Marcar "${confirmFinish?.folderName}" como terminado? Se moverá el vídeo final (si existe) a la carpeta Hechos y se archivará la carpeta completa del proyecto.`}
          confirmLabel="Finalizar proyecto"
          loading={confirmBusy}
          onConfirm={async () => {
            await handleConfirmFinish()
            closeProject()
          }}
        />
      </>
    )
  }

  return (
    <div className="workspace-page space-y-5">
      {/* Client Header */}
      <header className="workspace-panel flex flex-wrap items-center justify-between gap-4 bg-gradient-to-br from-brand-lilac/30 to-surface p-5 lg:p-6">
        <div className="flex min-w-0 items-center gap-3">
          <ClientAvatar name={client.displayName} url={client.avatarUrl} className="h-14 w-14 rounded-xl text-xl" />
          <div className="min-w-0">
            <h1 className="workspace-heading truncate">
              {client.displayName}
            </h1>
            <p title={client.path} className="mt-1 truncate text-sm text-soft">
              {pendingProjects.length} pendientes <span className="px-1 text-dim">·</span> {completedItems.length} terminados
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setRenameValue(client.displayName)
              setRenameOpen(true)
            }}
          >
            <Pencil className="h-3.5 w-3.5" />
            Renombrar
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => window.konoApi.openInExplorer(client.path)}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Abrir carpeta
          </Button>
          <details className="relative">
            <summary className="cursor-pointer rounded-lg border border-border px-3 py-2 text-xs font-semibold text-soft">Más opciones</summary>
            <div className="absolute right-0 z-30 mt-1 rounded-xl border border-border bg-popover p-2 shadow-lg"><Button
            size="sm"
            variant="destructive"
            onClick={() => onRequestDeleteClient(client)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Eliminar cliente
          </Button></div>
          </details>
        </div>
      </header>

      {/* Quick Action Bar */}
      <div className="workspace-panel flex flex-wrap items-center gap-3 p-3">
        <form onSubmit={handleCreateProject} className="flex min-w-[240px] flex-1 items-center gap-2">
          <Input
            aria-label="Nombre del nuevo vídeo"
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            placeholder="Nombre del nuevo vídeo"
            className="flex-1"
          />
          <Button type="submit" disabled={!newProjectName.trim() || creatingProject}>
            <Plus className="h-3.5 w-3.5" />
            {creatingProject ? 'Creando…' : 'Crear vídeo'}
          </Button>
        </form>

        <div className="h-5 w-px bg-line/[0.08] hidden sm:block" />

        <Button variant="secondary" onClick={handleImportCompleted}>
          <Upload className="h-3.5 w-3.5" />
          Importar vídeo terminado
        </Button>
      </div>

      {/* Client Workspace Tabs */}
      <Tabs defaultValue="pendientes" className="w-full">
        <TabsList>
          <TabsTrigger value="pendientes">
            <Clock className="h-3.5 w-3.5" />
            Pendientes ({pendingProjects.length})
          </TabsTrigger>
          <TabsTrigger value="terminados">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Terminados ({completedItems.length})
          </TabsTrigger>
          <TabsTrigger value="ficha">
            <Link2 className="h-3.5 w-3.5" />
            Ficha del cliente
          </TabsTrigger>
          <TabsTrigger value="valoraciones">
            <Star className="h-3.5 w-3.5" />
            Valoraciones
          </TabsTrigger>
          <TabsTrigger value="referencias">
            <ImageIcon className="h-3.5 w-3.5" />
            Referencias
          </TabsTrigger>
          <TabsTrigger value="notas">
            <FileText className="h-3.5 w-3.5" />
            Notas
            {notesDirty && <span className="ml-1 h-1.5 w-1.5 rounded-full bg-amber-400" />}
          </TabsTrigger>
          <TabsTrigger value="motion-graphics">
            <Sparkles className="h-3.5 w-3.5" />
            Motion Graphics
            {mgDescDirty && <span className="ml-1 h-1.5 w-1.5 rounded-full bg-amber-400" />}
          </TabsTrigger>
        </TabsList>

        {/* TAB: PENDIENTES */}
        <TabsContent value="pendientes">
          {loading ? (
            <div className="space-y-2.5">
              {[1, 2].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-lg bg-surface" />
              ))}
            </div>
          ) : pendingProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line/[0.08] bg-inset py-14 text-center">
              <Film className="mb-2.5 h-8 w-8 text-dim" />
              <p className="text-xs font-medium text-soft">No hay proyectos pendientes</p>
              <p className="mt-1 text-[11px] text-dim">
                Escribe un nombre arriba y pulsa "Nuevo proyecto" para generar todas sus carpetas.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {pendingProjects.map((proj, idx) => (
                <ContextMenu key={proj.folderName}>
                  <ContextMenuTrigger asChild>
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.15, delay: Math.min(idx * 0.02, 0.2) }}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line/[0.08] bg-surface p-3.5 transition-colors hover:border-line/[0.16]"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3.5">
                        <button
                          type="button"
                          onClick={() => setActiveProjectPage(proj)}
                          className="h-16 w-28 shrink-0 overflow-hidden rounded-lg border border-line/[0.08] bg-canvas"
                          title="Abrir página del proyecto"
                        >
                          {proj.customThumbnailPath ? (
                            <img
                              src={mediaUrl(proj.customThumbnailPath)}
                              alt={projectDisplayName(proj.folderName,client.displayName)}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <VideoThumbnail
                              videoPath={proj.previewVideoPath}
                              alt={proj.folderName}
                            />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-medium text-foreground">
                              {projectDisplayName(proj.folderName,client.displayName)}
                            </span>
                            <Badge variant={getStatusBadgeVariant(proj.status)}>
                              Producción: {proj.details?.production || statusLabel(proj.status)}
                            </Badge>
                            <span className="rounded-full bg-line/5 px-2 py-1 text-[10px] text-soft">Pago: {proj.details?.payment || (proj.paid ? 'Pagado' : 'Pendiente')}</span>
                          </div>
                          <p className="mt-1 text-xs text-dim">
                            {proj.videoCount}{' '}
                            {proj.videoCount === 1 ? 'render' : 'renders'}
                            {proj.hasWatermarkVideo ? ' · Incluye versión MA' : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => window.konoApi.openInExplorer(proj.path)}
                          title="Abrir carpeta"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          Abrir
                        </Button>

                        <Button
                          size="sm"
                          onClick={() => setActiveProjectPage(proj)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Abrir página
                        </Button>

                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            setRefsModal({ path: proj.path, name: projectDisplayName(proj.folderName,client.displayName) })
                          }
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          Referencias
                        </Button>

                        <Button
                          size="icon"
                          variant="destructive"
                          className="h-8 w-8"
                          onClick={() => setConfirmDeleteProj(proj)}
                          title="Eliminar proyecto"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </motion.div>
                  </ContextMenuTrigger>

                  <ContextMenuContent>
                    <ContextMenuItem
                      onClick={() => setContentModal({ path: proj.path, name: projectDisplayName(proj.folderName,client.displayName) })}
                    >
                      <Eye className="h-3.5 w-3.5 text-soft" />
                      Ver contenido
                    </ContextMenuItem>
                    <ContextMenuItem
                      onClick={() => setRefsModal({ path: proj.path, name: projectDisplayName(proj.folderName,client.displayName) })}
                    >
                      <ImageIcon className="h-3.5 w-3.5 text-soft" />
                      Referencias del proyecto
                    </ContextMenuItem>
                    <ContextMenuItem onClick={() => window.konoApi.openInExplorer(proj.path)}>
                      <FolderOpen className="h-3.5 w-3.5 text-soft" />
                      Abrir en Explorador
                    </ContextMenuItem>
                    <ContextMenuSeparator />
                    <ContextMenuItem destructive onClick={() => setConfirmDeleteProj(proj)}>
                      <Trash2 className="h-3.5 w-3.5" />
                      Eliminar proyecto
                    </ContextMenuItem>
                  </ContextMenuContent>
                </ContextMenu>
              ))}
            </div>
          )}
        </TabsContent>

        {/* TAB: TERMINADOS */}
        <TabsContent value="terminados">
          {completedItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line/[0.08] bg-inset py-14 text-center">
              <CheckCircle2 className="mb-2.5 h-8 w-8 text-dim" />
              <p className="text-xs font-medium text-soft">No hay vídeos o proyectos terminados</p>
              <p className="mt-1 text-[11px] text-dim">
                Cambia un proyecto a "Terminado" o importa un vídeo terminado desde el botón superior.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {completedItems.map((item) =>
                item.type === 'file' ? (
                  <div
                    key={item.path}
                    className="flex flex-col overflow-hidden rounded-xl border border-line/[0.08] bg-surface transition-colors hover:border-line/[0.16]"
                  >
                    <button
                      type="button"
                      onClick={() => window.konoApi.openFile(item.path)}
                      className="group relative aspect-video w-full overflow-hidden bg-canvas"
                    >
                      {item.publication?.thumbnailPath ? (
                        <img src={mediaUrl(item.publication.thumbnailPath)} alt="" className="h-full w-full object-cover" />
                      ) : <VideoThumbnail videoPath={item.path} alt={item.name} />}
                      <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all group-hover:bg-black/35 group-hover:opacity-100">
                        <span className="flex items-center gap-1.5 rounded-full bg-black/75 px-3 py-1 text-[11px] font-medium text-white">
                          <Play className="h-3 w-3" />
                          Reproducir
                        </span>
                      </div>
                    </button>

                    <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                      <div>
                        <p className="line-clamp-2 break-words text-sm font-medium text-foreground" title={item.publication?.youtubeTitle ?? item.name}>
                          {item.publication?.youtubeTitle ?? item.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-dim">
                          Vídeo terminado · {formatBytes(item.sizeBytes)}
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex flex-wrap gap-1.5">
                          <Button size="sm" variant="outline" className="flex-1" onClick={() => setPublicationTarget(item)}>
                            <Pencil className="h-3.5 w-3.5" />
                            Título y miniatura
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setTaskTarget(item)}>
                            <ListTodo className="h-3.5 w-3.5" />
                            Tareas
                          </Button>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            className="flex-1"
                            onClick={() => window.konoApi.openFile(item.path)}
                          >
                            <Play className="h-3 w-3" />
                            Reproducir
                          </Button>
                          <Button
                            size="icon"
                            variant="secondary"
                            className="h-7 w-7"
                            onClick={() => window.konoApi.openInExplorer(`${client.path}\\Hechos`)}
                            title="Abrir carpeta Hechos"
                          >
                            <FolderOpen className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="destructive"
                            className="h-7 w-7"
                            onClick={() => setConfirmDeleteCompleted(item)}
                            title="Eliminar vídeo"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <Button
                            size="sm"
                            variant="youtube"
                            onClick={() => setYtTarget({ path: item.path, name: item.name, title: item.publication?.youtubeTitle })}
                          >
                            <Video className="h-3 w-3" />
                            YouTube
                          </Button>
                          <Button
                            size="sm"
                            variant="drive"
                            onClick={() => setDriveTarget({ path: item.path, name: item.name })}
                          >
                            <HardDriveUpload className="h-3 w-3" />
                            Drive
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    key={item.path}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-violet-500/20 bg-surface p-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="terminado">Proyecto archivado</Badge>
                        <Button
                          size="sm"
                          variant="ghost"
                          className={item.paid ? 'text-status-success' : 'text-status-warn'}
                          title={item.paid ? 'Marcar como sin pagar' : 'Marcar como pagado'}
                          onClick={async () => {
                            try {
                              const saved = await window.konoApi.saveProjectMeta(item.path, { paid: !item.paid })
                              setCompletedItems((items) => items.map((entry) => entry.path === item.path ? { ...entry, paid: saved.paid } : entry))
                            } catch {
                              toast.error('No se pudo actualizar el pago.')
                            }
                          }}
                        >
                          {item.paid ? 'Pagado' : 'Sin pagar'}
                        </Button>
                      </div>
                      {item.publication?.thumbnailPath && (
                        <img src={mediaUrl(item.publication.thumbnailPath)} alt="" className="aspect-video w-full rounded-lg object-cover" />
                      )}
                      <p className="line-clamp-2 break-words text-sm font-medium text-foreground" title={item.publication?.youtubeTitle ?? item.name}>
                        {item.publication?.youtubeTitle ?? item.name}
                      </p>
                      <p className="mt-0.5 text-xs text-soft">
                        {item.videoCount || 0} vídeos en la carpeta archivada
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap gap-1.5">
                        <Button size="sm" variant="outline" className="flex-1" onClick={() => setPublicationTarget(item)}>
                          <Pencil className="h-3.5 w-3.5" />
                          Título y miniatura
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setTaskTarget(item)}>
                          <ListTodo className="h-3.5 w-3.5" />
                          Tareas
                        </Button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => window.konoApi.openInExplorer(item.path)}
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          Abrir carpeta
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setContentModal({ path: item.path, name: item.name })}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Ver contenido
                        </Button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          onClick={() => setConfirmRestore(item)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Volver a pendiente
                        </Button>
                        <Button
                          size="icon"
                          variant="destructive"
                          className="h-7 w-7"
                          onClick={() => setConfirmDeleteCompleted(item)}
                          title="Eliminar proyecto archivado"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent value="ficha">
          <div className="grid items-start gap-4 xl:grid-cols-2">
            <div className="space-y-4">
            <ClientChannels key={client.folderName} folderName={client.folderName} />

            {/* Client Pack Tracker */}
            <section className="space-y-3 rounded-xl border border-line/[0.08] bg-surface p-4">
              <h2 className="text-sm font-semibold text-foreground">Pack de vídeos</h2>
              {pack.total === 0 ? (
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-soft">
                    {pendingProjects.length ? 'Este cliente trabaja por vídeo.' : 'Cliente sin proyecto activo.'} Añade un pack cuando lo contrate.
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[3, 4, 5, 10].map((n) => (
                      <Button
                        key={n}
                        size="sm"
                        variant="secondary"
                        className="h-7 px-2.5 text-[11px]"
                        disabled={savingPack || loading}
                        onClick={() => updatePack({ total: n, completed: 0, paid: false })}
                      >
                        Pack de {n}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex w-full flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Marcar vídeos entregados">
                        {Array.from({ length: pack.total }, (_, i) => i + 1).map((num) => {
                          const done = num <= pack.completed
                          const next = clickPackSlot(pack, num)
                          return (
                            <button
                              key={num}
                              type="button"
                              disabled={savingPack || loading}
                              onClick={() => updatePack(next)}
                              title={`Marcar ${next.completed} entregados`}
                              aria-label={`Vídeo ${num}: ${done ? 'entregado' : 'pendiente'}. Marcar ${next.completed} entregados`}
                              aria-pressed={done}
                              className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold ring-1 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current disabled:cursor-not-allowed disabled:opacity-60 ${done ? 'bg-emerald-500/20 text-status-success ring-emerald-500/40 hover:bg-emerald-500/30' : 'bg-line/5 text-dim ring-line/10 hover:bg-line/10 hover:text-foreground'}`}
                            >
                              {num}
                            </button>
                          )
                        })}
                      </div>
                      <span className="text-xs font-mono text-soft" aria-live="polite">
                        {pack.completed} de {pack.total} entregados
                      </span>
                      <button
                        type="button"
                        disabled={savingPack || loading}
                        onClick={() => updatePack({ ...pack, paid: !pack.paid })}
                        className={pack.paid
                          ? 'rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-status-success transition-colors hover:bg-emerald-500/25 disabled:opacity-60'
                          : 'rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-status-warn transition-colors hover:bg-amber-500/20 disabled:opacity-60'}
                      >
                        {pack.paid ? 'Pack pagado' : 'Pack sin pagar'}
                      </button>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                        disabled={savingPack || loading || pack.total <= Math.max(1, pack.completed)}
                        onClick={() => updatePack(resizePack(pack, pack.total - 1))}
                        title={pack.total <= pack.completed ? 'No se pueden quitar vídeos ya entregados' : 'Reducir tamaño del pack'}
                      >
                        -1
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                        disabled={savingPack || loading || pack.total >= MAX_PACK_SIZE}
                        onClick={() => updatePack(resizePack(pack, pack.total + 1))}
                        title="Aumentar tamaño del pack"
                      >
                        +1
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-[11px] text-status-danger hover:text-status-danger"
                        disabled={savingPack || loading}
                        onClick={() => setConfirmRemovePack(true)}
                      >
                        Quitar
                      </Button>
                    </div>
                  </div>
                  <p className="text-xs text-soft">Pulsa un número para actualizar los entregados. Pulsa el último entregado para desmarcarlo. Se guarda al instante.</p>
                  <div role="progressbar" aria-label="Vídeos entregados del pack" aria-valuemin={0} aria-valuemax={pack.total} aria-valuenow={pack.completed} className="h-1.5 overflow-hidden rounded-full bg-line/[0.07]">
                    <div className="h-full rounded-full bg-emerald-400/80 transition-all" style={{ width: `${Math.min(100, pack.completed / pack.total * 100)}%` }} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/[0.08] pt-3">
                    <span className="text-xs text-dim">{approvedPack} proyectos vinculados aprobados. Registro independiente, sin duplicar entregas.</span>
                    {approvedPack > pack.completed && approvedPack <= pack.total && (
                      <Button size="sm" variant="secondary" className="h-7 px-2 text-[11px]" disabled={savingPack || loading} onClick={() => updatePack(syncPackApprovals(pack, approvedPack))}>
                        Usar {approvedPack} aprobados
                      </Button>
                    )}
                  </div>
                </>
              )}
            </section>
            </div>
            <ClientProfilePanel key={client.folderName + "-profile"} folder={client.folderName} onChanged={onWorkspaceMutated} />
          </div>
        </TabsContent>

        <TabsContent value="valoraciones">
          <ReviewManagementPanel key={client.folderName} clientName={client.displayName} />
        </TabsContent>

        {/* TAB: REFERENCIAS */}
        <TabsContent value="referencias">
          <ReferencesGrid
            targetDir={client.path}
            emptyMessage="No hay referencias generales para este cliente"
            refreshToken={refreshToken}
          />
        </TabsContent>

        {/* TAB: NOTAS */}
        <TabsContent value="notas">
          <div className="space-y-3 rounded-xl border border-line/[0.08] bg-surface p-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold text-foreground">Notas del cliente</h3>
                <p className="text-[11px] text-dim">
                  Se guardan en <code className="font-mono">notas.txt</code> dentro de la carpeta del cliente.
                </p>
              </div>
              <Button
                size="sm"
                onClick={handleSaveNotes}
                disabled={savingNotes || !notesDirty}
              >
                <Save className="h-3.5 w-3.5" />
                {savingNotes ? 'Guardando...' : notesDirty ? 'Guardar notas' : 'Guardado'}
              </Button>
            </div>

            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                  e.preventDefault()
                  handleSaveNotes()
                }
              }}
              rows={14}
              placeholder="Escribe indicaciones, estilo de edición, enlaces, tipografías o preferencias del cliente..."
              className="w-full rounded-lg border border-line/[0.08] bg-canvas p-3.5 text-xs leading-relaxed text-foreground placeholder:text-dim focus:border-blue-500/60 focus:outline-none"
            />
          </div>
        </TabsContent>

        {/* TAB: MOTION GRAPHICS */}
        <TabsContent value="motion-graphics" className="space-y-4">
          <MotionWorkspacePanel folder={client.folderName} name={client.displayName} projects={pendingProjects.map(p => p.folderName)} refreshToken={refreshToken} />
          <details className="workspace-panel p-4">
            <summary className="cursor-pointer text-xs font-semibold text-soft">Documentación y renders anteriores {mgFiles.length > 0 ? '(' + mgFiles.length + ')' : ''}</summary>
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-foreground">
                  Descripción anterior (archivo heredado)
                </h3>
                <p className="text-[11px] text-dim">
                  Se conserva para no perder la documentación anterior. Se guarda en{' '}
                  <code className="font-mono">Motion Graphics/descripcion.txt</code>.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => mgFolderPath && window.konoApi.openInExplorer(mgFolderPath)}
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  Abrir carpeta
                </Button>
                <Button
                  size="sm"
                  onClick={handleSaveMgDesc}
                  disabled={savingMgDesc || !mgDescDirty}
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingMgDesc ? 'Guardando...' : mgDescDirty ? 'Guardar descripción' : 'Guardado'}
                </Button>
              </div>
            </div>

            <textarea
              value={mgDesc}
              onChange={(e) => setMgDesc(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                  e.preventDefault()
                  handleSaveMgDesc()
                }
              }}
              rows={8}
              placeholder="Ej: Lower thirds minimalistas en Inter Bold, paleta #3B82F6 y #0B0C0E, transiciones spring(damping: 14), 60fps..."
              className="w-full rounded-lg border border-line/[0.08] bg-canvas p-3.5 text-xs leading-relaxed text-foreground placeholder:text-dim focus:border-blue-500/60 focus:outline-none"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-dim">
                Renders heredados (carpetas out) ({mgFiles.length})
              </h4>
              <Button size="sm" variant="ghost" onClick={async () => {
                try {
                  const { files } = await window.konoApi.getMotionGraphics(client.folderName)
                  setMgFiles(files)
                } catch {
                  toast.error('No se pudieron actualizar los archivos de Motion Graphics.')
                }
              }}>
                <RotateCcw className="h-3.5 w-3.5" />
                Actualizar archivos
              </Button>
            </div>

            {mgFiles.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line/[0.08] bg-inset py-10 text-center">
                <Sparkles className="mb-2 h-7 w-7 text-dim" />
                <p className="text-xs font-medium text-soft">
                  No hay vídeos exportados
                </p>
                <p className="mt-1 text-[11px] text-dim">
                  Los vídeos exportados en las carpetas out aparecen aquí.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {mgFiles.map((f) => (
                  <div
                    key={f.filePath}
                    className="flex flex-col overflow-hidden rounded-lg border border-line/[0.08] bg-surface transition-colors hover:border-line/[0.16]"
                  >
                    <button
                      type="button"
                      onClick={() => window.konoApi.openFile(f.filePath)}
                      className="relative aspect-video w-full overflow-hidden bg-canvas"
                    >
                      <VideoThumbnail videoPath={f.filePath} alt={f.fileName} />
                    </button>
                    <div className="flex items-center justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-foreground" title={f.fileName}>
                          {f.fileName}
                        </p>
                        <p className="truncate text-[11px] text-dim" title={f.filePath}>
                          {f.filePath.slice(mgFolderPath.length + 1).split(/[\\/]/).slice(0, -1).join(' / ') || 'Motion Graphics'}
                          {' · '}{formatBytes(f.sizeBytes)}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => window.konoApi.openFile(f.filePath)}
                      >
                        Abrir
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          </details>
        </TabsContent>
      </Tabs>

      {/* Modals */}
      {contentModal && (
        <ProjectContentDialog
          open={Boolean(contentModal)}
          onOpenChange={(o) => !o && setContentModal(null)}
          projectPath={contentModal.path}
          projectName={contentModal.name}
          refreshToken={refreshToken}
          onOpenReferences={() => {
            const target = contentModal
            setContentModal(null)
            setRefsModal(target)
          }}
        />
      )}

      {refsModal && (
        <ReferencesDialog
          open={Boolean(refsModal)}
          onOpenChange={(o) => !o && setRefsModal(null)}
          projectPath={refsModal.path}
          projectName={refsModal.name}
        />
      )}

      {ytTarget && (
        <UploadYouTubeDialog
          open={Boolean(ytTarget)}
          onOpenChange={(o) => !o && setYtTarget(null)}
          videoPath={ytTarget.path}
          videoName={ytTarget.name}
          publicationTitle={ytTarget.title}
        />
      )}

      {publicationTarget && (
        <CompletedPublicationDialog
          key={publicationTarget.path}
          folderName={client.folderName}
          item={publicationTarget}
          onClose={() => setPublicationTarget(null)}
          onSaved={loadClientData}
        />
      )}

      <Dialog open={taskTarget !== null} onOpenChange={(open) => { if (!open) setTaskTarget(null) }}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Tablero de tareas</DialogTitle>
            <DialogDescription className="truncate">{taskTarget?.publication?.youtubeTitle ?? taskTarget?.name}</DialogDescription>
          </DialogHeader>
          {taskTarget && <VideoTaskBoard key={taskTarget.path} folderName={client.folderName} itemPath={taskTarget.path} />}
        </DialogContent>
      </Dialog>

      {driveTarget && (
        <UploadDriveDialog
          open={Boolean(driveTarget)}
          onOpenChange={(o) => !o && setDriveTarget(null)}
          filePath={driveTarget.path}
          fileName={driveTarget.name}
        />
      )}

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        open={confirmRemovePack}
        onOpenChange={setConfirmRemovePack}
        title="Quitar pack de vídeos"
        description="Se reiniciará el registro de entregados y el estado de pago del pack. Los proyectos, vídeos y archivos no se eliminarán."
        confirmLabel="Quitar pack"
        destructive
        loading={savingPack}
        onConfirm={async () => {
          if (await updatePack({ total: 0, completed: 0, paid: false })) setConfirmRemovePack(false)
        }}
      />
      <ConfirmDialog
        open={Boolean(confirmFinish)}
        onOpenChange={(o) => !o && setConfirmFinish(null)}
        title="Marcar proyecto como terminado"
        description={`¿Marcar "${confirmFinish?.folderName}" como terminado? Se moverá el vídeo final (sin "MA") a la carpeta Hechos y se archivará la carpeta completa del proyecto.`}
        confirmLabel="Finalizar proyecto"
        loading={confirmBusy}
        onConfirm={handleConfirmFinish}
      />

      <ConfirmDialog
        open={Boolean(confirmRestore)}
        onOpenChange={(o) => !o && setConfirmRestore(null)}
        title="Restaurar proyecto a pendientes"
        description={`¿Volver "${confirmRestore?.name}" a pendientes? Se moverá la carpeta archivada de vuelta a Videos.`}
        confirmLabel="Restaurar a pendientes"
        loading={confirmBusy}
        onConfirm={handleConfirmRestore}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteProj)}
        onOpenChange={(o) => !o && setConfirmDeleteProj(null)}
        title="Eliminar proyecto"
        description={`¿Estás seguro de eliminar "${confirmDeleteProj?.folderName}"? Se borrará toda la carpeta y su contenido. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar proyecto"
        destructive
        loading={confirmBusy}
        onConfirm={handleConfirmDeleteProject}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteCompleted)}
        onOpenChange={(o) => !o && setConfirmDeleteCompleted(null)}
        title="Eliminar elemento terminado"
        description={`¿Estás seguro de eliminar "${confirmDeleteCompleted?.name}"? Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        destructive
        loading={confirmBusy}
        onConfirm={handleConfirmDeleteCompleted}
      />

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent className="max-w-md">
          <form onSubmit={handleRenameSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Renombrar cliente</DialogTitle>
              <DialogDescription>
                Se actualizará el nombre del cliente y el nombre de su carpeta en el disco.
              </DialogDescription>
            </DialogHeader>
            <Input
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              placeholder="Nuevo nombre del cliente..."
            />
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setRenameOpen(false)}
                disabled={renaming}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={!renameValue.trim() || renaming}>
                {renaming ? 'Guardando...' : 'Guardar nombre'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
