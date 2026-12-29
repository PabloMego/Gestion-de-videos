import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, ChevronDown, ClipboardCopy, FileText, FolderOpen, Layers3, Link2, Plus, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MaterialBrowser } from '@/components/MaterialBrowser'
import { ReferencesGrid } from '@/components/ReferencesGrid'
import { projectDisplayName } from '@/lib/utils'
import type { MaterialLocation, MotionRecord, MotionSpec } from '../../electron/types'

const field = 'w-full rounded-lg border border-input bg-inset px-3 py-2 text-sm text-foreground'
type ResourceTab = 'Referencias' | 'Enlaces'
type PreparedRequest = Awaited<ReturnType<typeof window.konoApi.previewMotionVersion>>
const resourceTabs = [
  ['Referencias', 'Archivos'],
  ['Enlaces', 'Enlaces'],
] as const

function fail(error: unknown) {
  toast.error(error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '') : 'No se pudo completar la operación.')
}

export function MotionWorkspacePanel({
  folder, name, projects, projectFilter, refreshToken = 0,
}: {
  folder: string
  name: string
  projects: string[]
  projectFilter?: string
  refreshToken?: number
}) {
  const [manual, setManual] = useState<Awaited<ReturnType<typeof window.konoApi.getStyleManual>> | null>(null)
  const [draft, setDraft] = useState('')
  const [motions, setMotions] = useState<MotionRecord[]>([])
  const [active, setActive] = useState<MotionRecord | null>(null)
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notes, setNotes] = useState('')
  const [prepared, setPrepared] = useState<PreparedRequest | null>(null)
  const [reserved, setReserved] = useState(false)
  const [codexUrl, setCodexUrl] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const [resources, setResources] = useState<ResourceTab>('Referencias')
  const [referenceTarget, setReferenceTarget] = useState('')
  const [imports, setImports] = useState(0)
  const [renderSelection, setRenderSelection] = useState('')

  const linkedProject = active ? active.projectLink : projectFilter
  const motionId = active?.id
  const location = useMemo<Extract<MaterialLocation, { kind: 'motionReferences' }> | null>(() => {
    if (linkedProject) return { kind: 'motionReferences', client: folder, scope: 'Videos', name: linkedProject }
    return motionId ? { kind: 'motionReferences', client: folder, scope: 'Motions', name: motionId } : null
  }, [folder, linkedProject, motionId])

  useEffect(() => {
    let current = true
    setReferenceTarget('')
    if (location) window.konoApi.getMotionReferenceFolder(location).then(target => {
      if (current) setReferenceTarget(target)
    }).catch(err => { if (current) fail(err) })
    return () => { current = false }
  }, [location])
  const displayed = motions.filter(motion => (showArchived || !motion.archived) &&
    (!projectFilter || showAll || motion.projectLink === projectFilter))
  const dirtyManual = manual !== null && manual.content !== draft
  const versions = active?.versions ?? []
  const renderVersion = versions.find(version => version.id === renderSelection)
    ?? versions.find(version => version.id === active?.finalVersion)
    ?? versions.at(-1)
  const renderId = renderVersion?.id
  const renderLocation = useMemo<MaterialLocation | null>(() =>
    motionId && renderId ? { kind: 'motionRenders', client: folder, motion: motionId, version: renderId } : null,
  [folder, motionId, renderId])

  useEffect(() => {
    let current = true
    Promise.all([
      window.konoApi.getStyleManual(folder),
      window.konoApi.listMotions(folder),
      window.konoApi.getClientProfile(folder),
    ]).then(([style, list, profile]) => {
      if (!current) return
      setManual(style)
      setDraft(style.content)
      setMotions(list)
      setActive(list.find(motion => !motion.archived && (!projectFilter || motion.projectLink === projectFilter)) ?? null)
      setCodexUrl(profile.codexUrl || '')
    }).catch(err => { if (current) fail(err) })
    return () => { current = false }
  }, [folder, projectFilter])

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    try { await fn() } catch (error) { fail(error) } finally { setBusy(false) }
  }
  const reload = async (id = active?.id) => {
    const list = await window.konoApi.listMotions(folder)
    setMotions(list)
    setActive(list.find(motion => motion.id === id) ?? null)
  }
  const selectMotion = (id: string) => {
    setRenderSelection('')
    setActive(motions.find(motion => motion.id === id) ?? null)
    setNotes('')
    setPrepared(null)
    setReserved(false)
  }
  const change = (patch: Partial<MotionRecord>) => {
    setActive(motion => motion && { ...motion, ...patch })
    setPrepared(null)
  }
  const changeSpec = (patch: Partial<MotionSpec>) => {
    if (active) change({ spec: { ...active.spec, ...patch } })
  }
  const save = async (motion: MotionRecord) => {
    const { name, description, category, spec, state, archived, projectLink } = motion
    await window.konoApi.updateMotion(folder, motion.id, { name, description, category, spec, state, archived, projectLink })
    setMotions(list => list.map(item => item.id === motion.id ? motion : item))
  }
  const create = (event: React.FormEvent) => {
    event.preventDefault()
    if (!newName.trim()) return
    void run(async () => {
      const motion = await window.konoApi.createMotion(folder, newName, '', 'Otro', { resolution: '1920x1080', fps: 30, format: 'MP4', alpha: false })
      if (projectFilter) await window.konoApi.updateMotion(folder, motion.id, { projectLink: projectFilter })
      await reload(motion.id)
      setNewName('')
      setCreating(false)
      setRenderSelection('')
      setNotes('')
      setPrepared(null)
    })
  }
  const prepare = () => {
    if (!active) return
    void run(async () => {
      await save(active)
      setPrepared(await window.konoApi.previewMotionVersion(folder, name, active.id, notes))
      setReserved(false)
    })
  }
  const reserveAndCopy = () => {
    if (!active || !prepared) return
    void run(async () => {
      const result = await window.konoApi.reserveMotionVersion(folder, name, active.id, notes, prepared)
      setPrepared(result)
      setReserved(true)
      await window.konoApi.copyToClipboard(result.prompt)
      await reload(active.id)
      toast.success('Petición copiada. Puedes pegarla en Codex o Kumo.')
    })
  }
  if (!manual) return <p role="status" className="text-sm text-soft">Cargando Motion Graphics…</p>

  const updateAfterImport = () => {
    setImports(count => count + 1)
    if (!reserved) setPrepared(null)
  }

  return (
    <div className="space-y-4">
      <section className="workspace-panel overflow-hidden" aria-label="Encargos de Motion Graphics">
        <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold">Motion Graphics</h2>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={() => setCreating(value => !value)} aria-expanded={creating}>
            <Plus className="h-4 w-4" /> Nuevo motion
          </Button>
        </header>

        <div className="space-y-3 border-t border-border px-4 py-3">
          {creating && <form className="flex flex-wrap items-end gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3" onSubmit={create}>
            <label className="min-w-[220px] flex-1 space-y-1 text-xs text-soft">Nombre del motion
              <Input autoFocus value={newName} onChange={event => setNewName(event.target.value)} placeholder="P. ej. Entrada del título" />
            </label>
            <Button disabled={busy || !newName.trim()} type="submit">Crear motion</Button>
          </form>}
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-[200px] flex-1 space-y-1 text-xs text-soft">Motion
              <select className={field} value={displayed.some(motion => motion.id === active?.id) ? active?.id : ''}
                onChange={event => selectMotion(event.target.value)}>
                <option value="">Selecciona un motion</option>
                {displayed.map(motion => <option key={motion.id} value={motion.id}>{motion.name}{motion.archived ? ' (archivado)' : ''}</option>)}
              </select>
            </label>
            <div className="flex flex-wrap gap-3 py-2 text-xs text-soft">
              {projectFilter && <label className="flex gap-1.5"><input type="checkbox" checked={showAll} onChange={event => setShowAll(event.target.checked)} /> Otros proyectos</label>}
              <label className="flex gap-1.5"><input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)} /> Archivados</label>
            </div>
          </div>
        </div>
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section className="workspace-panel min-w-0 space-y-4 p-4 sm:p-5" aria-label="Petición del motion">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-semibold"><FileText className="h-4 w-4 text-primary" /> Petición del motion</h3>
            {active && <span className="text-xs text-soft">{active.state}</span>}
          </div>
          {active && displayed.some(motion => motion.id === active.id) ? <>
            <label className="block space-y-1.5 text-xs font-medium text-soft">¿Qué quieres animar?
              <textarea className={field} rows={4} value={active.description}
                onChange={event => change({ description: event.target.value })} placeholder="Describe qué entra en pantalla, cómo se mueve y para qué vídeo." />
            </label>
            <label className="block space-y-1.5 text-xs font-medium text-soft">Notas de estilo para esta versión
              <textarea className={field} rows={2} value={notes} onChange={event => { setNotes(event.target.value); setPrepared(null) }}
                placeholder="Colores, ritmo o detalles concretos de las referencias." />
            </label>

            <div className="flex flex-wrap gap-2">
              <Button disabled={busy || active.archived || !active.description.trim() || dirtyManual} onClick={prepare}>
                <Sparkles className="h-4 w-4" /> Preparar petición para Codex / Kumo
              </Button>
              <Button variant="ghost" disabled={busy} onClick={() => void run(async () => { await save(active); toast.success('Motion guardado.') })}>Guardar borrador</Button>
            </div>
            {dirtyManual && <p className="text-xs text-status-warn">Guarda el manual para incluir sus cambios en la petición.</p>}
            {prepared && <div className="space-y-3 rounded-xl border border-primary/25 bg-inset p-3">
              <p className="text-sm font-semibold">{reserved ? 'Petición guardada' : 'Vista previa'} · {prepared.version}</p>
              <textarea className={field + ' font-mono'} aria-label="Petición preparada" rows={8} readOnly value={prepared.prompt} />
              <div className="flex flex-wrap gap-2">
                {reserved
                  ? <Button size="sm" onClick={() => window.konoApi.copyToClipboard(prepared.prompt).then(() => toast.success('Petición copiada.')).catch(fail)}><ClipboardCopy className="h-4 w-4" /> Copiar petición</Button>
                  : <Button size="sm" disabled={busy} onClick={reserveAndCopy}><ClipboardCopy className="h-4 w-4" /> Reservar versión y copiar</Button>}
                {codexUrl && <Button size="sm" variant="secondary" onClick={() => window.konoApi.openExternalUrl(codexUrl).catch(fail)}>
                  <ArrowUpRight className="h-4 w-4" /> Abrir vínculo de Codex
                </Button>}
              </div>
            </div>}
          </> : <p className="rounded-xl border border-dashed border-border bg-inset p-4 text-sm text-soft">
            Selecciona un motion o crea uno para describir la animación.
          </p>}
        </section>

        <section className="min-w-0 space-y-2.5" aria-label="Material visual del motion">
          <div className="workspace-panel flex flex-wrap gap-1 p-1.5" role="group" aria-label="Secciones de material visual">
            {resourceTabs.map(([key, label]) => <Button key={key} size="sm" variant={resources === key ? 'default' : 'ghost'}
              aria-pressed={resources === key} onClick={() => setResources(key)}>
              {key === 'Enlaces' ? <Link2 className="h-3.5 w-3.5" /> : <Layers3 className="h-3.5 w-3.5" />} {label}
            </Button>)}
          </div>
          {!location ? <p className="workspace-panel p-4 text-sm text-soft">Selecciona un motion para ver sus referencias.</p>
            : resources === 'Enlaces' ? referenceTarget && <ReferencesGrid targetDir={referenceTarget} refreshToken={refreshToken + imports} compact linksOnly />
            : <MaterialBrowser key={JSON.stringify(location)} location={location} refreshToken={refreshToken + imports} onImported={updateAfterImport} compact />}

        </section>
      </div>

      {active && displayed.some(motion => motion.id === active.id) &&
        <section className="workspace-panel space-y-3 p-4 sm:p-5" aria-labelledby="motion-renders-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="motion-renders-heading" className="text-base font-semibold">Renders y versiones</h3>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(async () => {
              const list = await window.konoApi.listMotions(folder)
              setMotions(list)
              const updated = list.find(motion => motion.id === active.id)
              if (updated) setActive(current => current?.id === updated.id ? { ...current, versions: updated.versions, finalVersion: updated.finalVersion } : current)
            })}>Actualizar versiones</Button>
          </div>
          {renderVersion && renderLocation ? <>
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-[220px] flex-1 space-y-1 text-xs text-soft">
                Versión
                <select className={field} value={renderVersion.id} onChange={event => setRenderSelection(event.target.value)}>
                  {versions.map(version => <option key={version.id} value={version.id}>
                    {version.id} · {active.finalVersion === version.id ? 'Definitiva' : version.files.length ? 'Lista para revisar' : 'Pendiente de render'}
                  </option>)}
                </select>
              </label>
              {renderVersion.hasPrompt && <Button size="sm" variant="ghost" onClick={() => void run(async () => {
                const prompt = await window.konoApi.readMotionVersionPrompt(folder, active.id, renderVersion.id)
                await window.konoApi.copyToClipboard(prompt)
                toast.success('Petición de ' + renderVersion.id + ' copiada.')
              })}>Copiar petición guardada</Button>}
              <Button size="sm" variant="ghost" disabled={busy || !renderVersion.files.length || renderVersion.id === active.finalVersion}
                onClick={() => void run(async () => {
                  await window.konoApi.updateMotion(folder, active.id, { finalVersion: renderVersion.id })
                  setActive(current => current?.id === active.id ? { ...current, finalVersion: renderVersion.id } : current)
                  setMotions(list => list.map(motion => motion.id === active.id ? { ...motion, finalVersion: renderVersion.id } : motion))
                })}>Elegir definitiva</Button>
            </div>
            {renderVersion.notes && <p className="text-xs text-soft">{renderVersion.notes}</p>}
            <MaterialBrowser key={active.id + '/' + renderVersion.id} location={renderLocation} refreshToken={refreshToken} />
          </> : <p className="text-sm text-soft">Todavía no hay versiones reservadas para este motion.</p>}
        </section>}

      <details className="workspace-panel group p-4 sm:p-5">
        <summary className="flex cursor-pointer items-center justify-between gap-2 text-sm font-semibold">
          <span className="flex items-center gap-2"><FileText className="h-4 w-4 text-primary" /> Manual y marca del cliente</span>
          <ChevronDown className="h-4 w-4 text-soft transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-4 space-y-2">
          <textarea className={field + ' font-mono'} aria-label="Manual de estilo" rows={9} value={draft} onChange={event => { setDraft(event.target.value); setPrepared(null) }} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy || !dirtyManual} onClick={() => void run(async () => {
              await window.konoApi.saveStyleManual(folder, draft)
              setManual({ ...manual, content: draft })
              toast.success('Manual guardado.')
            })}>Guardar manual</Button>
            <Button size="sm" variant="secondary" onClick={() => window.konoApi.openFile(manual.manual).catch(fail)}>Abrir manual</Button>
            <Button size="sm" variant="secondary" onClick={() => window.konoApi.openInExplorer(manual.projects).catch(fail)}>Carpeta de proyectos</Button>
          </div>
        </div>
      </details>

      {active && displayed.some(motion => motion.id === active.id) && <>
        <details className="workspace-panel p-4 sm:p-5">
          <summary className="cursor-pointer text-sm font-semibold">Proyecto y ajustes de exportación</summary>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs text-soft">Nombre<Input value={active.name} onChange={event => change({ name: event.target.value })} /></label>
            <label className="space-y-1 text-xs text-soft">Categoría<Input value={active.category} onChange={event => change({ category: event.target.value })} /></label>
            <label className="space-y-1 text-xs text-soft">Proyecto de vídeo
              <select className={field} value={active.projectLink} onChange={event => change({ projectLink: event.target.value })}>
                <option value="">Sin vincular</option>
                {[...new Set([...projects, ...(active.projectLink ? [active.projectLink] : [])])].map(project => <option key={project} value={project}>{projectDisplayName(project, name)}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-xs text-soft">Estado
              <select className={field} value={active.state} onChange={event => change({ state: event.target.value as MotionRecord['state'] })}>
                {['Pendiente', 'En producción', 'En revisión', 'Aprobado'].map(state => <option key={state}>{state}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-xs text-soft">Resolución<Input value={active.spec.resolution} onChange={event => changeSpec({ resolution: event.target.value })} /></label>
            <label className="space-y-1 text-xs text-soft">FPS<Input type="number" min={1} max={120} value={active.spec.fps} onChange={event => changeSpec({ fps: Number(event.target.value) })} /></label>
            <label className="space-y-1 text-xs text-soft">Formato
              <select className={field} value={active.spec.format} onChange={event => changeSpec({
                format: event.target.value as MotionSpec['format'], alpha: event.target.value !== 'MP4' && active.spec.alpha,
              })}>{['MP4', 'MOV', 'WebM'].map(format => <option key={format}>{format}</option>)}</select>
            </label>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" disabled={active.spec.format === 'MP4'} checked={active.spec.alpha}
              onChange={event => changeSpec({ alpha: event.target.checked })} /> Transparencia</label>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {active.projectPath && <Button size="sm" variant="secondary" onClick={() => window.konoApi.openInExplorer(active.projectPath!).catch(fail)}><FolderOpen className="h-4 w-4" /> Abrir proyecto fuente</Button>}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(async () => { await save({ ...active, archived: !active.archived }); await reload(); setPrepared(null) })}>
              {active.archived ? 'Restaurar motion' : 'Archivar motion'}
            </Button>
          </div>
        </details>


      </>}
    </div>
  )
}
