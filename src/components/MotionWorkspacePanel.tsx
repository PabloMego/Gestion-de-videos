import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { VideoThumbnail } from '@/components/VideoThumbnail'
import { mediaUrl } from '@/lib/utils'
import type { MotionRecord, MotionSpec } from '../../electron/types'

const field = 'w-full rounded-lg border border-input bg-inset px-3 py-2 text-sm text-foreground'
function fail(e: unknown) { toast.error(e instanceof Error ? e.message : 'No se pudo completar la operación.') }

export function MotionWorkspacePanel({ folder, name, projects, projectFilter }: { folder: string; name: string; projects: string[]; projectFilter?: string }) {
  const [manual,setManual] = useState<Awaited<ReturnType<typeof window.konoApi.getStyleManual>> | null>(null)
  const [draft,setDraft] = useState('')
  const [manualOpen,setManualOpen] = useState(false)
  const [motions,setMotions] = useState<MotionRecord[]>([])
  const [selected,setSelected] = useState('')
  const [newName,setNewName] = useState('')
  const [busy,setBusy] = useState(false)
  const [versionNotes,setVersionNotes] = useState('')
  const [prompt,setPrompt] = useState('')
  const [showArchived,setShowArchived] = useState(false)
  const [onlyLinked, setOnlyLinked] = useState(Boolean(projectFilter))
  const displayed = motions.filter(m => (!m.archived || showArchived) && (!onlyLinked || m.projectLink === projectFilter))
  const [playing,setPlaying] = useState('')
  const [active,setActive] = useState<MotionRecord | null>(null)
  const load = async () => { const result = await window.konoApi.listMotions(folder); setMotions(result); return result }
  useEffect(() => { window.konoApi.getStyleManual(folder).then(m => { setManual(m); setDraft(m.content) }).catch(fail); load().catch(fail) }, [folder])
  useEffect(() => { setActive(motions.find(m => m.id === selected) || null); setPrompt(''); setPlaying(''); setVersionNotes('') }, [selected])
  const reload = async () => { const list = await load(); setActive(list.find(m => m.id === selected) || null) }
  const run = async (fn: () => Promise<void>) => { setBusy(true); try { await fn() } catch(e) { fail(e) } finally { setBusy(false) } }
  const setSpec = <K extends keyof MotionSpec,>(key: K,value: MotionSpec[K]) => setActive(m => m && ({ ...m,spec:{ ...m.spec,[key]:value }}))
  const save = async () => { if (!active) return; await window.konoApi.updateMotion(folder,active.id,{ name:active.name, description:active.description, category:active.category,spec:active.spec,state:active.state,archived:active.archived,finalVersion:active.finalVersion,projectLink:active.projectLink }); await reload() }
  if (!manual) return <p className="text-sm text-soft">Cargando manual de estilo…</p>
  return <div className="space-y-4">
    <section className="workspace-panel space-y-3 p-4">
      <div className="flex flex-wrap justify-between gap-2"><div><h2 className="text-sm font-semibold">Manual de estilo</h2><p className="text-xs text-soft" title={manual.manual}>Manual de estilo.md</p></div><div className="flex gap-2"><Button size="sm" variant="secondary" onClick={()=>setManualOpen(v=>!v)}>{manualOpen?"Ocultar":"Editar manual"}</Button><Button size="sm" disabled={busy || draft === manual.content} onClick={() => run(async () => { await window.konoApi.saveStyleManual(folder,draft); setManual({...manual,content:draft}); toast.success('Manual guardado.') })}>Guardar manual</Button></div></div>
      {manualOpen && <textarea className={field + ' font-mono'} aria-label="Manual de estilo" rows={12} value={draft} onChange={e => setDraft(e.target.value)}/>}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{([['Assets',manual.assets],['Referencias',manual.references],['Proyectos',manual.projects],['Exports',manual.exports]] as const).map(([label,dir]) => <Button key={label} className="min-h-12" variant="secondary" onClick={() => window.konoApi.openInExplorer(dir).catch(fail)}>{label}</Button>)}<Button size="sm" variant="secondary" disabled={busy} onClick={() => run(async () => { const count=await window.konoApi.attachMotionReferences(folder); if(count) toast.success(count+" archivos añadidos.") })}>Adjuntar guías y referencias</Button></div>
    </section>
    <section className="workspace-panel space-y-4 p-4">
      <div className="flex flex-wrap justify-between gap-2"><h2 className="font-display text-xl font-semibold">{projectFilter ? 'Motions del proyecto' : 'Motions del cliente'}</h2><Button size="sm" variant="secondary" disabled={busy} onClick={() => run(reload)}>Actualizar versiones</Button></div>
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); run(async () => { const m = await window.konoApi.createMotion(folder,newName,'','Otro',{ resolution:'1920x1080',fps:30,format:'MP4',alpha:false }); if (projectFilter) await window.konoApi.updateMotion(folder,m.id,{projectLink:projectFilter}); await load(); setSelected(m.id); setNewName(''); toast.success('Carpetas del motion creadas.') }) }}><Input aria-label="Nombre del motion nuevo" placeholder="Nombre del nuevo motion" value={newName} onChange={e => setNewName(e.target.value)} /><Button size="sm" disabled={busy || !newName.trim()} type="submit">Crear motion</Button></form>
      {projectFilter && <label className="flex gap-2 text-xs text-soft"><input type="checkbox" checked={!onlyLinked} onChange={e => setOnlyLinked(!e.target.checked)}/> Mostrar también motions de otros vídeos del cliente</label>}
      <label className="flex gap-2 text-xs text-soft"><input type="checkbox" checked={showArchived} onChange={e => setShowArchived(e.target.checked)}/> Mostrar archivados</label>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{displayed.map(m => <button key={m.id} type="button" className={'rounded-xl border p-3 text-left '+(selected===m.id?'border-primary/60 bg-primary/10':'border-line/10 bg-inset')} onClick={() => setSelected(m.id)}><p className="truncate font-semibold text-sm">{m.name}</p><p className="text-xs text-soft">{m.state} · {m.versions.length} versiones{m.archived?' · Archivado':''}</p></button>)}</div>
      {!displayed.length && <p className="text-sm text-soft">{motions.length ? 'No hay motions que coincidan con este filtro.' : 'Crea el primer motion para generar su proyecto y sus versiones independientes.'}</p>}
      {active && displayed.some(m => m.id === active.id) && <div className="space-y-4 rounded-xl border border-line/10 bg-inset p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-soft">Nombre<Input value={active.name} onChange={e => setActive({...active,name:e.target.value})}/></label>
          <label className="space-y-1 text-xs text-soft">Categoría<Input value={active.category} onChange={e => setActive({...active,category:e.target.value})}/></label>
          <label className="space-y-1 text-xs text-soft">Estado<select className={field} value={active.state} onChange={e => setActive({...active,state:e.target.value as MotionRecord['state']})}>{['Pendiente','En producción','En revisión','Aprobado'].map(v => <option key={v}>{v}</option>)}</select></label>
          <label className="space-y-1 text-xs text-soft">Proyecto de vídeo<select className={field} value={active.projectLink} onChange={e => setActive({...active,projectLink:e.target.value})}><option value="">Sin vincular</option>{[...new Set([...projects,...(active.projectLink?[active.projectLink]:[])])].map(p => <option key={p}>{p}</option>)}</select></label>
        </div>
        <label className="block space-y-1 text-xs text-soft">Descripción de la animación<textarea className={field} rows={3} value={active.description} onChange={e => setActive({...active,description:e.target.value})}/></label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs text-soft">Resolución<Input value={active.spec.resolution} onChange={e => setSpec('resolution',e.target.value)}/></label>
          <label className="space-y-1 text-xs text-soft">FPS<Input type="number" min={1} max={120} value={active.spec.fps} onChange={e => setSpec('fps',Number(e.target.value))}/></label>
          <label className="space-y-1 text-xs text-soft">Formato<select className={field} value={active.spec.format} onChange={e => { const format=e.target.value as MotionSpec['format']; setActive({...active,spec:{...active.spec,format,alpha:format==='MP4'?false:active.spec.alpha}}) }}>{['MP4','MOV','WebM'].map(f => <option key={f}>{f}</option>)}</select></label>
        </div>
        <label className="flex gap-2 text-xs"><input type="checkbox" disabled={active.spec.format==='MP4'} checked={active.spec.alpha} onChange={e => setSpec('alpha',e.target.checked)}/> Transparencia (comprobar compatibilidad con CapCut)</label>
        <div className="flex flex-wrap gap-2"><Button size="sm" disabled={busy} onClick={() => run(async () => { await save(); toast.success('Motion guardado.') })}>Guardar motion</Button><Button size="sm" variant="secondary" disabled={!active.projectPath} onClick={() => active.projectPath && window.konoApi.openInExplorer(active.projectPath).catch(fail)}>Abrir proyecto fuente</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => run(async () => { await window.konoApi.updateMotion(folder,active.id,{archived:!active.archived}); await reload() })}>{active.archived?'Restaurar':'Archivar'}</Button></div>
        {!active.archived && <div className="space-y-2 border-t border-line/10 pt-3"><label className="block space-y-1 text-xs text-soft">Notas de la próxima versión<textarea className={field} rows={2} value={versionNotes} onChange={e => setVersionNotes(e.target.value)}/></label><Button disabled={busy || !active.description.trim()} onClick={() => run(async () => { await save(); const result=await window.konoApi.reserveMotionVersion(folder,name,active.id,versionNotes); setPrompt(result.prompt); await reload(); await window.konoApi.copyToClipboard(result.prompt); toast.success(result.version+' reservada; prompt copiado.') })}>Preparar prompt para Codex</Button>{prompt && <><textarea className={field + ' font-mono'} rows={8} readOnly value={prompt}/><Button size="sm" variant="secondary" onClick={() => window.konoApi.copyToClipboard(prompt).then(() => toast.success('Prompt copiado.')).catch(fail)}>Copiar otra vez</Button></>}</div>}
        <h3 className="font-semibold text-sm">Versiones exportadas</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {active.versions.map(v => <article key={v.id} className="space-y-2 border border-line/10 rounded-xl p-3"><div className="flex justify-between gap-2"><strong>{v.id}{active.finalVersion===v.id?' · Definitiva':''}</strong><time className="text-xs text-soft">{new Date(v.createdAt).toLocaleDateString('es-ES')}</time></div><p className="text-xs text-soft">{v.notes || 'Sin notas'}</p>{v.files.length===0 && <p className="text-xs text-soft">Carpeta reservada, aún sin render.</p>}{v.files.map(file => <div key={file} className="space-y-1"><p className="text-xs text-soft">{file.split(/[\\/]/).pop()} · {v.media?.[file]?.durationSeconds !== undefined ? v.media[file].durationSeconds+" s · " : ""}{v.media?.[file]?.resolution || ""} {v.media?.[file]?.fps ? " · "+v.media[file].fps+" FPS" : ""}</p><div className="aspect-video overflow-hidden rounded-lg" style={{background:'repeating-conic-gradient(#414141 0% 25%, #222 0% 50%) 0 0 / 18px 18px'}}>{playing===file ? <video className="h-full w-full object-contain" src={mediaUrl(file)} controls autoPlay onError={() => toast.error('Formato no reproducible aquí. Usa Abrir render.')}/> : <button className="h-full w-full" aria-label="Previsualizar render" onClick={() => setPlaying(file)}><VideoThumbnail videoPath={file} alt="Render"/></button>}</div><div className="flex gap-1 flex-wrap"><Button size="sm" variant="secondary" onClick={() => window.konoApi.openFile(file).catch(fail)}>Abrir render</Button><Button size="sm" variant="ghost" onClick={() => window.konoApi.copyToClipboard(file).then(() => toast.success('Ruta copiada.')).catch(fail)}>Copiar ruta</Button></div></div>)}<div className="flex flex-wrap gap-1"><Button size="sm" variant="secondary" onClick={() => window.konoApi.openInExplorer(v.folder).catch(fail)}>Carpeta</Button><Button size="sm" disabled={busy || !v.files.length || v.id===active.finalVersion} onClick={() => run(async () => { await window.konoApi.updateMotion(folder,active.id,{finalVersion:v.id}); await reload() })}>Elegir definitiva</Button></div></article>)}
        </div>
      </div>}
    </section>
  </div>
}
