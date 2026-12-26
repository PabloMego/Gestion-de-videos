import { useState } from 'react'
import { Film, Layers, UserPlus } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ClientSocialFields, emptyClientLinks } from '@/components/ClientSocialFields'
import type { ClientSetup } from '../../../electron/types'

interface CreateClientDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreate: (name: string, setup: ClientSetup) => Promise<void>
}

export function CreateClientDialog({ open, onOpenChange, onCreate }: CreateClientDialogProps) {
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [links, setLinks] = useState(emptyClientLinks)
  const [orderType, setOrderType] = useState<ClientSetup['order']['type']>('none')
  const [title, setTitle] = useState('')
  const [total, setTotal] = useState('4')
  const [paid, setPaid] = useState(false)
  const [error, setError] = useState('')

  const changeOpen = (next: boolean) => {
    if (loading) return
    if (!next) setError('')
    onOpenChange(next)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = name.trim()
    if (!clean || loading) return
    setLoading(true)
    setError('')
    const order: ClientSetup['order'] = orderType === 'pack'
      ? { type: 'pack', total: Number(total), paid }
      : orderType === 'single' ? { type: 'single', title, paid } : { type: 'none' }
    try {
      await onCreate(clean, { links, order })
      setName('')
      setLinks(emptyClientLinks)
      setOrderType('none')
      setTitle('')
      setTotal('4')
      setPaid(false)
      onOpenChange(false)
    } catch (problem) {
      setError(problem instanceof Error
        ? problem.message.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '')
        : 'No se pudo crear el cliente.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <form onSubmit={handleSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-status-info" />
              Nuevo cliente
            </DialogTitle>
            <DialogDescription>
              Añade los canales y el primer encargo ahora o completa la ficha más adelante.
            </DialogDescription>
          </DialogHeader>

          <label className="block space-y-1.5 text-xs font-medium">
            Nombre del cliente
            <Input required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          </label>

          <ClientSocialFields links={links} onChange={setLinks} disabled={loading} />

          <fieldset className="grid grid-cols-3 gap-2">
            <legend className="mb-2 text-sm font-semibold">Primer encargo</legend>
            {([
              ['none', 'Más tarde', null],
              ['single', 'Vídeo suelto', Film],
              ['pack', 'Pack de vídeos', Layers],
            ] as const).map(([value, label, Icon]) => (
              <label key={value} className="cursor-pointer">
                <input
                  type="radio"
                  name="client-order"
                  className="peer sr-only"
                  checked={orderType === value}
                  onChange={() => setOrderType(value)}
                />
                <span className="flex min-h-12 items-center justify-center gap-1.5 rounded-lg border border-line/10 bg-inset p-2 text-center text-xs text-soft peer-checked:border-blue-400/60 peer-checked:bg-blue-500/15 peer-checked:text-status-info peer-focus-visible:ring-2 peer-focus-visible:ring-blue-400">
                  {Icon && <Icon className="hidden h-3.5 w-3.5 shrink-0 sm:block" />}
                  {label}
                </span>
              </label>
            ))}
          </fieldset>

          {orderType !== 'none' && (
            <div className="space-y-3 rounded-xl border border-line/[0.08] bg-inset p-3">
              {orderType === 'pack' ? (
                <label className="block space-y-1.5 text-xs font-medium">
                  Vídeos incluidos
                  <Input type="number" min={2} max={100} step={1} required value={total} onChange={(e) => setTotal(e.target.value)} />
                </label>
              ) : (
                <label className="block space-y-1.5 text-xs font-medium">
                  Título del vídeo
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Primer vídeo" />
                </label>
              )}
              <label className="block space-y-1.5 text-xs font-medium">
                Estado del pago
                <select
                  className="block h-9 w-full rounded-md border border-line/10 bg-surface px-3 text-sm text-foreground"
                  value={paid ? 'paid' : 'unpaid'}
                  onChange={(e) => setPaid(e.target.value === 'paid')}
                >
                  <option value="unpaid">Sin pagar</option>
                  <option value="paid">Pagado</option>
                </select>
              </label>
            </div>
          )}

          {error && <p role="alert" className="text-xs text-status-danger">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={loading}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!name.trim() || loading}>
              {loading ? 'Creando...' : 'Crear cliente'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
