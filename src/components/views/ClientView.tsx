import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Film,
  FolderOpen,
  HardDriveUpload,
  Image as ImageIcon,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ReferencesGrid } from '@/components/ReferencesGrid'
import { VideoThumbnail } from '@/components/VideoThumbnail'
import { ProjectPageView } from '@/components/views/ProjectPageView'
import { ProjectContentDialog } from '@/components/modals/ProjectContentDialog'
import { ReferencesDialog } from '@/components/modals/ReferencesDialog'
import { UploadDriveDialog } from '@/components/modals/UploadDriveDialog'
import { UploadYouTubeDialog } from '@/components/modals/UploadYouTubeDialog'
import { formatBytes, mediaUrl, statusLabel } from '@/lib/utils'
import type {
  ClientInfo,
  CompletedVideoInfo,
  ProjectInfo,
  ProjectStatus,
} from '@/types/workspace'

interface ClientViewProps {
  client: ClientInfo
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
    Array<{ fileName: string; filePath: string; isVideo: boolean; isImage: boolean; sizeBytes: number }>
  >([])

  // Client Pack state
  const [pack, setPack] = useState<{ total: number; completed: number; paid?: boolean }>({
    total: 0,
    completed: 0,
    paid: false,
  })

  // Active project page (Notion-style) & modals
  const [activeProjectPage, setActiveProjectPage] = useState<ProjectInfo | null>(null)
  const [contentModal, setContentModal] = useState<{ path: string; name: string } | null>(null)
  const [refsModal, setRefsModal] = useState<{ path: string; name: string } | null>(null)
  const [ytTarget, setYtTarget] = useState<{ path: string; name: string } | null>(null)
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
      const [projRes, notesRes, mgRes, packRes] = await Promise.all([
        window.konoApi.listProjects(client.folderName),
        window.konoApi.getClientNotes(client.folderName),
        window.konoApi.getMotionGraphics(client.folderName),
        window.konoApi.getClientPack(client.folderName),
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

  const updatePack = async (next: { total: number; completed: number; paid?: boolean }) => {
    const saved = await window.konoApi.saveClientPack(client.folderName, next)
    setPack(saved)
  }

  const toggleProjectPaid = async (proj: ProjectInfo) => {
    const nextPaid = !proj.paid
    await window.konoApi.saveProjectMeta(proj.path, { paid: nextPaid })
    toast.success(nextPaid ? 'Vídeo marcado como pagado.' : 'Vídeo marcado como sin pagar.')
    await loadClientData()
    onWorkspaceMutated()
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

  if (activeProjectPage) {
    const liveProj =
      pendingProjects.find((p) => p.folderName === activeProjectPage.folderName) || activeProjectPage
    return (
      <>
        <ProjectPageView
          clientFolder={client.folderName}
          clientDisplayName={client.displayName}
          projectFolder={liveProj.folderName}
          projectPath={liveProj.path}
          status={liveProj.status}
          refreshToken={refreshToken}
          onBack={() => setActiveProjectPage(null)}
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
            setActiveProjectPage(null)
          }}
        />
      </>
    )
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-6">
      {/* Client Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold tracking-tight text-[#EDEDEF]">
            {client.folderName}
          </h1>
          <p className="mt-0.5 truncate font-mono text-[11px] text-[#6B7280]">{client.path}</p>
        </div>

        <div className="flex items-center gap-2">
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
          <Button
            size="sm"
            variant="destructive"
            onClick={() => onRequestDeleteClient(client)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Eliminar cliente
          </Button>
        </div>
      </div>

      {/* Client Pack Tracker */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#141519] px-3.5 py-2.5">
        {pack.total === 0 ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[#9BA1A6]">
              ¿Este cliente ha pagado un pack de vídeos?
            </span>
            <div className="flex items-center gap-1.5">
              {[3, 4, 5, 10].map((n) => (
                <Button
                  key={n}
                  size="sm"
                  variant="secondary"
                  className="h-7 px-2.5 text-[11px]"
                  onClick={() => updatePack({ total: n, completed: 0 })}
                >
                  Pack de {n}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-[#EDEDEF]">
                Pack de {pack.total} vídeos:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {Array.from({ length: pack.total }, (_, i) => i + 1).map((num) => {
                  const done = num <= pack.completed
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() =>
                        updatePack({
                          total: pack.total,
                          completed: done && num === pack.completed ? num - 1 : num,
                        })
                      }
                      title={done ? `Marcar ${num - 1} hechos` : `Marcar ${num} hechos`}
                      className={
                        done
                          ? 'flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-500/40 transition-colors hover:bg-emerald-500/30'
                          : 'flex h-6 w-6 items-center justify-center rounded-full bg-white/[0.05] text-[11px] font-medium text-[#6B7280] ring-1 ring-white/[0.08] transition-colors hover:bg-white/[0.1] hover:text-[#EDEDEF]'
                      }
                    >
                      {num}
                    </button>
                  )
                })}
              </div>
              <span className="text-xs font-mono text-[#9BA1A6]">
                {pack.completed}/{pack.total} hechos
              </span>
              <button
                type="button"
                onClick={() => updatePack({ ...pack, paid: !pack.paid })}
                className={
                  pack.paid
                    ? 'rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25'
                    : 'rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300 transition-colors hover:bg-amber-500/20'
                }
              >
                {pack.paid ? 'Pack pagado' : 'Pack sin pagar'}
              </button>
            </div>

            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={() =>
                  updatePack({ total: Math.max(1, pack.total - 1), completed: pack.completed })
                }
                title="Reducir tamaño del pack"
              >
                -1
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={() => updatePack({ total: pack.total + 1, completed: pack.completed })}
                title="Aumentar tamaño del pack"
              >
                +1
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-[11px] text-red-400 hover:text-red-300"
                onClick={() => updatePack({ total: 0, completed: 0 })}
              >
                Quitar
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Quick Action Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-white/[0.07] bg-[#141519] p-3">
        <form onSubmit={handleCreateProject} className="flex min-w-[240px] flex-1 items-center gap-2">
          <Input
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            placeholder="Nombre del nuevo proyecto de vídeo..."
            className="flex-1"
          />
          <Button type="submit" size="sm" disabled={!newProjectName.trim() || creatingProject}>
            <Plus className="h-3.5 w-3.5" />
            {creatingProject ? 'Creando...' : 'Nuevo proyecto'}
          </Button>
        </form>

        <div className="h-5 w-px bg-white/[0.08] hidden sm:block" />

        <Button size="sm" variant="secondary" onClick={handleImportCompleted}>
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
            Motion Graphics ({mgFiles.length})
            {mgDescDirty && <span className="ml-1 h-1.5 w-1.5 rounded-full bg-amber-400" />}
          </TabsTrigger>
        </TabsList>

        {/* TAB: PENDIENTES */}
        <TabsContent value="pendientes">
          {loading ? (
            <div className="space-y-2.5">
              {[1, 2].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-lg bg-[#141519]" />
              ))}
            </div>
          ) : pendingProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] bg-[#111215] py-14 text-center">
              <Film className="mb-2.5 h-8 w-8 text-[#525866]" />
              <p className="text-xs font-medium text-[#9BA1A6]">No hay proyectos pendientes</p>
              <p className="mt-1 text-[11px] text-[#6B7280]">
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
                      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#141519] p-3.5 transition-colors hover:border-white/[0.16]"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3.5">
                        <button
                          type="button"
                          onClick={() => setActiveProjectPage(proj)}
                          className="h-16 w-28 shrink-0 overflow-hidden rounded-lg border border-white/[0.08] bg-[#0B0C0E]"
                          title="Abrir página del proyecto"
                        >
                          {proj.customThumbnailPath ? (
                            <img
                              src={mediaUrl(proj.customThumbnailPath)}
                              alt={proj.folderName}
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
                            <span className="truncate text-sm font-medium text-[#EDEDEF]">
                              {proj.folderName}
                            </span>
                            <Badge variant={getStatusBadgeVariant(proj.status)}>
                              {statusLabel(proj.status)}
                            </Badge>
                            <button
                              type="button"
                              onClick={() => toggleProjectPaid(proj)}
                              className={
                                proj.paid
                                  ? 'rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25'
                                  : 'rounded-full border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-[#9BA1A6] transition-colors hover:bg-white/[0.08] hover:text-[#EDEDEF]'
                              }
                            >
                              {proj.paid ? 'Pagado' : 'Sin pagar'}
                            </button>
                          </div>
                          <p className="mt-1 text-xs text-[#6B7280]">
                            {proj.videoCount}{' '}
                            {proj.videoCount === 1 ? 'vídeo detectado' : 'vídeos detectados'}
                            {proj.hasWatermarkVideo ? ' · Incluye versión MA' : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Select
                          value={proj.status}
                          onValueChange={(val) =>
                            handleStatusChange(proj, val as ProjectStatus)
                          }
                        >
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
                            setRefsModal({ path: proj.path, name: proj.folderName })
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
                      onClick={() => setContentModal({ path: proj.path, name: proj.folderName })}
                    >
                      <Eye className="h-3.5 w-3.5 text-[#9BA1A6]" />
                      Ver contenido
                    </ContextMenuItem>
                    <ContextMenuItem
                      onClick={() => setRefsModal({ path: proj.path, name: proj.folderName })}
                    >
                      <ImageIcon className="h-3.5 w-3.5 text-[#9BA1A6]" />
                      Referencias del proyecto
                    </ContextMenuItem>
                    <ContextMenuItem onClick={() => window.konoApi.openInExplorer(proj.path)}>
                      <FolderOpen className="h-3.5 w-3.5 text-[#9BA1A6]" />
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
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] bg-[#111215] py-14 text-center">
              <CheckCircle2 className="mb-2.5 h-8 w-8 text-[#525866]" />
              <p className="text-xs font-medium text-[#9BA1A6]">No hay vídeos o proyectos terminados</p>
              <p className="mt-1 text-[11px] text-[#6B7280]">
                Cambia un proyecto a "Terminado" o importa un vídeo terminado desde el botón superior.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {completedItems.map((item) =>
                item.type === 'file' ? (
                  <div
                    key={item.path}
                    className="flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#141519] transition-colors hover:border-white/[0.16]"
                  >
                    <button
                      type="button"
                      onClick={() => window.konoApi.openFile(item.path)}
                      className="group relative aspect-video w-full overflow-hidden bg-[#0B0C0E]"
                    >
                      <VideoThumbnail videoPath={item.path} alt={item.name} />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all group-hover:bg-black/35 group-hover:opacity-100">
                        <span className="flex items-center gap-1.5 rounded-full bg-black/75 px-3 py-1 text-[11px] font-medium text-white">
                          <Play className="h-3 w-3" />
                          Reproducir
                        </span>
                      </div>
                    </button>

                    <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                      <div>
                        <p className="truncate text-xs font-medium text-[#EDEDEF]" title={item.name}>
                          {item.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#6B7280]">
                          Vídeo terminado · {formatBytes(item.sizeBytes)}
                        </p>
                      </div>

                      <div className="space-y-1.5">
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
                            onClick={() => setYtTarget({ path: item.path, name: item.name })}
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
                    className="flex flex-col justify-between gap-3 rounded-xl border border-violet-500/20 bg-[#16151D] p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="terminado">Proyecto archivado</Badge>
                      </div>
                      <p className="mt-2.5 truncate text-sm font-medium text-[#EDEDEF]" title={item.name}>
                        {item.name}
                      </p>
                      <p className="mt-0.5 text-xs text-[#9BA1A6]">
                        {item.videoCount || 0} vídeos en la carpeta archivada
                      </p>
                    </div>

                    <div className="space-y-1.5">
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
          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#141519] p-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold text-[#EDEDEF]">Notas del cliente</h3>
                <p className="text-[11px] text-[#6B7280]">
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
              className="w-full rounded-lg border border-white/[0.08] bg-[#0B0C0E] p-3.5 text-xs leading-relaxed text-[#EDEDEF] placeholder:text-[#525866] focus:border-blue-500/60 focus:outline-none"
            />
          </div>
        </TabsContent>

        {/* TAB: MOTION GRAPHICS */}
        <TabsContent value="motion-graphics" className="space-y-4">
          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#141519] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-[#EDEDEF]">
                  Descripción de Motion Graphics (Remotion)
                </h3>
                <p className="text-[11px] text-[#6B7280]">
                  Documenta colores, tipografías, ritmo y estilo de los motion graphics de este cliente. Se guarda en{' '}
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
              className="w-full rounded-lg border border-white/[0.08] bg-[#0B0C0E] p-3.5 text-xs leading-relaxed text-[#EDEDEF] placeholder:text-[#525866] focus:border-blue-500/60 focus:outline-none"
            />
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
              Archivos en Motion Graphics ({mgFiles.length})
            </h4>

            {mgFiles.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] bg-[#111215] py-10 text-center">
                <Sparkles className="mb-2 h-7 w-7 text-[#525866]" />
                <p className="text-xs font-medium text-[#9BA1A6]">
                  No hay archivos en la carpeta Motion Graphics
                </p>
                <p className="mt-1 text-[11px] text-[#6B7280]">
                  Abre la carpeta para guardar tus renders, assets o plantillas de Remotion.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {mgFiles.map((f) => (
                  <div
                    key={f.filePath}
                    className="flex flex-col overflow-hidden rounded-lg border border-white/[0.08] bg-[#141519] transition-colors hover:border-white/[0.16]"
                  >
                    <button
                      type="button"
                      onClick={() => window.konoApi.openFile(f.filePath)}
                      className="relative aspect-video w-full overflow-hidden bg-[#0B0C0E]"
                    >
                      {f.isVideo ? (
                        <VideoThumbnail videoPath={f.filePath} alt={f.fileName} />
                      ) : f.isImage ? (
                        <img
                          src={mediaUrl(f.filePath)}
                          alt={f.fileName}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#525866]">
                          <FileText className="h-7 w-7" />
                        </div>
                      )}
                    </button>
                    <div className="flex items-center justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[#EDEDEF]" title={f.fileName}>
                          {f.fileName}
                        </p>
                        <p className="text-[11px] text-[#6B7280]">{formatBytes(f.sizeBytes)}</p>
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
        />
      )}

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
