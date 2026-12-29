import { useCallback, useEffect, useRef, useState } from 'react'
import { Copy, Download, ExternalLink, Eye, FolderOpen, Link2, Play, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { VideoThumbnail } from '@/components/VideoThumbnail'
import { formatBytes, mediaUrl } from '@/lib/utils'
import type { ReferenceFileInfo } from '@/types/workspace'
import type { ReferenceLinkInfo, ReferenceLinkInput } from '../../electron/types'
import { inferReferenceLinkCategory } from '../../electron/referenceLinkCategory'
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
  linksOnly?: boolean
}

export function ReferencesGrid({
  targetDir,
  emptyMessage = 'No hay referencias guardadas todavía',
  refreshToken = 0,
  compact = false,
  linksOnly = false,
}: ReferencesGridProps) {
  const [items, setItems] = useState<ReferenceFileInfo[]>([])
  const [links, setLinks] = useState<ReferenceLinkInfo[]>([])
  const [linkError, setLinkError] = useState('')
  const [formCategory, setFormCategory] = useState<ReferenceLinkInput['category']>()
  const [movingLink, setMovingLink] = useState(false)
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
      linksOnly ? Promise.resolve([]) : window.konoApi.listReferences(targetDir),
      window.konoApi.listReferenceLinks(targetDir),
    ])
    if (id !== latestLoad.current || currentTarget.current !== targetDir) return
    if (files.status === 'fulfilled') setItems(files.value)
    else { setItems([]); toast.error(message(files.reason)) }
    if (external.status === 'fulfilled') { setLinks(external.value); setLinkError('') }
    else { setLinks([]); setLinkError(message(external.reason)) }
    setLoading(false)
  }, [targetDir, linksOnly])

  useEffect(() => {
    setItems([]); setLinks([]); setLinkError(''); setFormCategory(undefined)
    setUrl(''); setTitle(''); setNote(''); setFormError(''); setToDelete(null); setLinkToDelete(null)
    return () => { latestLoad.current++ }
  }, [targetDir])
  useEffect(() => { void load() }, [load, refreshToken])

  const addLink = async (event: React.FormEvent) => {
    event.preventDefault()
    if (savingLink || !formCategory) return
    setSavingLink(true); setFormError('')
    try {
      await window.konoApi.addReferenceLink(targetDir, { url, title, note, category: formCategory })
      if (currentTarget.current === targetDir) {
        setUrl(''); setTitle(''); setNote(''); setFormCategory(undefined)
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
      toast.success('Enlace quitado de Workspace.')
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

  const moveLink = async (link: ReferenceLinkInfo, category: 'video' | 'download') => {
    setMovingLink(true)
    try {
      await window.konoApi.categorizeReferenceLink(targetDir, link.id, category)
      await load()
      toast.success('Enlace clasificado.')
    } catch (err) {
      toast.error(message(err))
    } finally {
      setMovingLink(false)
    }
  }

  const grid = compact
    ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
    : 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'

  const renderLink = (link: ReferenceLinkInfo) => {
    const { host, type } = linkPlatform(link.url)
    const manual = link.source === 'metadata' && inferReferenceLinkCategory(link.url) === 'unclassified'
    return (
      <article key={link.id} className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface">
        {link.category === 'video' && (
          <button type="button" onClick={() => openLink(link)} aria-label={'Abrir ' + (link.title || host)}
            className="group relative flex aspect-video w-full flex-col items-center justify-center gap-2 overflow-hidden bg-gradient-to-br from-brand-blue/35 to-brand-lilac/35 text-primary">
            <ReferenceLinkThumbnail url={link.url} host={host} type={type} />
          </button>
        )}
        <div className="flex flex-1 flex-col gap-2 p-3">
          <h3 className="flex items-start gap-2 break-all text-sm font-semibold">
            {link.category === 'download' && <Download className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
            {link.title || host}
          </h3>
          <p className="truncate text-xs text-soft" title={link.url}>{link.url}</p>
          {link.note && <p className="whitespace-pre-wrap break-words text-xs text-soft">{link.note}</p>}
          {link.source === 'shortcut' && <p className="text-[11px] text-dim">Acceso directo .url existente</p>}
          <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
            <Button size="sm" className="flex-1" variant="secondary" onClick={() => openLink(link)}>
              <ExternalLink className="h-3.5 w-3.5" /> Abrir enlace
            </Button>
            <Button size="icon" variant="ghost" aria-label="Copiar enlace" title="Copiar enlace" onClick={() => copyLink(link)}>
              <Copy className="h-3.5 w-3.5" />
            </Button>
            {link.source === 'metadata' && <Button size="icon" variant="ghost" aria-label="Quitar enlace" title="Quitar enlace" onClick={() => setLinkToDelete(link)}>
              <Trash2 className="h-3.5 w-3.5 text-status-danger" />
            </Button>}
          </div>
          {manual && <div className="flex flex-wrap gap-1">
            {link.category !== 'video' && <Button size="sm" variant="ghost" disabled={movingLink} onClick={() => void moveLink(link, 'video')}>Mover a referencias</Button>}
            {link.category !== 'download' && <Button size="sm" variant="ghost" disabled={movingLink} onClick={() => void moveLink(link, 'download')}>Mover a descargas</Button>}
          </div>}
        </div>
      </article>
    )
  }

  const toggleForm = (category: 'video' | 'download') => {
    setFormCategory(formCategory === category ? undefined : category)
    setFormError('')
  }

  const renderForm = (category: 'video' | 'download') => formCategory === category && (
    <form className="workspace-panel space-y-3 p-4" onSubmit={addLink}>
      <h3 className="text-sm font-semibold">{category === 'video' ? 'Guardar referencia audiovisual' : 'Guardar enlace de descarga'}</h3>
      <label className="block space-y-1 text-xs text-soft">Enlace HTTPS
        <Input autoFocus required type="url" maxLength={8192} placeholder={category === 'video' ? 'https://youtu.be/…' : 'https://gofile.io/…'} value={url} onChange={e => setUrl(e.target.value)} disabled={savingLink} />
      </label>
      <label className="block space-y-1 text-xs text-soft">Título (opcional)
        <Input maxLength={240} value={title} onChange={e => setTitle(e.target.value)} disabled={savingLink} />
      </label>
      <label className="block space-y-1 text-xs text-soft">Nota (opcional)
        <textarea rows={2} maxLength={4000} value={note} onChange={e => setNote(e.target.value)} disabled={savingLink} className="block w-full rounded-lg border border-input bg-inset px-3 py-2 text-sm text-foreground" />
      </label>
      {formError && <p role="alert" className="text-xs text-status-danger">{formError}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" disabled={savingLink} onClick={() => toggleForm(category)}>Cancelar</Button>
        <Button type="submit" disabled={savingLink || !url.trim()}>{savingLink ? 'Guardando…' : 'Guardar enlace'}</Button>
      </div>
    </form>
  )

  const videos = links.filter(link => link.category === 'video')
  const downloads = links.filter(link => link.category === 'download')
  const unclassified = links.filter(link => link.category === 'unclassified')

  return (
    <div className="space-y-4">
      {linkError && <p role="alert" className="rounded-lg border border-border p-3 text-xs text-status-danger">No se pudieron leer los enlaces. {linkError}</p>}
      <section aria-label="Referencias audiovisuales" className="workspace-panel space-y-4 overflow-hidden p-4 sm:p-5">
        <div className="-mx-4 -mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-gradient-to-r from-brand-blue/15 to-transparent p-4 sm:-mx-5 sm:-mt-5 sm:p-5">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
              <Play className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="font-display text-lg font-semibold">Referencias audiovisuales</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!linksOnly && <Button size="sm" variant="ghost" onClick={handleOpenFolder}><FolderOpen className="h-3.5 w-3.5" /> Abrir carpeta de referencias</Button>}
            {!linksOnly && <Button size="sm" variant="secondary" onClick={handleAdd}><Plus className="h-3.5 w-3.5" /> Añadir archivo</Button>}
            <Button size="sm" onClick={() => toggleForm('video')} aria-expanded={formCategory === 'video'} disabled={Boolean(linkError) || savingLink}>
              <Link2 className="h-3.5 w-3.5" /> Añadir referencia
            </Button>
          </div>
        </div>
        {renderForm('video')}
        {loading ? <p role="status" className="text-xs text-soft">Cargando referencias…</p>
          : items.length === 0 && videos.length === 0 ? <p className="text-xs text-soft">{emptyMessage}</p>
          : <div className={grid}>
              {videos.map(renderLink)}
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
            </div>}
      </section>

      <section aria-label="Enlaces de descarga" className="workspace-panel space-y-4 overflow-hidden p-4 sm:p-5">
        <div className="-mx-4 -mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-gradient-to-r from-brand-lilac/15 to-transparent p-4 sm:-mx-5 sm:-mt-5 sm:p-5">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-status-violet/20 bg-status-violet/10 text-status-violet">
              <Download className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="font-display text-lg font-semibold">Enlaces de descarga</h2>
          </div>
          <Button size="sm" variant="secondary" onClick={() => toggleForm('download')} aria-expanded={formCategory === 'download'} disabled={Boolean(linkError) || savingLink}>
            <Download className="h-3.5 w-3.5" /> Añadir enlace de descarga
          </Button>
        </div>
        {renderForm('download')}
        {loading ? <p role="status" className="text-xs text-soft">Cargando enlaces…</p>
          : downloads.length === 0 ? <p className="text-xs text-soft">No hay enlaces de descarga guardados.</p>
          : <div className={grid}>{downloads.map(renderLink)}</div>}
      </section>

      {unclassified.length > 0 && <section aria-label="Enlaces sin clasificar" className="workspace-panel space-y-3 p-4">
        <h2 className="text-sm font-semibold">Enlaces sin clasificar</h2>
        <div className={grid}>{unclassified.map(renderLink)}</div>
      </section>}

      <ConfirmDialog open={Boolean(linkToDelete)} onOpenChange={open => { if (!open && !deleting) setLinkToDelete(null) }} title="Quitar enlace" description="El enlace dejará de aparecer entre los enlaces guardados en Workspace." confirmLabel="Quitar enlace" destructive loading={deleting} onConfirm={removeLink}/>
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
