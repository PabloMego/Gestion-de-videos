import { useEffect, useId, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { ChevronRight, ExternalLink, File, Film, Folder, FolderOpen, FolderPlus, GripVertical, Image, LayoutGrid, List, Music, Play, Plus, RefreshCw, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { formatBytes, formatDuration, mediaUrl } from '@/lib/utils'
import type { MaterialEntry, MaterialImportProgress, MaterialImportResult, MaterialLocation } from '../../electron/types'

const icons = { folder: Folder, image: Image, video: Film, audio: Music, file: File }
const labels = { folder: 'Carpeta', image: 'Imagen', video: 'Vídeo', audio: 'Audio', file: 'Archivo' }
const accents = {
  folder: 'bg-primary/10 text-primary',
  image: 'bg-status-violet/10 text-status-violet',
  video: 'bg-status-info/10 text-status-info',
  audio: 'bg-status-success/10 text-status-success',
  file: 'bg-line/10 text-soft',
}
const tile = 'group flex h-full w-full min-w-0 overflow-hidden rounded-xl border border-border bg-inset text-left transition-colors enabled:hover:border-primary/40 enabled:hover:bg-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default'

function ImagePreview({ src, name, full = false }: { src: string; name: string; full?: boolean }) {
  const [failed, setFailed] = useState(false)
  return failed
    ? <span className="flex items-center justify-center gap-2 text-xs text-soft"><Image className="h-5 w-5" />{full && 'Vista previa no disponible'}</span>
    : <img draggable={false} alt={full ? name : ''} src={src} loading={full ? 'eager' : 'lazy'} onError={() => setFailed(true)}
        className={full ? 'mx-auto max-h-[60vh] max-w-full object-contain' : 'h-full w-full object-contain'} />
}

function MaterialVideoThumbnail({ location, parts, name }: { location: MaterialLocation; parts: string[]; name: string }) {
  const marker = useRef<HTMLSpanElement>(null)
  const [info, setInfo] = useState<{ thumbnail: string | null; duration?: number }>()
  useEffect(() => {
    let active = true
    const node = marker.current
    if (!node) return
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      observer.disconnect()
      window.konoApi.materialThumbnail(location, [...parts, name]).then(result => {
        if (active) setInfo(result)
      }).catch(() => {})
    }, { rootMargin: '90px' })
    observer.observe(node)
    return () => { active = false; observer.disconnect() }
  }, [location, parts, name])
  return <span ref={marker} className="relative grid h-full w-full place-items-center overflow-hidden">
    {info?.thumbnail
      ? <img draggable={false} src={mediaUrl(info.thumbnail)} alt="" className="h-full w-full object-cover" />
      : <Film className="h-5 w-5 text-status-info" aria-hidden="true" />}
    <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-white">
      <Play className="h-3 w-3" aria-hidden="true" />
      {info?.duration !== undefined && <span>{formatDuration(info.duration)}</span>}
    </span>
  </span>
}

export function MaterialBrowser({ location, refreshToken, onImported, compact = false }: {
  location: MaterialLocation
  refreshToken: number
  onImported?: () => void
  compact?: boolean
}) {
  const heading = useId()
  const [parts, setParts] = useState<string[]>([])
  const [view, setView] = useState<'gallery' | 'list'>('gallery')
  const [entries, setEntries] = useState<MaterialEntry[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [selected, setSelected] = useState<MaterialEntry | null>(null)
  const [previewError, setPreviewError] = useState(false)
  const [toTrash, setToTrash] = useState<MaterialEntry | null>(null)
  const [trashing, setTrashing] = useState(false)
  const [folderName, setFolderName] = useState<string | null>(null)
  const [creatingFolder, setCreatingFolder] = useState(false)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const [progress, setProgress] = useState<MaterialImportProgress | null>(null)
  const [importResult, setImportResult] = useState<MaterialImportResult | null>(null)
  const importId = useRef<string | null>(null)
  const filePicker = useRef<HTMLInputElement>(null)
  const renders = location.kind === 'motionRenders'
  const library = location.kind === 'library'
  const title = renders ? 'Renders de ' + location.version
    : library ? 'Archivos de la biblioteca' : location.kind === 'project' ? 'Material del proyecto' : 'Referencias Motion'
  const rootLabel = renders ? location.version
    : library ? 'Recursos' : location.kind === 'project' ? 'Carpeta del proyecto' : 'Referencias Motion'

  useEffect(() => {
    let active = true
    window.konoApi.listMaterials(location, parts).then(result => {
      if (!active) return
      setEntries(result)
      setLoadError(false)
    }).catch(() => {
      if (!active) return
      setEntries(null)
      setLoadError(true)
    })
    return () => { active = false }
  }, [location, parts, refresh, refreshToken])
  useEffect(() => window.konoApi.onMaterialImportProgress(event => {
    if (event.id === importId.current) setProgress(event)
  }), [])

  const navigate = (next: string[]) => {
    setEntries(null)
    setLoadError(false)
    setSelected(null)
    setFolderName(null)
    setParts(next)
  }
  const open = (path: string[], folder = false) => window.konoApi.openMaterial(location, path, folder)
    .catch(() => toast.error(folder ? 'No se pudo abrir la carpeta en el Explorador.' : 'No se pudo abrir el archivo en Windows.'))
  const media = (name: string) => 'kono-media://material/?' + new URLSearchParams({
    location: JSON.stringify(location), parts: JSON.stringify([...parts, name]),
  })
  const folders = entries?.filter(entry => entry.kind === 'folder') ?? []
  const files = entries?.filter(entry => entry.kind !== 'folder') ?? []
  const dropFolder = (target: EventTarget | null) => target instanceof Element
    ? target.closest<HTMLElement>('[data-material-folder]')?.dataset.materialFolder ?? ''
    : ''

  const dragOver = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    event.dataTransfer.dropEffect = importId.current ? 'none' : 'copy'
    if (!importId.current) setDropTarget(dropFolder(event.target))
  }

  const add = async (files: File[], target: string[]) => {
    if (!files.length || importId.current) return
    const id = crypto.randomUUID()
    importId.current = id
    setImportResult(null)
    setProgress({ id, name: '', bytes: 0, size: 0 })
    try {
      const result = await window.konoApi.importMaterial(location, target, files, id)
      setImportResult(result)
      setRefresh(value => value + 1)
      if (result.copied) onImported?.()
    } catch {
      toast.error('No se pudo copiar a la carpeta seleccionada.')
    } finally {
      importId.current = null
      setProgress(null)
    }
  }
  const drop = (event: DragEvent) => {
    if (!event.dataTransfer.files.length) return
    event.preventDefault()
    setDropTarget(null)
    const subfolder = dropFolder(event.target)
    void add(Array.from(event.dataTransfer.files), subfolder ? [...parts, subfolder] : parts)
  }
  const trash = async () => {
    if (!toTrash || trashing) return
    setTrashing(true)
    try {
      await window.konoApi.trashMaterial(location, [...parts, toTrash.name])
      setSelected(null)
      setToTrash(null)
      setImportResult(null)
      setRefresh(value => value + 1)
      onImported?.()
      toast.success('Archivo enviado a la papelera.')
    } catch {
      toast.error('Windows no pudo enviar el archivo a la papelera. Puedes volver a intentarlo.')
    } finally { setTrashing(false) }
  }
  const createFolder = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!folderName?.trim() || creatingFolder) return
    setCreatingFolder(true)
    try {
      await window.konoApi.createLibraryFolder(parts, folderName)
      setFolderName(null)
      setRefresh(value => value + 1)
    } catch (error) {
      toast.error(error instanceof Error && error.message.includes('EEXIST')
        ? 'Ya existe un elemento con ese nombre.' : 'No se pudo crear la carpeta. Comprueba el nombre y vuelve a intentarlo.')
    } finally { setCreatingFolder(false) }
  }

  return (
    <section className={'workspace-panel overflow-hidden ' + (dropTarget === '' ? 'ring-2 ring-primary' : '')} aria-labelledby={heading}
      onDragOver={renders ? undefined : dragOver} onDrop={renders ? undefined : drop} onDragLeave={event => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropTarget(null)
      }}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 id={heading} className="text-sm font-semibold tracking-tight">{title}</h2>
        <div className="flex flex-wrap items-center gap-1">
          <div className="flex items-center rounded-md bg-inset p-0.5" role="group" aria-label="Vista de archivos">
            <Button size="icon" variant="ghost" className={'h-7 w-7 rounded ' + (view === 'gallery' ? 'bg-raised text-primary' : '')}
              aria-pressed={view === 'gallery'} aria-label="Galería" title="Galería" onClick={() => setView('gallery')}><LayoutGrid className="h-3.5 w-3.5" /></Button>
            <Button size="icon" variant="ghost" className={'h-7 w-7 rounded ' + (view === 'list' ? 'bg-raised text-primary' : '')}
              aria-pressed={view === 'list'} aria-label="Lista" title="Lista" onClick={() => setView('list')}><List className="h-4 w-4" /></Button>
          </div>
          <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Actualizar carpeta" title="Actualizar carpeta" onClick={() => setRefresh(value => value + 1)}>
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" disabled={!entries} aria-label="Abrir carpeta en el Explorador" title="Abrir carpeta en el Explorador" onClick={() => void open(parts, true)}>
            <FolderOpen className="h-4 w-4" /><span className={compact ? 'sr-only' : ''}>Explorador</span>
          </Button>
          {library && <Button size="sm" variant="secondary" disabled={!entries} onClick={() => setFolderName('')}>
            <FolderPlus className="h-4 w-4" /> Nueva carpeta
          </Button>}
          {!renders && <Button size="sm" disabled={Boolean(progress)} onClick={() => filePicker.current?.click()}><Plus className="h-3.5 w-3.5" /> Añadir archivos</Button>}
        </div>
      </header>

      {!renders && <><nav aria-label="Ruta de material" className="flex flex-wrap items-center gap-1 border-b border-border bg-inset px-3 py-1.5">
        <FolderOpen className="ml-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        {[rootLabel, ...parts].map((name, index) => (
          <div className="flex min-w-0 items-center gap-1" key={index}>
            {index > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-dim" aria-hidden="true" />}
            {index === parts.length
              ? <span aria-current="location" className="break-all px-2 py-1 text-xs font-medium">{name}</span>
              : <Button size="sm" variant="ghost" className="h-auto min-w-0 whitespace-normal break-all px-2 py-1"
                  onClick={() => navigate(parts.slice(0, index))}>{name}</Button>}
          </div>
        ))}
      </nav>
      {folderName !== null && <form className="flex flex-wrap gap-2 border-b border-border p-3" onSubmit={createFolder}>
        <Input autoFocus aria-label="Nombre de la nueva carpeta" className="min-w-[180px] flex-1" maxLength={255}
          value={folderName} onChange={event => setFolderName(event.target.value)} />
        <Button type="submit" disabled={!folderName.trim() || creatingFolder}>Crear carpeta</Button>
        <Button type="button" variant="ghost" disabled={creatingFolder} onClick={() => setFolderName(null)}>Cancelar</Button>
      </form>}
      <input ref={filePicker} type="file" multiple hidden onChange={event => {
        void add(Array.from(event.target.files ?? []), parts)
        event.target.value = ''
      }} />
      <div className="px-4 pt-3">
        <div className={'flex items-center gap-2 rounded-md border border-dashed px-3 py-2 text-xs transition-colors ' +
          (dropTarget !== null ? 'border-primary bg-primary/10 text-primary' : 'border-border text-dim')}>
          <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{dropTarget ? 'Suelta para copiar en ' + dropTarget : 'Suelta archivos o carpetas para copiarlos aquí.'}</span>
        </div>
      </div></>}
      <div className="space-y-3 p-4">
      {progress && <div role="status" className="space-y-2 rounded-xl border border-border bg-inset p-3 text-xs">
        <div className="flex flex-wrap justify-between gap-2">
          <span>{progress.name ? 'Copiando ' + progress.name : 'Preparando copia…'}</span>
          {progress.size > 0 && <span className="text-soft">{formatBytes(progress.bytes)} / {formatBytes(progress.size)}</span>}
        </div>
        <progress aria-label="Progreso de copia" className="h-2 w-full accent-primary" max={progress.size || 1} value={progress.size ? progress.bytes : undefined} />
      </div>}
      {importResult && <div role="status" className="space-y-1 rounded-xl border border-border bg-inset p-3 text-xs text-soft">
        {importResult.copied > 0 && <p className="text-status-success">{importResult.copied} {importResult.copied === 1 ? 'elemento copiado' : 'elementos copiados'}.</p>}
        {importResult.duplicates.length > 0 && <p>Ya existían y se conservaron: {importResult.duplicates.join(', ')}.</p>}
        {importResult.failed.length > 0 && <p className="text-status-danger">No se pudieron copiar: {importResult.failed.join(', ')}.</p>}
      </div>}

      {loadError ? <p role="alert" className="text-sm text-soft">No se pudo leer esta carpeta. Actualiza o vuelve a la carpeta anterior.</p>
        : !entries ? <p role="status" className="text-sm text-soft">Cargando carpeta…</p>
        : entries.length === 0 ? <div className="grid justify-items-center gap-2 rounded-xl border border-dashed border-border bg-inset p-8 text-sm text-soft">
            <FolderOpen className="h-6 w-6 text-dim" aria-hidden="true" />
            <p>{renders ? 'Esta versión todavía no tiene vídeos renderizados.' : 'Esta carpeta está vacía.'}</p>
          </div> : null}
      <div className={!compact && folders.length && files.length ? 'grid gap-4 xl:grid-cols-[200px_minmax(0,1fr)]' : 'space-y-4'}>
      {folders.length > 0 && <div className="space-y-2">
        <h3 className="text-xs font-medium text-dim">Carpetas <span className="ml-1 tabular-nums">{folders.length}</span></h3>
        <ul className={'grid gap-1 rounded-lg border border-border bg-inset p-1.5 ' +
          (!compact && files.length ? 'sm:grid-cols-2 xl:grid-cols-1' : compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-4')}>
          {folders.map(entry => (
            <li key={entry.name} className="min-w-0">
              <button type="button" data-material-folder={entry.name}
                className={'flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-xs font-medium hover:bg-raised focus-visible:outline focus-visible:outline-ring ' +
                  (dropTarget === entry.name ? 'bg-primary/15 text-primary ring-1 ring-primary' : '')}
                onClick={() => navigate([...parts, entry.name])}>
                <Folder className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate" title={entry.name}>{entry.name}</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-dim" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </div>}
      {files.length > 0 && <div className="space-y-2.5">
        <h3 className="text-xs font-medium text-dim">Archivos <span className="ml-1 tabular-nums">{files.length}</span></h3>
        <ul className={view === 'list' ? 'grid gap-1' : 'grid gap-2.5 sm:grid-cols-2 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200 ' + (compact ? '' : 'lg:grid-cols-3')}>
          {files.map(entry => {
            const Icon = icons[entry.kind]
            const path = [...parts, entry.name]
            return <li key={JSON.stringify(path)} className="relative min-w-0 cursor-grab active:cursor-grabbing"
              draggable onDragStart={event => {
                event.preventDefault()
                window.konoApi.dragMaterial(location, path)
              }}>
              <button type="button" disabled={!entry.canOpen}
                aria-label={renders ? 'Reproducir ' + entry.name : undefined}
                className={tile + (view === 'list' ? ' items-center pr-[4.5rem]' : ' flex-col')}
                onClick={() => {
                  if (entry.preview) { setPreviewError(false); setSelected(entry) }
                  else void open(path)
                }}>
                <span className={view === 'list' ? 'ml-2 grid h-8 w-10 shrink-0 place-items-center overflow-hidden rounded bg-raised'
                  : 'grid aspect-video w-full place-items-center overflow-hidden border-b border-border bg-inset'}>
                  {entry.kind === 'image' && entry.preview ? <ImagePreview src={media(entry.name)} name={entry.name} />
                    : entry.kind === 'video' && view === 'gallery'
                      ? <MaterialVideoThumbnail key={entry.modifiedAt + ':' + entry.size} location={location} parts={parts} name={entry.name} />
                    : <span className={'grid place-items-center rounded-md ' + (view === 'list' ? 'h-7 w-8 ' : 'h-10 w-10 ') + accents[entry.kind]}>
                        <Icon className={view === 'list' ? 'h-4 w-4' : 'h-5 w-5'} aria-hidden="true" />
                      </span>}
                </span>
                <span className="flex w-full min-w-0 items-center justify-between gap-2 px-2.5 py-2">
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-medium" title={entry.name}>{entry.name}</span>
                    <span className="block text-[11px] text-soft">{labels[entry.kind]} · {formatBytes(entry.size)}</span>
                  </span>
                  {entry.canOpen && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-dim group-hover:text-primary" aria-hidden="true" />}
                </span>
              </button>
              <div className="absolute right-1.5 top-1.5 flex gap-1">
                {renders ? <Button size="icon" variant="ghost" className="h-7 w-7 bg-inset/95 text-soft"
                  aria-label={'Abrir en reproductor externo ' + entry.name} title="Abrir en reproductor externo" onClick={() => void open(path)}>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Button> : <Button size="icon" variant="ghost" draggable={false} className="h-7 w-7 bg-inset/95 text-soft hover:text-status-danger"
                  aria-label={'Enviar a la papelera ' + entry.name} title="Enviar a la papelera" onClick={() => setToTrash(entry)}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>}
                <button type="button" draggable aria-label={'Arrastrar ' + entry.name} title="Arrastrar archivo"
                  className="grid h-7 w-7 cursor-grab place-items-center rounded-md border border-border bg-inset/95 text-soft hover:text-primary active:cursor-grabbing">
                  <GripVertical className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          })}
        </ul>
      </div>}
      </div>
      </div>

      <Dialog open={Boolean(selected)} onOpenChange={value => { if (!value) setSelected(null) }}>
        {selected && <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="break-all">{selected.name}</DialogTitle>
            <DialogDescription>{labels[selected.kind]} · {formatBytes(selected.size)}</DialogDescription>
          </DialogHeader>
          {selected.kind === 'image' ? <ImagePreview src={media(selected.name)} name={selected.name} full />
            : previewError ? <p role="status" className="text-sm text-soft">Vista previa no disponible. Puedes abrir el archivo en Windows.</p>
            : selected.kind === 'video'
              ? <video src={media(selected.name)} className="max-h-[60vh] w-full" controls autoPlay={renders} preload="metadata" onError={() => setPreviewError(true)} />
              : <audio src={media(selected.name)} className="w-full" controls preload="metadata" onError={() => setPreviewError(true)} />}
          <div>
            <Button size="sm" variant="secondary" onClick={() => void open([...parts, selected.name])}>
              <ExternalLink className="h-3.5 w-3.5" /> {renders ? 'Abrir en reproductor externo' : 'Abrir archivo en Windows'}
            </Button>
          </div>
        </DialogContent>}
      </Dialog>
      <ConfirmDialog open={Boolean(toTrash)} onOpenChange={open => { if (!open && !trashing) setToTrash(null) }}
        title="Enviar archivo a la papelera"
        description={toTrash ? `«${toTrash.name}» se enviará a la papelera desde ${[rootLabel, ...parts].join(' / ')}.` : ''}
        confirmLabel="Enviar a la papelera" destructive loading={trashing} onConfirm={trash} />
    </section>
  )
}
