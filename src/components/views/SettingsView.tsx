import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  Database,
  FileKey,
  FolderOpen,
  HardDrive,
  Info,
  LogOut,
  Trash2,
  Video,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatBytes } from '@/lib/utils'
import type { AppSettings, GoogleAuthStatus } from '@/types/workspace'

interface SettingsViewProps {
  onRootChanged: () => void
}

export function SettingsView({ onRootChanged }: SettingsViewProps) {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [authStatus, setAuthStatus] = useState<GoogleAuthStatus | null>(null)
  const [cacheStats, setCacheStats] = useState<{ count: number; sizeBytes: number }>({
    count: 0,
    sizeBytes: 0,
  })
  const [connecting, setConnecting] = useState<'youtube' | 'drive' | null>(null)

  const loadAll = useCallback(async () => {
    const [s, g, c] = await Promise.all([
      window.konoApi.getSettings(),
      window.konoApi.getGoogleAuthStatus(),
      window.konoApi.getThumbCacheStats(),
    ])
    setSettings(s)
    setAuthStatus(g)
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

  const handleSelectSecret = async () => {
    const chosen = await window.konoApi.selectGoogleSecretFile()
    if (chosen) {
      toast.success('Archivo client_secret.json guardado.')
      await loadAll()
    }
  }

  const handleConnect = async (service: 'youtube' | 'drive') => {
    setConnecting(service)
    try {
      const updated = await window.konoApi.connectGoogleService(service)
      setAuthStatus(updated)
      toast.success(
        service === 'youtube'
          ? 'Cuenta de YouTube conectada correctamente.'
          : 'Cuenta de Google Drive conectada correctamente.'
      )
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'No se pudo completar la autenticación.')
    } finally {
      setConnecting(null)
    }
  }

  const handleDisconnect = async (service: 'youtube' | 'drive') => {
    const updated = await window.konoApi.disconnectGoogleService(service)
    setAuthStatus(updated)
    toast.success(
      service === 'youtube' ? 'Sesión de YouTube cerrada.' : 'Sesión de Google Drive cerrada.'
    )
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
          Gestiona tus archivos y las conexiones de YouTube y Drive.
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

      {/* Integraciones Google */}
      <section className="workspace-panel space-y-4 p-5">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground"><FileKey className="h-4 w-4 text-primary" /> Cuentas conectadas</h2>
          <p className="mt-0.5 text-xs text-soft">
            Conecta tus cuentas reales para subir vídeos ocultos a YouTube y compartir archivos por Google Drive.
          </p>
        </div>

        {/* client_secret.json */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-soft">Archivo de credenciales (client_secret.json)</label>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              readOnly
              value={authStatus?.credentialsPath || 'No configurado'}
              className="flex-1 font-mono text-xs"
            />
            <Button variant="secondary" onClick={handleSelectSecret}>
              <FileKey className="h-3.5 w-3.5" />
              Seleccionar JSON
            </Button>
          </div>
        </div>

        {/* Service Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col justify-between gap-3 rounded-lg border border-line/[0.07] bg-inset p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Video className="h-4 w-4 text-status-danger" />
                <div>
                  <div className="text-sm font-medium text-foreground">YouTube</div>
                  <div className="text-[11px] text-dim">Subida como oculto</div>
                </div>
              </div>
              {authStatus?.youtubeConnected ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-status-success">
                  <CheckCircle2 className="h-3 w-3" />
                  Conectado
                </span>
              ) : (
                <span className="rounded-full border border-line/[0.08] bg-line/[0.04] px-2 py-0.5 text-[10px] text-soft">
                  Sin conectar
                </span>
              )}
            </div>

            {authStatus?.youtubeConnected ? (
              <Button size="sm" variant="secondary" onClick={() => handleDisconnect('youtube')}>
                <LogOut className="h-3.5 w-3.5" />
                Desconectar
              </Button>
            ) : (
              <Button
                size="sm"
                variant="youtube"
                disabled={!authStatus?.hasCredentials || connecting !== null}
                onClick={() => handleConnect('youtube')}
              >
                {connecting === 'youtube' ? 'Esperando navegador...' : 'Conectar YouTube'}
              </Button>
            )}
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-lg border border-line/[0.07] bg-inset p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-status-success" />
                <div>
                  <div className="text-sm font-medium text-foreground">Google Drive</div>
                  <div className="text-[11px] text-dim">Enlaces compartibles</div>
                </div>
              </div>
              {authStatus?.driveConnected ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-status-success">
                  <CheckCircle2 className="h-3 w-3" />
                  Conectado
                </span>
              ) : (
                <span className="rounded-full border border-line/[0.08] bg-line/[0.04] px-2 py-0.5 text-[10px] text-soft">
                  Sin conectar
                </span>
              )}
            </div>

            {authStatus?.driveConnected ? (
              <Button size="sm" variant="secondary" onClick={() => handleDisconnect('drive')}>
                <LogOut className="h-3.5 w-3.5" />
                Desconectar
              </Button>
            ) : (
              <Button
                size="sm"
                variant="drive"
                disabled={!authStatus?.hasCredentials || connecting !== null}
                onClick={() => handleConnect('drive')}
              >
                {connecting === 'drive' ? 'Esperando navegador...' : 'Conectar Drive'}
              </Button>
            )}
          </div>
        </div>

        {/* Instructions */}
        <details className="rounded-lg border border-line/[0.08] bg-inset p-3 text-xs text-soft">
          <summary className="cursor-pointer font-medium text-primary">
            <Info className="mx-1 inline h-3.5 w-3.5" />
            Cómo obtener client_secret.json
          </summary>
          <ol className="mt-1.5 list-inside list-decimal space-y-1 text-[11px] leading-relaxed">
            <li>Entra en Google Cloud Console y crea o selecciona un proyecto.</li>
            <li>Habilita las APIs <strong>YouTube Data API v3</strong> y <strong>Google Drive API</strong>.</li>
            <li>En <strong>APIs y servicios &gt; Credenciales</strong>, crea un ID de cliente de OAuth 2.0 de tipo <strong>Aplicación de escritorio</strong>.</li>
            <li>Descarga el archivo JSON y selecciónalo arriba. Los tokens se cifran localmente en tu equipo.</li>
          </ol>
        </details>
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
