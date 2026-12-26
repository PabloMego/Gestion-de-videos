import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { VideoThumbnail } from '@/components/VideoThumbnail'
import { formatDuration, mediaUrl } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import type { ClientProfile, ProductionDetails, ProjectStatus, VideoFileInfo } from '../../electron/types'

const field = 'block w-full rounded-lg border border-input bg-inset px-3 py-2 text-sm text-foreground'
function error(e: unknown) { toast.error(e instanceof Error ? e.message : 'No se pudo completar la operación.') }

export function ClientProfilePanel({ folder, onChanged }: { folder: string; onChanged: () => void }) {
  const [data, setData] = useState<ClientProfile | null>(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  useEffect(() => { window.konoApi.getClientProfile(folder).then(setData).catch(error) }, [folder])
  if (!data) return null
  const fields: [keyof ClientProfile, string][] = [['email','Email'],['whatsapp','WhatsApp'],['x','X / Twitter'],['kick','Kick'],['facebook','Facebook'],['discord','Discord']]
  const set = (key: keyof ClientProfile, value: string) => setData(d => d && ({ ...d, [key]: value }))
  async function avatar(remove: boolean) {
    setBusy(true)
    try {
      const updated = await window.konoApi.setClientProfileAvatar(folder, remove)
      if (updated) { set('avatarFile', updated.avatarFile); onChanged(); toast.success('Foto actualizada.') }
    } catch (e) { error(e) } finally { setBusy(false) }
  }
  return <section className="workspace-panel space-y-4 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold">Contacto y preferencias</h2><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" aria-expanded={editing} onClick={() => { if (!editing) setEditing(true); else window.konoApi.getClientProfile(folder).then(saved => { setData(saved); setEditing(false) }).catch(error) }}>{editing ? "Cancelar" : "Editar ficha"}</Button><Button size="sm" variant="secondary" disabled={busy} onClick={() => avatar(false)}>Elegir foto local</Button>{data.avatarFile && <Button size="sm" variant="ghost" disabled={busy} onClick={() => avatar(true)}>Volver a foto automática</Button>}</div></div>
    {!editing && <dl className="grid gap-3 sm:grid-cols-2">{fields.filter(([key]) => data[key]?.trim()).map(([key,label]) => <div key={key} className="rounded-lg bg-inset p-3"><dt className="text-xs text-soft">{label}</dt><dd className="mt-1 break-all text-sm font-medium">{data[key] || "Sin indicar"}{data[key].startsWith("https://") && <Button size="sm" variant="ghost" onClick={() => window.konoApi.openExternalUrl(data[key]).catch(error)}>Abrir</Button>}</dd></div>)}{([["paymentTerms","Condiciones de pago"],["preferences","Preferencias de edición"],["customLinks","Enlaces personalizados"]] as const).filter(([key]) => data[key]?.trim()).map(([key,label]) => <div key={key} className="sm:col-span-2"><dt className="text-xs text-soft">{label}</dt><dd className="whitespace-pre-wrap break-words text-sm">{data[key] || "Sin indicar"}</dd></div>)}{![...fields.map(([key]) => key), 'paymentTerms','preferences','customLinks'].some(key => data[key as keyof ClientProfile]?.trim()) && <p className="text-xs text-soft sm:col-span-2">Todavía no hay datos de contacto o preferencias. Usa Editar ficha para añadirlos.</p>}</dl>}
    {!editing && <div className="rounded-xl border border-border bg-inset p-3 space-y-2"><h3 className="text-sm font-semibold">Codex</h3><p className="text-xs text-soft">{data.codexUrl ? 'Vínculo de trabajo guardado para este cliente.' : 'Añade el vínculo de tu chat o proyecto de Codex al editar la ficha.'}</p>{data.codexUrl && <Button size="sm" variant="secondary" onClick={() => window.konoApi.openExternalUrl(data.codexUrl).catch(error)}>Abrir vínculo de Codex</Button>}</div>}
    <div className={editing ? "space-y-4" : "hidden"}><div className="grid gap-3 sm:grid-cols-2">{fields.map(([key,label]) => <label key={key} className="space-y-1 text-xs text-soft">{label}<div className="flex gap-1"><Input value={data[key]} onChange={e => set(key,e.target.value)} placeholder={['x','kick','facebook','discord'].includes(key) ? 'https://…' : undefined}/>{['x','kick','facebook','discord'].includes(key) && data[key].startsWith('https://') && <Button size="sm" variant="secondary" onClick={() => window.konoApi.openExternalUrl(data[key]).catch(error)}>Abrir</Button>}</div></label>)}</div>
    {([['paymentTerms','Condiciones de pago'],['preferences','Preferencias de edición'],['customLinks','Enlaces personalizados (uno por línea, HTTPS)']] as const).map(([key,label]) => <label className="block space-y-1 text-xs text-soft" key={key}>{label}<textarea className={field} rows={3} value={data[key]} onChange={e => set(key,e.target.value)}/></label>)}
    <label className="block space-y-1 text-xs text-soft">Vínculo al chat o proyecto de Codex (opcional)<Input value={data.codexUrl || ''} onChange={e => set('codexUrl', e.target.value)} placeholder="https://chatgpt.com/…"/></label>
    <p className="text-xs text-soft">Workspace abre el enlace que guardes; no envía mensajes automáticamente a Codex.</p>
    <Button disabled={busy} size="sm" onClick={async () => { setBusy(true); try { setData(await window.konoApi.saveClientProfile(folder,data)); setEditing(false); toast.success('Ficha guardada.') } catch(e) { error(e) } finally { setBusy(false) } }}>Guardar ficha</Button></div>
  </section>
}

export function ProductionPanel({ folder, project, status, onArchive, section = 'produccion' }: { folder: string; project: string; status: ProjectStatus; onArchive: () => void; section?: 'produccion' | 'materiales' | 'entrega' }) {
  const [data,setData] = useState<ProductionDetails | null>(null)
  const [sources,setSources] = useState<VideoFileInfo[] | null>(null)
  const [source,setSource] = useState<VideoFileInfo | null>(null)
  const [previewError, setPreviewError] = useState(false)
  const [busy,setBusy] = useState(false)
  useEffect(() => { window.konoApi.getProduction(folder,project,status).then(setData).catch(error) }, [folder,project,status])
  if (!data) return null
  const set = <K extends keyof ProductionDetails,>(key: K,value: ProductionDetails[K]) => setData(d => d && ({ ...d,[key]:value }))
  return <section id="video-produccion" className="workspace-panel scroll-mt-14 space-y-4 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-xl font-semibold">{section === "produccion" ? "Producción" : section === "materiales" ? "Material bruto" : "Entrega y cobro"}</h2>{section === "produccion" && <Button variant="outline" size="sm" onClick={onArchive}>Archivar proyecto</Button>}</div>
    <div className={section === "produccion" ? "grid gap-3 sm:grid-cols-2" : "hidden"}>
      <label className="space-y-1 text-xs text-soft">Producción<select className={field} value={data.production} onChange={e => set('production', e.target.value as ProductionDetails['production'])}>{['Esperando material','Pendiente','En edición','En revisión','Entregado','Archivado'].map(s => <option key={s}>{s}</option>)}</select></label>
      <label className="space-y-1 text-xs text-soft">Fecha de entrega<Input type="date" value={data.dueDate} onChange={e => set('dueDate',e.target.value)}/></label>
    </div>
    <div className={section === "produccion" ? "rounded-xl border border-border bg-inset p-3 space-y-2" : "hidden"}><h3 className="text-sm font-semibold">CapCut</h3><p className="text-xs text-soft break-all">{data.capcutFolder || 'No hay carpeta vinculada.'}</p><div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" onClick={async () => { try { const folder = await window.konoApi.chooseCapcutFolder(); if (folder) set('capcutFolder',folder) } catch(e) { error(e) } }}>Vincular carpeta</Button>{data.capcutFolder && <><Button size="sm" variant="secondary" onClick={() => window.konoApi.openInExplorer(data.capcutFolder).catch(error)}>Abrir carpeta de CapCut</Button><Button size="sm" variant="ghost" onClick={() => set('capcutFolder','')}>Desvincular</Button></>}</div></div>
    <div className={section === "materiales" ? "space-y-2 rounded-xl border border-border bg-inset p-3" : "hidden"}><div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Brutos</h3><Button size="sm" variant="secondary" onClick={() => window.konoApi.listSourceVideos(folder,project).then(setSources).catch(error)}>{sources?'Actualizar':'Buscar brutos'}</Button></div>{sources?.length===0 && <p className="text-xs text-soft">No hay vídeos en las carpetas de material del proyecto.</p>}{sources && <div className="grid gap-2 sm:grid-cols-3">{sources.map(v => <button key={v.filePath} type="button" className="text-left space-y-1" onClick={() => { setSource(v); setPreviewError(false) }}><div className="aspect-video overflow-hidden rounded-lg"><VideoThumbnail videoPath={v.filePath} alt={v.fileName}/></div><p className="truncate text-xs">{v.fileName}</p><p className="text-xs text-soft">{formatDuration(v.durationSeconds)} {v.resolution} {v.fps? v.fps+' FPS':''}</p></button>)}</div>}{source && section === "materiales" && <div className="space-y-2">{!previewError ? <video key={source.filePath} src={mediaUrl(source.filePath)} className="max-h-80 w-full" controls onError={() => setPreviewError(true)} /> : <p role="status" className="rounded-lg border border-border p-3 text-xs text-soft">No se ha podido reproducir aquí. El archivo sigue disponible: ábrelo en tu reproductor de Windows.</p>}<Button size="sm" variant="secondary" onClick={() => window.konoApi.openFile(source.filePath).catch(error)}>Abrir en reproductor externo</Button></div>}</div>
    <div className={section === "produccion" ? "space-y-3" : "hidden"}>{([['briefing','Briefing'],['notes','Notas de producción'],['timestamps','Momentos relevantes (timestamp y nota)']] as const).map(([key,label]) => <label className="block space-y-1 text-xs text-soft" key={key}>{label}<textarea className={field} rows={3} value={data[key]} onChange={e => set(key,e.target.value)}/></label>)}
    <Button size="sm" variant="secondary" disabled={!data.timestamps} onClick={() => window.konoApi.copyToClipboard(data.timestamps).then(() => toast.success('Tiempos copiados.')).catch(error)}>Copiar timestamps</Button></div>
    <div className={section === "entrega" ? "space-y-3" : "hidden"}>
      <label className="space-y-1 text-xs text-soft">Estado de pago<select className={field} value={data.payment} onChange={e => set('payment', e.target.value as ProductionDetails['payment'])}>{['Gratuito','Pendiente','Parcial','Pagado'].map(s => <option key={s}>{s}</option>)}</select></label>
      {data.payment !== 'Gratuito' && <Button size="sm" variant="secondary" onClick={() => set('payment','Gratuito')}>Marcar como prueba gratuita</Button>}
      <p className="text-xs text-soft">Los proyectos gratuitos no se incluyen en cobros pendientes. Guarda los cambios para actualizar el inicio.</p>
    <label className="block space-y-1 text-xs text-soft">Enlace de entrega<Input value={data.deliveryUrl} onChange={e => set('deliveryUrl',e.target.value)} placeholder="https://…"/></label>
    <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={data.packIncluded} onChange={e => set('packIncluded',e.target.checked)}/> Pertenece al pack actual</label>
    <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={data.approved} onChange={e => set('approved',e.target.checked)}/> Aprobado por el cliente</label></div>
    <Button size="sm" disabled={busy} onClick={async () => { setBusy(true); try { setData(await window.konoApi.saveProduction(folder,project,data)); toast.success('Producción guardada.') } catch(e) { error(e) } finally { setBusy(false) } }}>Guardar cambios</Button>
  </section>
}
