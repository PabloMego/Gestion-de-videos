import { ArrowRight, CheckCircle2, Clock, FolderOpen, Layers, Users } from 'lucide-react'
import { motion } from 'motion/react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { VideoThumbnail } from '@/components/VideoThumbnail'
import { mediaUrl, statusLabel } from '@/lib/utils'
import type { ClientInfo, GlobalSummaryItem, ProjectStatus } from '@/types/workspace'

interface HomeViewProps {
  clients: ClientInfo[]
  summaryItems: GlobalSummaryItem[]
  loading: boolean
  onGoToClient: (clientFolder: string) => void
  onOpenProjectContent: (item: GlobalSummaryItem) => void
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

export function HomeView({
  clients,
  summaryItems,
  loading,
  onGoToClient,
  onOpenProjectContent,
}: HomeViewProps) {
  const revisionCount = summaryItems.filter((i) => i.status === 'Revisión').length
  const paidCount = summaryItems.filter((i) => i.status === 'Pagado').length

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#EDEDEF]">Resumen global</h1>
          <p className="mt-0.5 text-xs text-[#9BA1A6]">
            Vista general de todos los proyectos pendientes entre tus clientes activos.
          </p>
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-white/[0.07] bg-[#141519] p-3.5">
          <div className="flex items-center justify-between text-[#9BA1A6]">
            <span className="text-[11px] font-medium">Clientes</span>
            <Users className="h-3.5 w-3.5 text-[#6B7280]" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[#EDEDEF]">{clients.length}</p>
        </div>

        <div className="rounded-lg border border-white/[0.07] bg-[#141519] p-3.5">
          <div className="flex items-center justify-between text-[#9BA1A6]">
            <span className="text-[11px] font-medium">Proyectos activos</span>
            <Layers className="h-3.5 w-3.5 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[#EDEDEF]">
            {summaryItems.length}
          </p>
        </div>

        <div className="rounded-lg border border-white/[0.07] bg-[#141519] p-3.5">
          <div className="flex items-center justify-between text-[#9BA1A6]">
            <span className="text-[11px] font-medium">En revisión</span>
            <Clock className="h-3.5 w-3.5 text-sky-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[#EDEDEF]">{revisionCount}</p>
        </div>

        <div className="rounded-lg border border-white/[0.07] bg-[#141519] p-3.5">
          <div className="flex items-center justify-between text-[#9BA1A6]">
            <span className="text-[11px] font-medium">Pagados (pend. entrega)</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[#EDEDEF]">{paidCount}</p>
        </div>
      </div>

      {/* Pending Projects List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
            Proyectos pendientes ({summaryItems.length})
          </h2>
        </div>

        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-lg border border-white/[0.06] bg-[#141519]" />
            ))}
          </div>
        ) : summaryItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] bg-[#111215] py-16 text-center">
            <CheckCircle2 className="mb-3 h-8 w-8 text-emerald-500/70" />
            <p className="text-sm font-medium text-[#EDEDEF]">¡Todo al día! No hay proyectos pendientes</p>
            <p className="mt-1 text-xs text-[#6B7280]">
              Selecciona un cliente en la barra lateral o crea uno nuevo para comenzar.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {summaryItems.map((item, idx) => (
              <motion.div
                key={`${item.clientFolder}/${item.projectFolder}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, delay: Math.min(idx * 0.02, 0.2) }}
                className="group flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/[0.07] bg-[#141519] p-3 transition-colors hover:border-white/[0.15] hover:bg-[#17191E]"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                    <button
                    type="button"
                    onClick={() => onOpenProjectContent(item)}
                    className="h-14 w-24 shrink-0 overflow-hidden rounded-md border border-white/[0.08] bg-[#0B0C0E]"
                    title="Ver contenido del proyecto"
                  >
                    {item.customThumbnailPath ? (
                      <img
                        src={mediaUrl(item.customThumbnailPath)}
                        alt={item.projectFolder}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <VideoThumbnail videoPath={item.previewVideoPath} alt={item.projectFolder} />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-[#EDEDEF]">
                        {item.projectFolder}
                      </span>
                      <Badge variant={getStatusBadgeVariant(item.status)}>
                        {statusLabel(item.status)}
                      </Badge>
                    </div>
                    <p className="mt-1 truncate text-xs text-[#9BA1A6]">
                      {item.clientFolder} · {item.videoCount}{' '}
                      {item.videoCount === 1 ? 'vídeo exportado' : 'vídeos exportados'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => window.konoApi.openInExplorer(item.projectPath)}
                    title="Abrir carpeta del proyecto"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => onOpenProjectContent(item)}
                  >
                    Ver contenido
                  </Button>
                  <Button size="sm" onClick={() => onGoToClient(item.clientFolder)}>
                    Ir al cliente
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
