import { useState } from 'react'
import { ArrowDownRight, ArrowRight, CheckCircle2, Clapperboard, Clock, FolderOpen, Layers, Plus, Search, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { VideoThumbnail } from '@/components/VideoThumbnail'
import { cn, mediaUrl, statusLabel } from '@/lib/utils'
import type { ClientInfo, GlobalSummaryItem, ProjectStatus } from '@/types/workspace'

interface HomeViewProps {
  clients: ClientInfo[]
  summaryItems: GlobalSummaryItem[]
  loading: boolean
  onCreateClient: () => void
  onOpenProject: (item: GlobalSummaryItem) => void
  onOpenProjectContent: (item: GlobalSummaryItem) => void
}

const statusVariants = {
  Pendiente: 'pendiente',
  Revisión: 'revision',
  Pagado: 'pagado',
  Terminado: 'terminado',
} as const satisfies Record<ProjectStatus, string>

const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function HomeView({ clients, summaryItems, loading, onCreateClient, onOpenProject, onOpenProjectContent }: HomeViewProps) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ProjectStatus | 'all'>('all')
  const latest = summaryItems.reduce<GlobalSummaryItem | undefined>((recent, item) =>
    !recent || item.updatedAt > recent.updatedAt ? item : recent, undefined)
  const visible = summaryItems.filter((item) =>
    (filter === 'all' || item.status === filter) &&
    normalize(`${item.projectFolder} ${item.clientDisplayName}`).includes(normalize(query.trim())),
  )

  const stats = [
    { label: 'Proyectos activos', amount: summaryItems.length, icon: Layers, color: 'bg-primary/10 text-primary' },
    { label: 'En revisión', amount: summaryItems.filter((item) => item.status === 'Revisión').length, icon: Clock, color: 'bg-sky-400/10 text-sky-200' },
    { label: 'En Terminados', amount: clients.reduce((sum, client) => sum + client.completedCount, 0), icon: CheckCircle2, color: 'bg-emerald-400/10 text-emerald-200' },
    { label: 'Clientes', amount: clients.length, icon: Users, color: 'bg-orange-400/10 text-orange-200' },
  ]

  return (
    <div className="workspace-page space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="workspace-heading">Inicio</h1>
          <p className="mt-2 text-sm text-soft">Revisa tus proyectos abiertos y retoma la edición donde la dejaste.</p>
        </div>
        <Button size="lg" onClick={onCreateClient}><Plus className="h-4 w-4" /> Nuevo cliente</Button>
      </header>

      <section aria-label="Actividad del estudio" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(({ label, amount, icon: Icon, color }) => (
          <div key={label} className="workspace-panel flex min-w-0 items-center gap-3 p-3.5 xl:p-4">
            <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl', color)}><Icon className="h-4 w-4" /></span>
            <div className="min-w-0">
              <p className="text-xs text-soft">{label}</p>
              <p className="mt-0.5 text-xl font-semibold leading-none tabular-nums text-foreground">{loading ? '–' : amount}</p>
            </div>
          </div>
        ))}
      </section>

      {latest && !loading && (
        <section className="workspace-panel relative isolate overflow-hidden bg-gradient-to-br from-[#2c3320] via-[#23271c] to-[#191b16]">
          <div className="grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col items-start justify-center gap-5 p-6 xl:p-8">
              <div>
                <h2 className="flex items-center gap-2 text-xs font-semibold text-primary"><ArrowDownRight className="h-4 w-4" /> Retomar edición</h2>
                <p className="mt-3 line-clamp-2 break-words text-2xl font-semibold leading-tight tracking-tight text-foreground xl:text-3xl">{latest.projectFolder}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-sm text-soft">
                  <span>{latest.clientDisplayName}</span>
                  <Badge variant={statusVariants[latest.status]}>{statusLabel(latest.status)}</Badge>
                </div>
              </div>
              <Button size="lg" onClick={() => onOpenProject(latest)}>Abrir proyecto <ArrowRight className="h-4 w-4" /></Button>
            </div>
            <div className="hidden min-h-0 p-4 lg:block xl:p-5">
              <div className="relative aspect-video overflow-hidden rounded-xl border border-white/10 bg-inset">
                {latest.previewVideoPath || latest.customThumbnailPath ? (
                  <ProjectThumbnail item={latest} />
                ) : (
                  <div className="flex h-full items-center justify-center bg-[radial-gradient(ellipse_at_center,#39442a,#191c16_72%)]">
                    <Clapperboard className="h-12 w-12 text-primary/65" strokeWidth={1.3} />
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-foreground">Proyectos activos</h2>
            <p className="mt-1 text-xs text-soft">{filter !== 'all' || query ? `${visible.length} de ` : ''}{summaryItems.length} proyectos</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative block w-52">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-dim" />
              <Input aria-label="Buscar proyectos" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar vídeo o cliente" className="h-9 pl-9" />
            </label>
            <select
              aria-label="Filtrar por estado"
              value={filter}
              onChange={(event) => setFilter(event.target.value as typeof filter)}
              className="h-9 rounded-lg border border-input bg-inset px-3 text-xs text-foreground focus-visible:outline focus-visible:outline-ring"
            >
              <option value="all">Todos los estados</option>
              <option value="Pendiente">Pendientes</option>
              <option value="Revisión">En revisión</option>
              <option value="Pagado">Pagados</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div role="status" aria-label="Cargando proyectos" className="space-y-2.5">
            {[1, 2, 3].map((item) => <div key={item} className="workspace-panel h-20 animate-pulse" />)}
          </div>
        ) : visible.length === 0 ? (
          <div className="workspace-panel flex flex-col items-center gap-2 p-10 text-center">
            <Clapperboard className="mb-1 h-7 w-7 text-dim" />
            <p className="text-sm font-semibold text-foreground">{summaryItems.length ? 'Sin coincidencias' : 'No hay proyectos activos'}</p>
            {summaryItems.length ? (
              <Button variant="ghost" onClick={() => { setFilter('all'); setQuery('') }}>Limpiar filtros</Button>
            ) : clients.length > 0 ? (
              <p className="text-xs text-soft">Abre un cliente para crear un vídeo.</p>
            ) : (
              <Button size="sm" onClick={onCreateClient}><Plus className="h-3.5 w-3.5" /> Crear primer cliente</Button>
            )}
          </div>
        ) : (
          <ul className="workspace-panel divide-y divide-white/[0.07] overflow-hidden">
            {visible.map((item) => (
              <li key={item.projectPath} className="flex items-center gap-2 px-3 py-2 transition hover:bg-white/[0.025]">
                <button type="button" onClick={() => onOpenProject(item)} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:outline focus-visible:outline-ring">
                  <span className="h-12 w-[86px] shrink-0 overflow-hidden rounded-lg bg-inset"><ProjectThumbnail item={item} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground">{item.projectFolder}</span>
                    <span className="mt-1 block truncate text-xs text-soft">{item.clientDisplayName} · {item.videoCount} {item.videoCount === 1 ? 'render' : 'renders'}</span>
                  </span>
                </button>
                <Badge variant={statusVariants[item.status]}>{statusLabel(item.status)}</Badge>
                <Button size="icon" variant="ghost" title="Ver archivos" aria-label={`Ver archivos de ${item.projectFolder}`} onClick={() => onOpenProjectContent(item)}><FolderOpen className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" title="Abrir proyecto" aria-label={`Abrir ${item.projectFolder}`} onClick={() => onOpenProject(item)}><ArrowRight className="h-4 w-4" /></Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function ProjectThumbnail({ item }: { item: GlobalSummaryItem }) {
  return item.customThumbnailPath ? (
    <img src={mediaUrl(item.customThumbnailPath)} alt="" className="h-full w-full object-cover" />
  ) : (
    <VideoThumbnail videoPath={item.previewVideoPath} alt="" />
  )
}
