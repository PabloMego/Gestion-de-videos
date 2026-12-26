import { useState } from 'react'
import { toast } from 'sonner'
import { ArrowRight, CheckCircle2, Clapperboard, Clock, FolderOpen, Layers, Plus, Search, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { VideoThumbnail } from '@/components/VideoThumbnail'
import { cn, mediaUrl, projectDisplayName } from '@/lib/utils'
import type { ClientInfo, GlobalSummaryItem } from '@/types/workspace'

interface HomeViewProps {
  clients: ClientInfo[]
  summaryItems: GlobalSummaryItem[]
  loading: boolean
  onCreateClient: () => void
  onOpenProject: (item: GlobalSummaryItem) => void
  onOpenProjectContent: (item: GlobalSummaryItem) => void
}

const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function HomeView({ clients, summaryItems, loading, onCreateClient, onOpenProject, onOpenProjectContent }: HomeViewProps) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [view,setView] = useState<'list'|'cards'>('list')
  const [sort,setSort] = useState('due')
  const today = new Date()
  const day = new Date(today.getTime() - today.getTimezoneOffset()*60000).toISOString().slice(0,10)
  const nextWeek = new Date(today.getTime() + 7*86400000 - today.getTimezoneOffset()*60000).toISOString().slice(0,10)
  const production = (item: GlobalSummaryItem) => item.details?.production || (item.status === 'Revisión' ? 'En revisión' : 'Pendiente')
  const payment = (item: GlobalSummaryItem) => item.details?.payment || (item.status === 'Pagado' ? 'Pagado' : 'Pendiente')
  const upcoming = (item: GlobalSummaryItem) => !!item.details?.dueDate && item.details.dueDate <= nextWeek && !['Entregado','Archivado'].includes(production(item))
  const active = summaryItems.filter(item => !['Entregado','Archivado'].includes(production(item)))
  const priorities = [...active].filter(item => upcoming(item) || production(item) === 'En edición' || production(item) === 'En revisión' || production(item) === 'Pendiente').sort((a,b) =>
    (a.details?.dueDate || '9999').localeCompare(b.details?.dueDate || '9999') || b.updatedAt-a.updatedAt
  ).slice(0,3)
  const visible = summaryItems.filter((item) =>
    (filter === 'all' || production(item) === filter || (filter === 'due' && upcoming(item)) || (filter === 'payment' && ['Pendiente','Parcial'].includes(payment(item)))) &&
    normalize(`${projectDisplayName(item.projectFolder,item.clientDisplayName)} ${item.clientDisplayName}`).includes(normalize(query.trim())),
  ).sort((a,b) => sort === 'recent' ? b.updatedAt-a.updatedAt : sort === 'client' ? a.clientDisplayName.localeCompare(b.clientDisplayName,'es') : (a.details?.dueDate || '9999').localeCompare(b.details?.dueDate || '9999'))

  const stats = [
    { label: 'Entregas próximas / vencidas', amount: summaryItems.filter(upcoming).length, icon: Clock, color: 'bg-orange-400/10 text-status-warn', filter: 'due' },
    { label: 'En edición', amount: summaryItems.filter(item => production(item)==='En edición').length, icon: Clapperboard, color: 'bg-primary/10 text-primary', filter: 'En edición' },
    { label: 'En revisión', amount: summaryItems.filter(item => production(item)==='En revisión').length, icon: CheckCircle2, color: 'bg-sky-400/10 text-status-info', filter: 'En revisión' },
    { label: 'Material pendiente', amount: summaryItems.filter(item => production(item)==='Esperando material').length, icon: Layers, color: 'bg-orange-400/10 text-status-warn', filter: 'Esperando material' },
    { label: 'Cobros pendientes', amount: summaryItems.filter(item => ['Pendiente','Parcial'].includes(payment(item))).length, icon: Users, color: 'bg-emerald-400/10 text-status-success', filter: 'payment' },
  ]

  return (
    <div className="workspace-page space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-medium text-soft capitalize">{today.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="workspace-heading">Tu estudio, hoy.</h1>
          
        </div>
        <Button size="lg" onClick={onCreateClient}><Plus className="h-4 w-4" /> Nuevo cliente</Button>
      </header>

      <section aria-label="Actividad del estudio" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {stats.map(({ label, amount, icon: Icon, color, filter: target }) => (
          <button key={label} type="button" aria-pressed={filter === target} onClick={() => setFilter(filter === target ? 'all' : target)} className={cn("workspace-panel flex min-w-0 items-center gap-3 p-3 text-left hover:border-primary/40",filter===target && "border-primary/60")}>
            <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl', color)}><Icon className="h-4 w-4" /></span>
            <div className="min-w-0">
              <p className="text-xs text-soft">{label}</p>
              <p className="mt-0.5 text-xl font-semibold leading-none tabular-nums text-foreground">{loading ? '–' : amount}</p>
            </div>
          </button>
        ))}
      </section>

      {!loading && priorities.length > 0 && (
        <section className="workspace-panel overflow-hidden border-border">
          <div className="flex items-center justify-between gap-3 border-b border-border bg-gradient-to-r from-brand-lilac/30 to-brand-blue/20 px-4 py-3">
            <h2 className="font-display text-lg font-semibold">Prioridades de hoy</h2>
            <Button size="sm" variant="ghost" onClick={() => { setFilter('due'); setQuery('') }}>Ver entregas <ArrowRight className="h-3.5 w-3.5"/></Button>
          </div>
          <ul className="divide-y divide-border">
            {priorities.map(item => (
              <li key={item.projectPath} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                <button type="button" className="flex min-w-[160px] flex-1 items-center gap-3 rounded-lg text-left" onClick={() => onOpenProject(item)}>
                  <span className="h-10 w-16 shrink-0 overflow-hidden rounded-md"><ProjectThumbnail item={item}/></span>
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold">{projectDisplayName(item.projectFolder,item.clientDisplayName)}</span><span className="block text-xs text-soft">{item.clientDisplayName} · {production(item)}</span></span>
                </button>
                {item.details?.dueDate && <span className={cn("text-xs font-medium",item.details.dueDate <= day ? "text-status-danger" : "text-soft")}>{item.details.dueDate < day ? "Vencido: " : item.details.dueDate === day ? "Hoy: " : "Entrega: "}{item.details.dueDate}</span>}
                {item.details?.capcutFolder && <Button size="sm" variant="secondary" onClick={() => window.konoApi.openInExplorer(item.details!.capcutFolder).catch(() => toast.error('No se pudo abrir la carpeta de CapCut.'))}>Carpeta CapCut</Button>}
                <Button size="sm" variant="ghost" onClick={() => onOpenProject(item)}>Abrir <ArrowRight className="h-3.5 w-3.5"/></Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-foreground">Proyectos</h2>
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
              {['Esperando material','Pendiente','En edición','En revisión','Entregado','Archivado'].map(v => <option key={v}>{v}</option>)}
              <option value="due">Entregas próximas</option><option value="payment">Cobros pendientes</option>
            </select>
            <select className="h-9 rounded-lg border border-input bg-inset px-2 text-xs" aria-label="Ordenar" value={sort} onChange={e => setSort(e.target.value)}><option value="due">Entrega</option><option value="recent">Recientes</option><option value="client">Cliente</option></select>
            <Button size="sm" variant="secondary" onClick={() => setView(v => v==='list'?'cards':'list')}>{view==='list'?'Tarjetas':'Listado'}</Button>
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
          <ul className={view==="list" ? "workspace-panel divide-y divide-line/[0.07] overflow-hidden" : "grid gap-3 sm:grid-cols-2 xl:grid-cols-3"}>
            {visible.map((item) => (
              <li key={item.projectPath} className={cn("flex gap-2 px-3 py-2 transition hover:bg-line/[0.025]", view==="list" ? "items-center" : "workspace-panel flex-col items-start")}>
                <button type="button" onClick={() => onOpenProject(item)} className={cn("flex min-w-0 flex-1 gap-3 rounded-lg text-left focus-visible:outline focus-visible:outline-ring",view==="list"?"items-center":"w-full flex-col")}>
                  <span className={cn("shrink-0 overflow-hidden rounded-lg bg-inset",view==="list"?"h-12 w-[86px]":"aspect-video w-full")}><ProjectThumbnail item={item} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground">{projectDisplayName(item.projectFolder,item.clientDisplayName)}</span>
                    <span className="mt-1 block truncate text-xs text-soft">{item.clientDisplayName} · {item.videoCount} {item.videoCount === 1 ? 'render' : 'renders'}</span>
                  </span>
                </button>
                <div className="flex flex-wrap items-center gap-1 text-xs"><span className="rounded bg-primary/10 px-2 py-1 text-primary">Producción: {production(item)}</span><span className="rounded bg-line/5 px-2 py-1 text-soft">Pago: {payment(item)}</span>{item.details?.dueDate && <span className={item.details.dueDate<day?"text-status-danger":"text-soft"}>{item.details.dueDate}</span>}</div>
                <Button size="icon" variant="ghost" title="Ver archivos" aria-label={`Ver archivos de ${projectDisplayName(item.projectFolder,item.clientDisplayName)}`} onClick={() => onOpenProjectContent(item)}><FolderOpen className="h-4 w-4" /></Button>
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
