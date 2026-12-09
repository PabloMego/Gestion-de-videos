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
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-[#EDEDEF]">Ajustes</h1>
        <p className="mt-0.5 text-xs text-[#9BA1A6]">
          Configura la carpeta de trabajo, las credenciales de Google y el almacenamiento local.
        </p>
      </div>

      {/* Carpeta de Clientes */}
      <section className="space-y-3 rounded-xl border border-white/[0.08] bg-[#141519] p-4">
        <div>
          <h2 className="text-sm font-medium text-[#EDEDEF]">Carpeta raíz de clientes</h2>
          <p className="mt-0.5 text-xs text-[#9BA1A6]">
            Selecciona la carpeta donde se encuentran tus carpetas de clientes existentes (por ejemplo,{' '}
            <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[11px]">Clientes/</code>).
            Tus archivos <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[11px]">estados.json</code>, notas y referencias son totalmente compatibles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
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
      <section className="space-y-4 rounded-xl border border-white/[0.08] bg-[#141519] p-4">
        <div>
          <h2 className="text-sm font-medium text-[#EDEDEF]">Integraciones con Google (OAuth 2.0)</h2>
          <p className="mt-0.5 text-xs text-[#9BA1A6]">
            Conecta tus cuentas reales para subir vídeos ocultos a YouTube y compartir archivos por Google Drive.
          </p>
        </div>

        {/* client_secret.json */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#9BA1A6]">Archivo de credenciales (client_secret.json)</label>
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
          <div className="flex flex-col justify-between gap-3 rounded-lg border border-white/[0.07] bg-[#0E0F12] p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Video className="h-4 w-4 text-red-500" />
                <div>
                  <div className="text-xs font-medium text-[#EDEDEF]">YouTube Data API</div>
                  <div className="text-[11px] text-[#6B7280]">Subida como oculto</div>
                </div>
              </div>
              {authStatus?.youtubeConnected ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" />
                  Conectado
                </span>
              ) : (
                <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] text-[#9BA1A6]">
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

          <div className="flex flex-col justify-between gap-3 rounded-lg border border-white/[0.07] bg-[#0E0F12] p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-emerald-500" />
                <div>
                  <div className="text-xs font-medium text-[#EDEDEF]">Google Drive API</div>
                  <div className="text-[11px] text-[#6B7280]">Enlaces compartibles</div>
                </div>
              </div>
              {authStatus?.driveConnected ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" />
                  Conectado
                </span>
              ) : (
                <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] text-[#9BA1A6]">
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
        <div className="rounded-lg border border-blue-500/15 bg-blue-500/5 p-3 text-xs text-[#9BA1A6]">
          <div className="flex items-center gap-1.5 font-medium text-blue-400">
            <Info className="h-3.5 w-3.5" />
            Cómo obtener client_secret.json
          </div>
          <ol className="mt-1.5 list-inside list-decimal space-y-1 text-[11px] leading-relaxed">
            <li>Entra en Google Cloud Console y crea o selecciona un proyecto.</li>
            <li>Habilita las APIs <strong>YouTube Data API v3</strong> y <strong>Google Drive API</strong>.</li>
            <li>En <strong>APIs y servicios &gt; Credenciales</strong>, crea un ID de cliente de OAuth 2.0 de tipo <strong>Aplicación de escritorio</strong>.</li>
            <li>Descarga el archivo JSON y selecciónalo arriba. Los tokens se cifran localmente en tu equipo.</li>
          </ol>
        </div>
      </section>

      {/* Caché de miniaturas */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#141519] p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.05] text-[#9BA1A6]">
            <Database className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-medium text-[#EDEDEF]">Caché de miniaturas (FFmpeg)</h2>
            <p className="text-xs text-[#9BA1A6]">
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
