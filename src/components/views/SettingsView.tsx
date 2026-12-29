import { useCallback, useEffect, useState } from 'react'
import { Database, FolderOpen, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatBytes } from '@/lib/utils'
import type { AppSettings } from '@/types/workspace'

interface SettingsViewProps {
  onRootChanged: () => void
}

export function SettingsView({ onRootChanged }: SettingsViewProps) {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [cacheStats, setCacheStats] = useState<{ count: number; sizeBytes: number }>({
    count: 0,
    sizeBytes: 0,
  })

  const loadAll = useCallback(async () => {
    const [s, c] = await Promise.all([
      window.konoApi.getSettings(),
      window.konoApi.getThumbCacheStats(),
    ])
    setSettings(s)
    setCacheStats(c)
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const handleSelectRoot = async () => {
    const chosen = await window.konoApi.selectClientsRootFolder()
    if (chosen) {
      toast.success('Carpeta raíz de clientes actualizada.')
      await loadAll()
      onRootChanged()
    }
  }

  const handleClearCache = async () => {
    await window.konoApi.clearThumbCache()
    const stats = await window.konoApi.getThumbCacheStats()
    setCacheStats(stats)
    toast.success('Caché de miniaturas limpiada.')
  }

  return (
    <div className="workspace-page max-w-[1120px] space-y-5">
      <div>
        <h1 className="workspace-heading">Ajustes</h1>
        <p className="mt-2 text-sm text-soft">
          Gestiona la carpeta de clientes y la caché de miniaturas.
        </p>
      </div>

      {/* Carpeta de Clientes */}
      <section className="workspace-panel space-y-4 p-5">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground"><FolderOpen className="h-4 w-4 text-primary" /> Carpeta de clientes</h2>
          <p className="mt-0.5 text-xs text-soft">
            Carpeta de trabajo donde guardas tus clientes, vídeos, notas y referencias.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Ruta de la carpeta de clientes"
            readOnly
            value={settings?.clientsRootPath || ''}
            className="flex-1 font-mono text-xs"
          />
          <Button variant="secondary" onClick={handleSelectRoot}>
            Cambiar carpeta
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              settings?.clientsRootPath && window.konoApi.openInExplorer(settings.clientsRootPath)
            }
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Abrir
          </Button>
        </div>
      </section>

      {/* Caché de miniaturas */}
      <section className="workspace-panel flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-line/[0.05] text-soft">
            <Database className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-medium text-foreground">Caché de miniaturas (FFmpeg)</h2>
            <p className="text-xs text-soft">
              {cacheStats.count} miniaturas en caché · {formatBytes(cacheStats.sizeBytes)}
            </p>
          </div>
        </div>

        <Button
          size="sm"
          variant="secondary"
          onClick={handleClearCache}
          disabled={cacheStats.count === 0}
        >
          <Trash2 className="h-3.5 w-3.5" />
          Limpiar caché
        </Button>
      </section>
    </div>
  )
}
