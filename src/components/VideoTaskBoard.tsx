import { useEffect, useState } from 'react'
import { Check, Circle, FileText, GripVertical, ListTodo, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { VideoTask, VideoTaskChange, VideoTaskStatus } from '../../electron/types'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

const columns = [
  { status: 'todo', label: 'Sin empezar', icon: Circle, color: 'bg-slate-400/10 text-slate-200', surface: 'bg-slate-400/[0.03]' },
  { status: 'doing', label: 'En progreso', icon: Circle, color: 'bg-blue-400/15 text-blue-200', surface: 'bg-blue-400/[0.05]' },
  { status: 'done', label: 'Listo', icon: Check, color: 'bg-emerald-400/15 text-emerald-200', surface: 'bg-emerald-400/[0.05]' },
] as const

const taskTemplates: Record<string, string[]> = {
  'Short': ['Revisar material','Seleccionar gancho','Montaje vertical','Subtítulos','Revisar audio y márgenes','Exportar y entregar'],
  'Vídeo largo': ['Revisar briefing y material','Seleccionar tomas','Montaje','Motion graphics','Mezcla de audio','Revisión y exportación'],
  'Directo': ['Revisar VOD','Marcar momentos clave','Montar selección','Ajustar audio','Exportar y entregar'],
  'Prueba gratuita': ['Confirmar alcance de prueba','Revisar referencia','Montar muestra','Exportar y solicitar feedback'],
}
interface VideoTaskBoardProps {
  folderName: string
  itemPath: string
}

export function VideoTaskBoard({ folderName, itemPath }: VideoTaskBoardProps) {
  const [template,setTemplate] = useState('')
  const [tasks, setTasks] = useState<VideoTask[] | null>(null)
  const [draft, setDraft] = useState<VideoTask | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [dragging, setDragging] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<VideoTaskStatus | null>(null)

  useEffect(() => {
    let active = true
    window.konoApi.getVideoTasks(folderName, itemPath).then((saved) => {
      if (active) setTasks(saved)
    }).catch(() => {
      if (active) setError('No se pudieron cargar las tareas de este vídeo.')
    })
    return () => { active = false }
  }, [folderName, itemPath])

  const change = async (action: VideoTaskChange) => {
    if (busy) return
    setBusy(true)
    try {
      setTasks(await window.konoApi.changeVideoTask(folderName, itemPath, action))
      setDraft(null)
    } catch (problem) {
      toast.error(problem instanceof Error
        ? problem.message.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '')
        : 'No se pudo guardar el cambio.')
    } finally {
      setBusy(false)
    }
  }

  const edit = (task: VideoTask) => {
    setConfirmRemove(false)
    setDraft(task)
  }

  const resetDrag = () => {
    setDragging(null)
    setDropTarget(null)
  }

  const completed = tasks?.filter((task) => task.status === 'done').length ?? 0

  return (
    <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-surface p-4 sm:p-5">
      <header className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <ListTodo className="h-4 w-4 text-blue-300" />
          Tareas del vídeo
        </h2>
        {!!tasks?.length && <span className="text-xs tabular-nums text-soft">{completed} de {tasks.length} listas</span>}
      </header>

      {tasks && <div className="flex flex-wrap gap-2"><select aria-label="Plantilla de tareas" className="rounded-lg border border-input bg-inset px-3 text-xs" value={template} onChange={e => setTemplate(e.target.value)}><option value="">Elegir plantilla</option>{Object.keys(taskTemplates).map(t => <option key={t}>{t}</option>)}</select><Button size="sm" variant="secondary" disabled={!template || busy} onClick={async () => { setBusy(true); try { let current=tasks; for(const title of taskTemplates[template]) { if(!current.some(t => t.title===title)) { current=await window.konoApi.changeVideoTask(folderName,itemPath,{type:'add',title,notes:'',status:'todo'}); setTasks(current) } } toast.success('Plantilla añadida.') } catch(e) { toast.error(e instanceof Error?e.message:'No se pudo añadir la plantilla.') } finally {setBusy(false)} }}>Añadir tareas</Button></div>}
      {tasks ? (
        <div className="grid items-start gap-3 lg:grid-cols-3">
          {columns.map(({ status, label, icon: Icon, color, surface }) => {
            const items = tasks.filter((task) => task.status === status)
            return (
              <div
                key={status}
                className={cn('min-w-0 space-y-3 rounded-xl border border-white/[0.07] p-3', surface,
                  dropTarget === status && 'border-blue-400/60 ring-1 ring-blue-400/30')}
                onDragOver={(event) => {
                  if (busy || !dragging) return
                  event.preventDefault()
                  event.dataTransfer.dropEffect = 'move'
                  setDropTarget(status)
                }}
                onDragLeave={(event) => {
                  if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropTarget(null)
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  const task = tasks.find(({ id }) => id === dragging)
                  resetDrag()
                  if (task && task.status !== status) void change({ type: 'move', id: task.id, status })
                }}
              >
                <h3 className="flex items-center gap-2 text-xs">
                  <span className={cn('flex items-center gap-1.5 rounded-full px-2 py-1 font-semibold', color)}>
                    <Icon className="h-3 w-3" />{label}
                  </span>
                  <span className="tabular-nums text-soft">{items.length}</span>
                </h3>
                {items.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    draggable={!busy}
                    onDragStart={(event) => {
                      event.dataTransfer.setData('text/plain', task.id)
                      event.dataTransfer.effectAllowed = 'move'
                      setDragging(task.id)
                    }}
                    onDragEnd={resetDrag}
                    onClick={() => edit(task)}
                    className={cn('group flex w-full items-start gap-2.5 rounded-lg border border-white/[0.08] bg-[#17191F] p-3 text-left transition hover:border-white/20 hover:bg-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring', dragging === task.id && 'opacity-50')}
                  >
                    <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-soft" />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-medium leading-snug text-foreground">{task.title}</span>
                      {task.notes && <span className="mt-1 line-clamp-2 whitespace-pre-wrap break-words text-xs text-soft">{task.notes}</span>}
                    </span>
                    <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 cursor-grab text-[#656D7A] group-hover:text-soft" />
                  </button>
                ))}
                <Button
                  size="sm"
                  variant="ghost"
                  className="w-full justify-start border border-dashed border-white/10 text-[#C7CAD0]"
                  onClick={() => edit({ id: '', title: '', notes: '', status })}
                  disabled={busy}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Añadir tarea
                </Button>
              </div>
            )
          })}
        </div>
      ) : <p role={error ? 'alert' : 'status'} className="text-xs text-soft">{error || 'Cargando tareas…'}</p>}

      <Dialog open={draft !== null} onOpenChange={(open) => { if (!open && !busy) setDraft(null) }}>
        <DialogContent>
          {draft && (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault()
                if (!draft.title.trim()) return
                void change(draft.id ? { type: 'edit', ...draft } : { type: 'add', title: draft.title, notes: draft.notes, status: draft.status })
              }}
            >
              <DialogHeader>
                <DialogTitle>{draft.id ? 'Editar tarea' : 'Nueva tarea'}</DialogTitle>
                <DialogDescription>Define qué hay que hacer y en qué estado está.</DialogDescription>
              </DialogHeader>
              <label className="block space-y-1.5 text-xs font-medium">
                Título
                <Input required autoFocus maxLength={200} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
              </label>
              <label className="block space-y-1.5 text-xs font-medium">
                Notas
                <textarea
                  rows={4}
                  maxLength={2000}
                  value={draft.notes}
                  onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
                  className="w-full rounded-md border border-white/10 bg-[#101115] p-2.5 text-sm focus-visible:outline focus-visible:outline-ring"
                />
              </label>
              <label className="block space-y-1.5 text-xs font-medium">
                Estado
                <select
                  value={draft.status}
                  onChange={(event) => setDraft({ ...draft, status: event.target.value as VideoTaskStatus })}
                  className="block h-9 w-full rounded-md border border-white/10 bg-surface px-3 text-sm"
                >
                  {columns.map(({ status, label }) => <option key={status} value={status}>{label}</option>)}
                </select>
              </label>
              <DialogFooter>
                {draft.id && (
                  <Button
                    type="button"
                    variant={confirmRemove ? 'destructive' : 'ghost'}
                    className="sm:mr-auto"
                    disabled={busy}
                    onClick={() => confirmRemove ? void change({ type: 'remove', id: draft.id }) : setConfirmRemove(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {confirmRemove ? 'Confirmar eliminación' : 'Eliminar'}
                  </Button>
                )}
                <Button type="submit" disabled={busy || !draft.title.trim()}>{draft.id ? 'Guardar tarea' : 'Crear tarea'}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
