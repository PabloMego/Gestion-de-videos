import { useCallback, useEffect, useState } from 'react'
import { Eye, FolderOpen, Image as ImageIcon, Play, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { VideoThumbnail } from '@/components/VideoThumbnail'
import { formatBytes, mediaUrl } from '@/lib/utils'
import type { ReferenceFileInfo } from '@/types/workspace'

interface ReferencesGridProps {
  targetDir: string
  emptyMessage?: string
  refreshToken?: number
}

export function ReferencesGrid({
  targetDir,
  emptyMessage = 'No hay referencias guardadas todavía',
  refreshToken = 0,
}: ReferencesGridProps) {
  const [items, setItems] = useState<ReferenceFileInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [toDelete, setToDelete] = useState<ReferenceFileInfo | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const list = await window.konoApi.listReferences(targetDir)
      setItems(list)
    } catch {
      toast.error('No se pudieron cargar las referencias.')
    } finally {
      setLoading(false)
    }
  }, [targetDir])

  useEffect(() => {
    load()
  }, [load, refreshToken])

  const handleAdd = async () => {
    try {
      const count = await window.konoApi.addReferences(targetDir)
      if (count > 0) {
        toast.success(`Se agregaron ${count} referencia(s).`)
        load()
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al agregar referencias.')
    }
  }

  const handleOpenFolder = async () => {
    try {
      const refDir = `${targetDir}\\Referencias`
      await window.konoApi.openInExplorer(refDir)
    } catch {
      // Fallback to targetDir if Referencias doesn't exist yet
      try {
        await window.konoApi.openInExplorer(targetDir)
      } catch {
        toast.error('No se pudo abrir la carpeta de referencias.')
      }
    }
  }

  const handleDeleteConfirm = async () => {
    if (!toDelete) return
    setDeleting(true)
    try {
      await window.konoApi.deleteReference(toDelete.filePath)
      toast.success('Referencia eliminada.')
      setToDelete(null)
      load()
    } catch {
      toast.error('No se pudo eliminar la referencia.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-[#9BA1A6]">
          {items.length} {items.length === 1 ? 'archivo' : 'archivos'} de referencia
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={handleOpenFolder}>
            <FolderOpen className="h-3.5 w-3.5" />
            Abrir carpeta
          </Button>
          <Button size="sm" onClick={handleAdd}>
            <Plus className="h-3.5 w-3.5" />
            Agregar referencia
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-lg border border-white/[0.06] bg-[#16171B]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] bg-[#111215] py-14 text-center">
          <ImageIcon className="mb-2.5 h-8 w-8 text-[#525866]" />
          <p className="text-xs font-medium text-[#9BA1A6]">{emptyMessage}</p>
          <p className="mt-1 text-[11px] text-[#6B7280]">
            Puedes añadir imágenes (.jpg, .png) o vídeos (.mp4, .mov, .avi, .mkv)
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div
              key={item.filePath}
              className="group flex flex-col overflow-hidden rounded-lg border border-white/[0.08] bg-[#16171B] transition-colors hover:border-white/[0.16]"
            >
              <button
                type="button"
                onClick={() => window.konoApi.openFile(item.filePath)}
                className="relative aspect-video w-full overflow-hidden bg-[#0E0F12]"
              >
                {item.isVideo ? (
                  <VideoThumbnail videoPath={item.filePath} alt={item.fileName} />
                ) : (
                  <img
                    src={mediaUrl(item.filePath)}
                    alt={item.fileName}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                )}
                <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all group-hover:bg-black/35 group-hover:opacity-100">
                  <span className="flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                    {item.isVideo ? <Play className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    {item.isVideo ? 'Reproducir' : 'Ver'}
                  </span>
                </div>
              </button>

              <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
                <div>
                  <p className="truncate text-xs font-medium text-[#EDEDEF]" title={item.fileName}>
                    {item.fileName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6B7280]">
                    {item.isVideo ? 'Vídeo' : 'Imagen'} · {formatBytes(item.sizeBytes)}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                    onClick={() => window.konoApi.openFile(item.filePath)}
                  >
                    {item.isVideo ? <Play className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    {item.isVideo ? 'Reproducir' : 'Ver'}
                  </Button>
                  <Button
                    size="icon"
                    variant="destructive"
                    className="h-7 w-7 shrink-0"
                    onClick={() => setToDelete(item)}
                    title="Eliminar referencia"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Eliminar referencia"
        description={`¿Estás seguro de que quieres eliminar "${toDelete?.fileName}"? Esta acción eliminará el archivo del disco y no se puede deshacer.`}
        confirmLabel="Eliminar"
        destructive
        loading={deleting}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  )
}
