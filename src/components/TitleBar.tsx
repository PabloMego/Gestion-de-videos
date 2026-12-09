import { useEffect, useState } from 'react'
import { ArrowDownToLine, Minus, Square, X, Clapperboard } from 'lucide-react'

export function TitleBar() {
  const [updateVersion, setUpdateVersion] = useState('')
  useEffect(() => window.konoApi.onUpdateDownloaded(setUpdateVersion), [])

  return (
    <header className="app-drag flex h-12 shrink-0 items-center justify-between border-b border-white/[0.08] bg-inset px-4">
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Clapperboard className="h-4 w-4" />
        </div>
        <span className="text-sm font-semibold tracking-tight text-foreground">Kono Workspace</span>
        <span className="ml-1 font-mono text-[10px] text-dim">v{__APP_VERSION__}</span>
      </div>

      <div className="app-no-drag flex items-center">
        {updateVersion && (
          <span role="status" title={`Kono Workspace v${updateVersion}`} className="mr-3 flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-300">
            <ArrowDownToLine className="h-3 w-3" />
            Se actualiza al cerrar
          </span>
        )}
        <button
          onClick={() => window.konoApi.windowMinimize()}
          title="Minimizar"
          className="flex h-7 w-8 items-center justify-center rounded text-soft transition-colors hover:bg-white/[0.06] hover:text-foreground"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => window.konoApi.windowMaximize()}
          title="Maximizar"
          className="flex h-7 w-8 items-center justify-center rounded text-soft transition-colors hover:bg-white/[0.06] hover:text-foreground"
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
