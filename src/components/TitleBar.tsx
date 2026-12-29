import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import workspaceIcon from '@/assets/workspace-icon.svg'
import { ArrowDownToLine, Minus, Square, X, Moon, Sun, ExternalLink } from 'lucide-react'

export function TitleBar({ darkMode, onToggleTheme }: { darkMode: boolean; onToggleTheme: () => void }) {
  const [updateVersion, setUpdateVersion] = useState('')
  useEffect(() => window.konoApi.onUpdateDownloaded(setUpdateVersion), [])

  return (
    <header className="app-drag flex h-12 shrink-0 items-center justify-between border-b border-line/[0.08] bg-inset px-4">
      <div className="flex items-center gap-2">
        <button type="button" className="app-no-drag flex items-center gap-2 rounded-lg px-1.5 py-1 text-primary hover:bg-line/5" aria-label="Abrir la web de Kono Studio" title="Visitar Kono Studio" onClick={() => window.konoApi.openExternalUrl('https://konostudio.vercel.app/').catch(() => toast.error('No se pudo abrir la web.'))}>
          <img src={workspaceIcon} alt="" className="h-7 w-7 object-contain" /><span className="font-display text-lg font-bold tracking-tight">Kono</span>
          <ExternalLink className="h-3 w-3" />
        </button>
        <span className="text-sm font-semibold tracking-tight text-foreground">Workspace</span>
        <span className="ml-1 font-mono text-[10px] text-dim">v{__APP_VERSION__}</span>
      </div>

      <div className="app-no-drag flex items-center">
        <button type="button" onClick={onToggleTheme} aria-label={darkMode ? 'Activar tema claro' : 'Activar tema oscuro'} title={darkMode ? 'Tema claro' : 'Tema oscuro'} aria-pressed={darkMode} className="mr-3 flex h-8 w-8 items-center justify-center rounded-lg text-primary hover:bg-line/10">
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
        {updateVersion && (
          <span role="status" title={`Kono Workspace v${updateVersion}`} className="mr-3 flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] text-status-success">
            <ArrowDownToLine className="h-3 w-3" />
            Se actualiza al cerrar
          </span>
        )}
        <button
          onClick={() => window.konoApi.windowMinimize()}
          title="Minimizar"
          className="flex h-7 w-8 items-center justify-center rounded text-soft transition-colors hover:bg-line/[0.06] hover:text-foreground"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => window.konoApi.windowMaximize()}
          title="Maximizar"
          className="flex h-7 w-8 items-center justify-center rounded text-soft transition-colors hover:bg-line/[0.06] hover:text-foreground"
        >
          <Square className="h-3 w-3" />
        </button>
        <button
          onClick={() => window.konoApi.windowClose()}
          title="Cerrar"
          className="flex h-7 w-8 items-center justify-center rounded text-soft transition-colors hover:bg-red-500/80 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  )
}
