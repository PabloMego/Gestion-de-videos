import { useCallback, useEffect, useRef, useState } from 'react'
import { Copy, ExternalLink, Eye, FolderOpen, Image as ImageIcon, Link2, Play, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { VideoThumbnail } from '@/components/VideoThumbnail'
import { formatBytes, mediaUrl } from '@/lib/utils'
import type { ReferenceFileInfo } from '@/types/workspace'
import type { ReferenceLinkInfo } from '../../electron/types'
import { youtubeThumbnailUrl } from '../../electron/youtubeThumbnail'

function ReferenceLinkThumbnail({ url, host, type }: { url: string; host: string; type: string }) {
  const thumbnail = youtubeThumbnailUrl(url)
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [thumbnail])
  return <>
    {thumbnail && !failed ? <>
      <img src={thumbnail} alt="Miniatura original de YouTube" referrerPolicy="no-referrer" loading="lazy"
        className="absolute inset-0 h-full w-full object-cover" onError={() => setFailed(true)} />
      <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-black/75 px-2 py-1 text-[10px] font-semibold text-white"><Play className="h-3 w-3" /> YouTube</span>
      <span className="absolute inset-0 grid place-items-center bg-black/0 opacity-0 transition-all group-hover:bg-black/25 group-hover:opacity-100"><Play className="h-8 w-8 rounded-full bg-black/70 p-1.5 text-white" /></span>
    </> : <>
      <Link2 className="h-8 w-8" strokeWidth={1.5}/><span className="text-sm font-semibold">{type}</span>
      <span className="max-w-full truncate px-3 text-xs text-soft">{host}</span>
    </>}
  </>
}

function linkPlatform(url: string) {
  const host = new URL(url).hostname.toLowerCase()
  const match = (domain: string) => host === domain || host.endsWith('.' + domain)
  const type = match('youtube.com') || host === 'youtu.be' ? 'YouTube' : match('twitch.tv') ? 'Twitch' : match('vimeo.com') ? 'Vimeo' : match('drive.google.com') ? 'Drive' : match('instagram.com') ? 'Instagram' : match('tiktok.com') ? 'TikTok' : 'Web'
  return { host, type }
}
const message = (err: unknown) => err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '') : 'No se pudo completar la operación.'

interface ReferencesGridProps {
  targetDir: string
  emptyMessage?: string
  refreshToken?: number
  compact?: boolean
}

export function ReferencesGrid({
  targetDir,
  emptyMessage = 'No hay referencias guardadas todavía',
  refreshToken = 0,
  compact = false,
}: ReferencesGridProps) {
  const [items, setItems] = useState<ReferenceFileInfo[]>([])
  const [links, setLinks] = useState<ReferenceLinkInfo[]>([])
  const [linkError, setLinkError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [url, setUrl] = useState('')
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [savingLink, setSavingLink] = useState(false)
  const [formError, setFormError] = useState('')
  const [linkToDelete, setLinkToDelete] = useState<ReferenceLinkInfo | null>(null)
  const latestLoad = useRef(0)
  const currentTarget = useRef(targetDir)
  currentTarget.current = targetDir
  const [loading, setLoading] = useState(true)
  const [toDelete, setToDelete] = useState<ReferenceFileInfo | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    if (currentTarget.current !== targetDir) return
    const id = ++latestLoad.current
    setLoading(true)
    const [files, external] = await Promise.allSettled([
      window.konoApi.listReferences(targetDir),
      window.konoApi.listReferenceLinks(targetDir),
    ])
    if (id !== latestLoad.current || currentTarget.current !== targetDir) return
    if (files.status === 'fulfilled') setItems(files.value)
    else { setItems([]); toast.error(message(files.reason)) }
    if (external.status === 'fulfilled') { setLinks(external.value); setLinkError('') }
    else { setLinks([]); setLinkError(message(external.reason)) }
    setLoading(false)
  }, [targetDir])

  useEffect(() => {
    setItems([]); setLinks([]); setLinkError(''); setShowForm(false)
    setUrl(''); setTitle(''); setNote(''); setFormError(''); setToDelete(null); setLinkToDelete(null)
    return () => { latestLoad.current++ }
  }, [targetDir])
  useEffect(() => { void load() }, [load, refreshToken])

  const addLink = async (event: React.FormEvent) => {
    event.preventDefault()
    if (savingLink) return
    setSavingLink(true); setFormError('')
    try {
      await window.konoApi.addReferenceLink(targetDir, { url, title, note })
      if (currentTarget.current === targetDir) {
        setUrl(''); setTitle(''); setNote(''); setShowForm(false)
        await load()
      }
      toast.success('Enlace guardado.')
    } catch (err) { if (currentTarget.current === targetDir) setFormError(message(err)) }
    finally { setSavingLink(false) }
  }
  const removeLink = async () => {
    if (!linkToDelete) return
    setDeleting(true)
    try {
      await window.konoApi.removeReferenceLink(targetDir, linkToDelete.id)
      setLinkToDelete(null); await load()
      toast.success('Enlace quitado; el contenido original no se ha modificado.')
    } catch (err) { toast.error(message(err)) }
    finally { setDeleting(false) }
  }
  const openLink = (link: ReferenceLinkInfo) => window.konoApi.openExternalUrl(link.url).catch(err => toast.error(message(err)))
  const copyLink = (link: ReferenceLinkInfo) => window.konoApi.copyToClipboard(link.url).then(() => toast.success('Enlace copiado.')).catch(err => toast.error(message(err)))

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
        <div className="text-xs text-soft">
          {items.length} {items.length === 1 ? 'archivo' : 'archivos'} · {links.length} {links.length === 1 ? 'enlace' : 'enlaces'}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="ghost" onClick={handleOpenFolder}>
            <FolderOpen className="h-3.5 w-3.5" />
            Abrir carpeta
          </Button>
          <Button size="sm" variant="secondary" onClick={handleAdd}>
            <Plus className="h-3.5 w-3.5" />
            Añadir archivo
          </Button>
          <Button size="sm" onClick={() => { setShowForm(v => !v); setFormError('') }} aria-expanded={showForm} disabled={Boolean(linkError)}>
            <Link2 className="h-3.5 w-3.5" /> Añadir enlace
          </Button>
        </div>
      </div>
      {linkError && <p role="alert" className="rounded-lg border border-border p-3 text-xs text-status-danger">No se pudieron leer los enlaces: {linkError}. Los archivos locales se conservan.</p>}
      {showForm && <form className="workspace-panel space-y-3 p-4" onSubmit={addLink}>
        <h3 className="text-sm font-semibold">Guardar referencia web</h3>
        <label className="block space-y-1 text-xs text-soft">Enlace HTTPS <Input autoFocus required type="url" maxLength={8192} placeholder="https://youtu.be/..." value={url} onChange={e => setUrl(e.target.value)} disabled={savingLink}/></label>
        <label className="block space-y-1 text-xs text-soft">Título (opcional) <Input maxLength={240} placeholder="Ej.: Transición del minuto 2:10" value={title} onChange={e => setTitle(e.target.value)} disabled={savingLink}/></label>
        <label className="block space-y-1 text-xs text-soft">Nota (opcional) <textarea rows={2} maxLength={4000} value={note} onChange={e => setNote(e.target.value)} disabled={savingLink} className="block w-full rounded-lg border border-input bg-inset px-3 py-2 text-sm text-foreground" placeholder="Qué quieres tomar como referencia, timestamps..."/></label>
        {formError && <p role="alert" className="text-xs text-status-danger">{formError}</p>}
        <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="ghost" disabled={savingLink} onClick={() => { setShowForm(false); setFormError('') }}>Cancelar</Button><Button type="submit" disabled={savingLink || !url.trim()}>{savingLink ? 'Guardando…' : 'Guardar enlace'}</Button></div>
        <p className="text-xs text-soft">Se guarda la URL completa, incluidos los timestamps. No se descarga el vídeo.</p>
      </form>}

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-lg border border-line/[0.06] bg-surface" />
          ))}
        </div>
      ) : items.length === 0 && links.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line/[0.08] bg-inset py-14 text-center">
          <ImageIcon className="mb-2.5 h-8 w-8 text-dim" />
          <p className="text-xs font-medium text-soft">{emptyMessage}</p>
          <p className="mt-1 text-[11px] text-dim">
            Añade un enlace web, una imagen o un vídeo local.
          </p>
        </div>
      ) : (
        <div className={compact ? "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" : "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"}>
          {links.map(link => {
            const {host, type} = linkPlatform(link.url)
            return <article key={link.id} className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface">
              <button type="button" onClick={() => openLink(link)} aria-label={'Abrir ' + (link.title || host)} className="group relative flex aspect-video w-full flex-col items-center justify-center gap-2 overflow-hidden bg-gradient-to-br from-brand-blue/35 to-brand-lilac/35 text-primary">
                <ReferenceLinkThumbnail url={link.url} host={host} type={type} />
              </button>
              <div className="flex flex-1 flex-col gap-2 p-3">
                <h3 className="break-words text-sm font-semibold">{link.title || host}</h3>
                <p className="truncate text-xs text-soft" title={link.url}>{link.url}</p>
                {link.note && <p className="whitespace-pre-wrap break-words text-xs text-soft">{link.note}</p>}
                {link.source === 'shortcut' && <p className="text-[11px] text-dim">Acceso directo .url existente (se conserva)</p>}
                <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                  <Button size="sm" className="flex-1" variant="secondary" onClick={() => openLink(link)}><ExternalLink className="h-3.5 w-3.5"/> Abrir enlace</Button>
                  <Button size="icon" variant="ghost" aria-label="Copiar enlace" title="Copiar enlace" onClick={() => copyLink(link)}><Copy className="h-3.5 w-3.5"/></Button>
                  {link.source === 'metadata' && <Button size="icon" variant="ghost" aria-label="Quitar enlace" title="Quitar enlace" onClick={() => setLinkToDelete(link)}><Trash2 className="h-3.5 w-3.5 text-status-danger"/></Button>}
                </div>
              </div>
            </article>
          })}
          {items.map((item) => (
            <div
              key={item.filePath}
              className="group flex flex-col overflow-hidden rounded-lg border border-line/[0.08] bg-surface transition-colors hover:border-line/[0.16]"
            >
              <button
                type="button"
                onClick={() => window.konoApi.openFile(item.filePath)}
                className="relative aspect-video w-full overflow-hidden bg-inset"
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
                  <p className="truncate text-xs font-medium text-foreground" title={item.fileName}>
                    {item.fileName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-dim">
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

      <ConfirmDialog open={Boolean(linkToDelete)} onOpenChange={open => { if (!open && !deleting) setLinkToDelete(null) }} title="Quitar enlace" description="Solo se quitará la referencia de Workspace. No se borrará el vídeo ni el contenido de Internet." confirmLabel="Quitar enlace" destructive loading={deleting} onConfirm={removeLink}/>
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
