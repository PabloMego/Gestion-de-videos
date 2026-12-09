import { Minus, Square, X, Clapperboard } from 'lucide-react'

export function TitleBar() {
  return (
    <header className="app-drag flex h-10 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#0E0F12] px-3">
      <div className="flex items-center gap-2">
        <div className="flex h-5 w-5 items-center justify-center rounded bg-blue-600/20 text-blue-400">
          <Clapperboard className="h-3.5 w-3.5" />
        </div>
        <span className="text-xs font-semibold tracking-tight text-[#EDEDEF]">Kono Workspace</span>
      </div>

      <div className="app-no-drag flex items-center">
        <button
          onClick={() => window.konoApi.windowMinimize()}
          title="Minimizar"
          className="flex h-7 w-8 items-center justify-center rounded text-[#9BA1A6] transition-colors hover:bg-white/[0.06] hover:text-[#EDEDEF]"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => window.konoApi.windowMaximize()}
          title="Maximizar"
          className="flex h-7 w-8 items-center justify-center rounded text-[#9BA1A6] transition-colors hover:bg-white/[0.06] hover:text-[#EDEDEF]"
        >
          <Square className="h-3 w-3" />
        </button>
        <button
          onClick={() => window.konoApi.windowClose()}
          title="Cerrar"
          className="flex h-7 w-8 items-center justify-center rounded text-[#9BA1A6] transition-colors hover:bg-red-500/80 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  )
}
