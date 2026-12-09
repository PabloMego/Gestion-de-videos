import { useEffect, useState } from 'react'
import { ArrowUpRight, Link2, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import type { ClientLinks } from '../../electron/types'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { clientPlatforms, ClientSocialFields } from '@/components/ClientSocialFields'

export function ClientChannels({ folderName }: { folderName: string }) {
  const [links, setLinks] = useState<ClientLinks | null>(null)
  const [draft, setDraft] = useState<ClientLinks | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    window.konoApi.getClientLinks(folderName).then((saved) => {
      if (active) setLinks(saved)
    }).catch(() => {
      if (active) toast.error('No se pudieron cargar los canales del cliente.')
    })
    return () => { active = false }
  }, [folderName])

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!draft || saving) return
    setSaving(true)
    setError('')
    try {
      setLinks(await window.konoApi.saveClientLinks(folderName, draft))
      setDraft(null)
      toast.success('Canales guardados.')
    } catch (problem) {
      setError(problem instanceof Error
        ? problem.message.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '')
        : 'No se pudieron guardar los canales.')
    } finally {
      setSaving(false)
    }
  }

  if (!links) return null

  const edit = () => {
    setDraft(links)
    setError('')
  }

  return (
    <section className="space-y-3 rounded-xl border border-white/[0.08] bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Link2 className="h-4 w-4 text-blue-300" />
          Canales del cliente
        </h2>
        <Button size="sm" variant="ghost" onClick={edit}>
          <Pencil className="h-3.5 w-3.5" />
          Editar enlaces
        </Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {clientPlatforms.map(({ key, label, icon: Icon, color }) => {
          const url = links[key]
          return (
            <button
              key={key}
              type="button"
              onClick={() => url ? window.konoApi.openExternalUrl(url).catch(() => toast.error(`No se pudo abrir ${label}.`)) : edit()}
              className="flex min-w-0 items-center gap-3 rounded-lg border border-white/[0.06] bg-[#101115] p-2.5 text-left transition hover:border-white/15 hover:bg-[#191B22] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${color}`}>
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-foreground">{label}</span>
                <span className="block truncate text-xs text-soft">
                  {url ? url.replace(/^https:\/\/(www\.)?/, '') : 'Añadir canal'}
                </span>
              </span>
              {url && <ArrowUpRight className="h-4 w-4 shrink-0 text-soft" />}
            </button>
          )
        })}
      </div>
      <Dialog open={draft !== null} onOpenChange={(open) => { if (!open && !saving) setDraft(null) }}>
        <DialogContent>
          <form onSubmit={save} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Canales del cliente</DialogTitle>
              <DialogDescription>Añade perfiles y elige cuál se usará para la foto del cliente.</DialogDescription>
            </DialogHeader>
            {draft && <ClientSocialFields links={draft} onChange={setDraft} disabled={saving} />}
            {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
            <DialogFooter>
              <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar enlaces'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  )
}
