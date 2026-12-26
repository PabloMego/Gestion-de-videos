import { useEffect, useState } from 'react'
import { FileText, FolderOpen, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { VideoThumbnail } from '@/components/VideoThumbnail'
import { ReferencesGrid } from '@/components/ReferencesGrid'
import { mediaUrl, projectDisplayName } from '@/lib/utils'
import type { MotionRecord, MotionSpec } from '../../electron/types'

const field = 'w-full rounded-lg border border-input bg-inset px-3 py-2 text-sm text-foreground'
function fail(e: unknown) { toast.error(e instanceof Error ? e.message : 'No se pudo completar la operación.') }

export function MotionWorkspacePanel({ folder, name, projects, projectFilter, projectPath, clientPath, projectPaths, refreshToken = 0 }: { folder: string; name: string; projects: string[]; projectFilter?: string; projectPath?: string; clientPath?: string; projectPaths?: Record<string, string>; refreshToken?: number }) {
  const [manual,setManual] = useState<Awaited<ReturnType<typeof window.konoApi.getStyleManual>> | null>(null)
  const [draft,setDraft] = useState('')
  const [manualOpen,setManualOpen] = useState(false)
  const [referenceScope,setReferenceScope] = useState<'project'|'client'|'motion'>(projectPath ? 'project' : 'motion')
  const [motions,setMotions] = useState<MotionRecord[]>([])
  const [selected,setSelected] = useState('')
  const [newName,setNewName] = useState('')
  const [busy,setBusy] = useState(false)
  const [versionNotes,setVersionNotes] = useState('')
  const [prompt,setPrompt] = useState('')
  const [preview,setPreview] = useState<Awaited<ReturnType<typeof window.konoApi.previewMotionVersion>> | null>(null)
  const [codexUrl,setCodexUrl] = useState('')
  const [reservedVersion,setReservedVersion] = useState('')
  const [showArchived,setShowArchived] = useState(false)
  const [onlyLinked, setOnlyLinked] = useState(Boolean(projectFilter))
  const displayed = motions.filter(m => (!m.archived || showArchived) && (!onlyLinked || m.projectLink === projectFilter))
  const [playing,setPlaying] = useState('')
  const [active,setActive] = useState<MotionRecord | null>(null)
  const load = async () => { const result = await window.konoApi.listMotions(folder); setMotions(result); return result }
  useEffect(() => { window.konoApi.getStyleManual(folder).then(m => { setManual(m); setDraft(m.content) }).catch(fail); load().catch(fail); window.konoApi.getClientProfile(folder).then(profile => setCodexUrl(profile.codexUrl || '')).catch(fail) }, [folder])
  useEffect(() => { setActive(motions.find(m => m.id === selected) || null); setPrompt(''); setPreview(null); setReservedVersion(''); setPlaying(''); setVersionNotes('') }, [selected])
  const reload = async () => { const list = await load(); setActive(list.find(m => m.id === selected) || null) }
  const run = async (fn: () => Promise<void>) => { setBusy(true); try { await fn() } catch(e) { fail(e) } finally { setBusy(false) } }
  const setSpec = <K extends keyof MotionSpec,>(key: K,value: MotionSpec[K]) => setActive(m => m && ({ ...m,spec:{ ...m.spec,[key]:value }}))
  const save = async () => { if (!active) return; await window.konoApi.updateMotion(folder,active.id,{ name:active.name, description:active.description, category:active.category,spec:active.spec,state:active.state,archived:active.archived,finalVersion:active.finalVersion,projectLink:active.projectLink }); await reload() }
  if (!manual) return <p className="text-sm text-soft">Cargando manual de estilo…</p>
  const scopedProject = projectPath || (active?.projectLink ? projectPaths?.[active.projectLink] : undefined)
  const scopedClient = clientPath || manual.root.replace(/[\\/]Motion Graphics$/i, '')
  const chosenScope = referenceScope === 'project' && !scopedProject ? 'motion' : referenceScope
  const referenceTarget = chosenScope === 'project' ? scopedProject! : chosenScope === 'client' ? scopedClient : manual.root
  return <div className="space-y-4">
    <section className="workspace-panel space-y-3 p-4">
      <div className="flex flex-wrap justify-between gap-2"><div><h2 className="font-display text-xl font-semibold flex items-center gap-2"><FileText className="h-5 w-5 text-primary"/> Estilo del cliente</h2><p className="text-xs text-soft" title={manual.manual}>Manual de estilo.md · {draft !== manual.content ? "Cambios sin guardar" : "Guardado"}</p></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="ghost" onClick={() => window.konoApi.openFile(manual.manual).catch(fail)}>Abrir archivo</Button><Button size="sm" variant="secondary" onClick={()=>setManualOpen(v=>!v)}>{manualOpen?"Ocultar":"Editar manual"}</Button><Button size="sm" disabled={busy || draft === manual.content} onClick={() => run(async () => { await window.konoApi.saveStyleManual(folder,draft); setManual({...manual,content:draft}); toast.success('Manual guardado.') })}>Guardar manual</Button></div></div>
      {manualOpen && <textarea className={field + ' font-mono'} aria-label="Manual de estilo" rows={12} value={draft} onChange={e => setDraft(e.target.value)}/>}
      <details className="rounded-xl border border-border p-3"><summary className="cursor-pointer text-sm font-medium">Carpetas y archivos</summary><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{([['Assets',manual.assets],['Referencias',manual.references],['Proyectos',manual.projects],['Exports',manual.exports]] as const).map(([label,dir]) => <Button key={label} className="min-h-12" variant="secondary" onClick={() => window.konoApi.openInExplorer(dir).catch(fail)}>{label}</Button>)}<Button size="sm" variant="secondary" disabled={busy} onClick={() => run(async () => { const count=await window.konoApi.attachMotionReferences(folder); if(count) toast.success(count+" archivos añadidos.") })}>Adjuntar guías y referencias</Button></div></details>
    </section>
    <section className="workspace-panel space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="font-display text-xl font-semibold">Referencias visuales</h2><p className="text-xs text-soft">Consulta las referencias sin salir de Motions.</p></div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Tipo de referencias">
          {scopedProject && <Button size="sm" variant={chosenScope==='project'?'default':'secondary'} aria-pressed={chosenScope==='project'} onClick={()=>setReferenceScope('project')}>Del vídeo</Button>}
          <Button size="sm" variant={chosenScope==='client'?'default':'secondary'} aria-pressed={chosenScope==='client'} onClick={()=>setReferenceScope('client')}>Del cliente</Button>
          <Button size="sm" variant={chosenScope==='motion'?'default':'secondary'} aria-pressed={chosenScope==='motion'} onClick={()=>setReferenceScope('motion')}>De motions</Button>
        </div>
      </div>
      <ReferencesGrid targetDir={referenceTarget} refreshToken={refreshToken} compact emptyMessage="No hay referencias en esta carpeta"/>
    </section>
    <section className="workspace-panel space-y-4 p-4">
      <div className="flex flex-wrap justify-between gap-2"><h2 className="font-display text-xl font-semibold">{projectFilter ? 'Motions del proyecto' : 'Motions del cliente'}</h2><Button size="sm" variant="secondary" disabled={busy} onClick={() => run(reload)}>Actualizar versiones</Button></div>
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); run(async () => { const m = await window.konoApi.createMotion(folder,newName,'','Otro',{ resolution:'1920x1080',fps:30,format:'MP4',alpha:false }); if (projectFilter) await window.konoApi.updateMotion(folder,m.id,{projectLink:projectFilter}); await load(); setSelected(m.id); setNewName(''); toast.success('Carpetas del motion creadas.') }) }}><Input aria-label="Nombre del motion nuevo" placeholder="Nombre del nuevo motion" value={newName} onChange={e => setNewName(e.target.value)} /><Button size="sm" disabled={busy || !newName.trim()} type="submit">Crear motion</Button></form>
      {projectFilter && <label className="flex gap-2 text-xs text-soft"><input type="checkbox" checked={!onlyLinked} onChange={e => setOnlyLinked(!e.target.checked)}/> Mostrar también motions de otros vídeos del cliente</label>}
      <label className="flex gap-2 text-xs text-soft"><input type="checkbox" checked={showArchived} onChange={e => setShowArchived(e.target.checked)}/> Mostrar archivados</label>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{displayed.map(m => <button key={m.id} type="button" aria-pressed={selected === m.id} className={'overflow-hidden rounded-xl border p-3 text-left '+(selected===m.id?'border-primary/60 bg-primary/10':'border-border bg-inset')} onClick={() => setSelected(m.id)}><div className="mb-2 aspect-video overflow-hidden rounded-lg bg-surface">{(m.versions.find(v => v.id === m.finalVersion)?.files[0] || [...m.versions].reverse().find(v => v.files.length)?.files[0]) ? <VideoThumbnail videoPath={m.versions.find(v => v.id === m.finalVersion)?.files[0] || [...m.versions].reverse().find(v => v.files.length)?.files[0] || null} alt={m.name}/> : <div className="grid h-full place-items-center text-primary"><Sparkles className="h-7 w-7"/></div>}</div><p className="truncate font-semibold text-sm">{m.name}</p><p className="text-xs text-soft">{m.state} · {m.versions.length} versiones{m.archived?' · Archivado':''}</p></button>)}</div>
      {!displayed.length && <p className="text-sm text-soft">{motions.length ? 'No hay motions que coincidan con este filtro.' : 'Crea el primer motion para generar su proyecto y sus versiones independientes.'}</p>}
      {active && displayed.some(m => m.id === active.id) && <div className="space-y-4 rounded-xl border border-border bg-inset p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-display text-xl font-semibold">Motion seleccionado · {active.name}</h3><span className="text-xs text-soft">{active.state}</span></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-soft">Nombre<Input value={active.name} onChange={e => setActive({...active,name:e.target.value})}/></label>
          <label className="space-y-1 text-xs text-soft">Categoría<Input value={active.category} onChange={e => setActive({...active,category:e.target.value})}/></label>
          <label className="space-y-1 text-xs text-soft">Estado<select className={field} value={active.state} onChange={e => setActive({...active,state:e.target.value as MotionRecord['state']})}>{['Pendiente','En producción','En revisión','Aprobado'].map(v => <option key={v}>{v}</option>)}</select></label>
          <label className="space-y-1 text-xs text-soft">Proyecto de vídeo<select className={field} value={active.projectLink} onChange={e => setActive({...active,projectLink:e.target.value})}><option value="">Sin vincular</option>{[...new Set([...projects,...(active.projectLink?[active.projectLink]:[])])].map(p => <option key={p} value={p}>{projectDisplayName(p,name)}</option>)}</select></label>
        </div>
        <label className="block space-y-1 text-xs text-soft">¿Qué quieres animar?<textarea className={field} rows={3} value={active.description} onChange={e => setActive({...active,description:e.target.value})}/></label>
        <details className="rounded-xl border border-border p-3"><summary className="cursor-pointer text-sm font-medium">Ajustes de exportación · {active.spec.resolution} · {active.spec.fps} FPS · {active.spec.format}</summary><div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs text-soft">Resolución<Input value={active.spec.resolution} onChange={e => setSpec('resolution',e.target.value)}/></label>
          <label className="space-y-1 text-xs text-soft">FPS<Input type="number" min={1} max={120} value={active.spec.fps} onChange={e => setSpec('fps',Number(e.target.value))}/></label>
          <label className="space-y-1 text-xs text-soft">Formato<select className={field} value={active.spec.format} onChange={e => { const format=e.target.value as MotionSpec['format']; setActive({...active,spec:{...active.spec,format,alpha:format==='MP4'?false:active.spec.alpha}}) }}>{['MP4','MOV','WebM'].map(f => <option key={f}>{f}</option>)}</select></label>
        </div>
        <label className="flex gap-2 text-xs"><input type="checkbox" disabled={active.spec.format==='MP4'} checked={active.spec.alpha} onChange={e => setSpec('alpha',e.target.checked)}/> Transparencia (comprobar compatibilidad con CapCut)</label></details>
        <div className="flex flex-wrap gap-2"><Button size="sm" disabled={busy} onClick={() => run(async () => { await save(); toast.success('Motion guardado.') })}>Guardar motion</Button><Button size="sm" variant="secondary" disabled={!active.projectPath} onClick={() => active.projectPath && window.konoApi.openInExplorer(active.projectPath).catch(fail)}>Abrir proyecto fuente</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => run(async () => { await window.konoApi.updateMotion(folder,active.id,{archived:!active.archived}); await reload() })}>{active.archived?'Restaurar':'Archivar'}</Button></div>
        {!active.archived && <section className="workspace-panel space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-display text-xl font-semibold">Preparar encargo para Codex</h3>{codexUrl && <Button size="sm" variant="secondary" onClick={() => window.konoApi.openExternalUrl(codexUrl).catch(fail)}>Abrir vínculo guardado</Button>}</div>
          <p className="text-xs text-soft">Revisa el encargo y reserva una versión cuando estés listo. Después puedes copiarlo y pegarlo en Codex; Workspace no envía mensajes por su cuenta.</p>
          {!codexUrl && <p className="text-xs text-soft">Puedes vincular tu chat o proyecto desde la ficha del cliente. Mientras tanto, abre la carpeta fuente y pega el encargo en Codex.</p>}
          <label className="block space-y-1 text-xs text-soft">Detalles opcionales: duración, fecha, referencias o cambios<textarea className={field} rows={2} value={versionNotes} onChange={e => { setVersionNotes(e.target.value); setPreview(null) }}/></label>
          <Button disabled={busy || !active.description.trim() || draft !== manual.content} onClick={() => run(async () => { await save(); setPreview(await window.konoApi.previewMotionVersion(folder,name,active.id,versionNotes)); setPrompt(''); setReservedVersion('') })}>Guardar y preparar vista previa</Button>{draft !== manual.content && <p className="text-xs text-status-warn">Guarda el manual de estilo antes de preparar el encargo.</p>}
          {preview && <div className="space-y-3 rounded-xl border border-border bg-inset p-3">
            <p className="text-sm font-semibold">Próxima versión: {preview.version} (aún no reservada)</p>
            <textarea className={field + ' font-mono'} aria-label="Vista previa del encargo" rows={9} readOnly value={preview.prompt}/>
            <div className="flex flex-wrap gap-2"><Button disabled={busy || draft !== manual.content} onClick={() => run(async () => { await save(); const result=await window.konoApi.reserveMotionVersion(folder,name,active.id,versionNotes,{version:preview.version,prompt:preview.prompt}); setPrompt(result.prompt); setReservedVersion(result.version); setPreview(null); await reload(); toast.success(result.version+' reservada; Encargo.md guardado.') })}>Confirmar y reservar {preview.version}</Button><Button size="sm" variant="ghost" onClick={() => setPreview(null)}>Cancelar</Button></div>
          </div>}
          {prompt && <div className="space-y-2 rounded-xl border border-border p-3"><p className="text-sm font-semibold">Encargo de {reservedVersion} guardado</p><textarea className={field + ' font-mono'} aria-label="Encargo guardado" rows={8} readOnly value={prompt}/><div className="flex flex-wrap gap-2"><Button onClick={() => window.konoApi.copyToClipboard(prompt).then(() => toast.success('Prompt copiado.')).catch(fail)}>Copiar prompt</Button>{active.projectPath && <Button variant="secondary" onClick={() => window.konoApi.openInExplorer(active.projectPath!).catch(fail)}><FolderOpen className="h-4 w-4"/> Abrir carpeta de trabajo</Button>}</div></div>}
        </section>}
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-display text-xl font-semibold">Versiones del motion</h3><span className="text-xs text-soft">{active.finalVersion ? "Definitiva: " + active.finalVersion : "Sin versión definitiva"}</span></div>
        <div className="grid gap-3 sm:grid-cols-2">
          {active.versions.map(v => <article key={v.id} className="space-y-2 border border-line/10 rounded-xl p-3"><div className="flex justify-between gap-2"><strong>{v.id} · {active.finalVersion===v.id ? 'Definitiva' : v.files.length ? 'Lista para revisar' : 'Sin render'}</strong><time className="text-xs text-soft">{new Date(v.createdAt).toLocaleDateString('es-ES')}</time></div><p className="text-xs text-soft">{v.notes || 'Sin notas'}</p>{v.files.length===0 && <p className="text-xs text-soft">Carpeta reservada, aún sin render.</p>}{v.files.map(file => <div key={file} className="space-y-1"><p className="text-xs text-soft">{file.split(/[\\/]/).pop()} · {v.media?.[file]?.durationSeconds !== undefined ? v.media[file].durationSeconds+" s · " : ""}{v.media?.[file]?.resolution || ""} {v.media?.[file]?.fps ? " · "+v.media[file].fps+" FPS" : ""}</p><div className="aspect-video overflow-hidden rounded-lg" style={{background:'repeating-conic-gradient(#414141 0% 25%, #222 0% 50%) 0 0 / 18px 18px'}}>{playing===file ? <video className="h-full w-full object-contain" src={mediaUrl(file)} controls autoPlay onError={() => toast.error('Formato no reproducible aquí. Usa Abrir render.')}/> : <button className="h-full w-full" aria-label="Previsualizar render" onClick={() => setPlaying(file)}><VideoThumbnail videoPath={file} alt="Render"/></button>}</div><div className="flex gap-1 flex-wrap"><Button size="sm" variant="secondary" onClick={() => window.konoApi.openFile(file).catch(fail)}>Abrir render</Button><Button size="sm" variant="ghost" onClick={() => window.konoApi.copyToClipboard(file).then(() => toast.success('Ruta copiada.')).catch(fail)}>Copiar ruta</Button></div></div>)}<div className="flex flex-wrap gap-1"><Button size="sm" variant="secondary" onClick={() => window.konoApi.openInExplorer(v.folder).catch(fail)}>Carpeta</Button>{v.hasPrompt && <Button size="sm" variant="ghost" onClick={() => run(async () => { const saved=await window.konoApi.readMotionVersionPrompt(folder,active.id,v.id); setPrompt(saved); setReservedVersion(v.id); setPreview(null); await window.konoApi.copyToClipboard(saved); toast.success("Encargo copiado sin crear una versión nueva.") })}>Recuperar encargo</Button>}<Button size="sm" disabled={busy || !v.files.length || v.id===active.finalVersion} onClick={() => run(async () => { await window.konoApi.updateMotion(folder,active.id,{finalVersion:v.id}); await reload() })}>Elegir definitiva</Button></div></article>)}
        </div>
      </div>}
    </section>
  </div>
}
