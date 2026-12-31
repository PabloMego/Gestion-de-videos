import { CheckCircle2, ClipboardCopy, ExternalLink, LockKeyhole, Star } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { openReviewPortal } from '@/lib/reviewPortal'

interface ReviewManagementPanelProps {
  clientName?: string
  projectTitle?: string
}

export function ReviewManagementPanel({ clientName, projectTitle }: ReviewManagementPanelProps) {
  const reference = clientName || projectTitle
  const openManager = () => openReviewPortal(window.konoApi.openExternalUrl)
    .catch(() => toast.error('No se pudo abrir el gestor de valoraciones.'))

  return (
    <section aria-label="Valoraciones de clientes" className="workspace-panel overflow-hidden">
      <div className="flex flex-col gap-5 rounded-t-xl bg-gradient-to-br from-brand-lilac/35 via-surface to-brand-blue/20 px-5 py-5 sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:py-6">
        <div className="flex min-w-0 items-start gap-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#F4E1A6] text-[#333C79]">
            <Star className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-soft">Kono Studio · Valoraciones</p>
            <h2 className="font-display text-xl font-semibold text-foreground sm:text-2xl">
              {clientName ? 'Opiniones de este cliente' : 'Opiniones de tus clientes'}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-soft">
              Los clientes pueden dejar una valoración al aprobar su vídeo.
              Consulta las opiniones recibidas y decide cuáles mostrar en la web.
            </p>
          </div>
        </div>
        <Button size="default" className="w-full shrink-0 sm:w-auto" onClick={openManager}>
          Abrir gestor de valoraciones <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
      <div className="space-y-4 p-5 sm:p-6">
        {reference && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-inset p-4">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-soft">Busca en el gestor por cliente o vídeo</p>
              {clientName && <p className="mt-1 break-words text-sm font-semibold text-foreground">{clientName}</p>}
              {projectTitle && <p className="mt-1 break-words text-xs text-soft">{projectTitle}</p>}
            </div>
            <Button size="sm" variant="secondary" onClick={() => window.konoApi.copyToClipboard(reference)
              .then(() => toast.success('Referencia copiada.'))
              .catch(() => toast.error('No se pudo copiar.'))}>
              <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
              Copiar {clientName ? 'cliente' : 'vídeo'}
            </Button>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex min-w-0 items-start gap-3 rounded-xl border border-border p-3.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-status-success" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-foreground">Opiniones originales</p>
              <p className="mt-1 text-xs leading-relaxed text-soft">Estrellas, comentario, fecha y estado de publicación. Las opiniones sin permiso no pueden publicarse.</p>
            </div>
          </div>
          <div className="flex min-w-0 items-start gap-3 rounded-xl border border-border p-3.5">
            <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-foreground">Acceso de administración</p>
              <p className="mt-1 text-xs leading-relaxed text-soft">Se abre tu navegador. Usa tu sesión de Kono Studio para ver las valoraciones reales, incluso si aún no has recibido ninguna.</p>
            </div>
          </div>
        </div>
        <p className="text-xs text-soft">Los estados se consultan en el gestor web; Workspace no almacena una copia de valoraciones ni contraseñas.</p>
      </div>
    </section>
  )
}
