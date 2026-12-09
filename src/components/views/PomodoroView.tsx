import { Briefcase, Coffee, Palmtree, Pause, Play, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { PomodoroMode } from '@/hooks/usePomodoro'
import type { PomodoroStats } from '@/types/workspace'

interface PomodoroViewProps {
  mode: PomodoroMode
  formattedTime: string
  progressPercent: number
  isRunning: boolean
  stats: PomodoroStats
  onStart: () => void
  onPause: () => void
  onReset: () => void
  onChangeMode: (mode: PomodoroMode) => void
  onResetStats: () => void
}

const MODE_META: Record<
  PomodoroMode,
  { label: string; subtitle: string; accent: string; ring: string }
> = {
  work: {
    label: 'Tiempo de trabajo',
    subtitle: 'Bloque de enfoque profundo de 25 minutos',
    accent: 'text-emerald-400',
    ring: 'bg-emerald-500',
  },
  short_break: {
    label: 'Descanso corto',
    subtitle: 'Pausa breve de 5 minutos para despejar la mente',
    accent: 'text-sky-400',
    ring: 'bg-sky-500',
  },
  long_break: {
    label: 'Descanso largo',
    subtitle: 'Pausa de recuperación de 15 minutos',
    accent: 'text-amber-400',
    ring: 'bg-amber-500',
  },
}

export function PomodoroView({
  mode,
  formattedTime,
  progressPercent,
  isRunning,
  stats,
  onStart,
  onPause,
  onReset,
  onChangeMode,
  onResetStats,
}: PomodoroViewProps) {
  const meta = MODE_META[mode]

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center justify-center px-6 py-10">
      <div className="w-full space-y-6 rounded-2xl border border-white/[0.08] bg-[#141519] p-6 shadow-xl">
        {/* Mode Selector */}
        <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-white/[0.06] bg-[#0E0F12] p-1">
          <button
            onClick={() => onChangeMode('work')}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors',
              mode === 'work'
                ? 'bg-[#1D2028] text-[#EDEDEF]'
                : 'text-[#9BA1A6] hover:text-[#EDEDEF]'
            )}
          >
            <Briefcase className="h-3.5 w-3.5 text-emerald-400" />
            Trabajo
          </button>
          <button
            onClick={() => onChangeMode('short_break')}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors',
              mode === 'short_break'
                ? 'bg-[#1D2028] text-[#EDEDEF]'
                : 'text-[#9BA1A6] hover:text-[#EDEDEF]'
            )}
          >
            <Coffee className="h-3.5 w-3.5 text-sky-400" />
            Descanso corto
          </button>
          <button
            onClick={() => onChangeMode('long_break')}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors',
              mode === 'long_break'
                ? 'bg-[#1D2028] text-[#EDEDEF]'
                : 'text-[#9BA1A6] hover:text-[#EDEDEF]'
            )}
          >
            <Palmtree className="h-3.5 w-3.5 text-amber-400" />
            Descanso largo
          </button>
        </div>

        {/* Clock Display */}
        <div className="flex flex-col items-center rounded-xl border border-white/[0.06] bg-[#0B0C0E] px-6 py-10 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#9BA1A6]">
            {meta.label}
          </p>
          <p className="mt-1 text-[11px] text-[#6B7280]">{meta.subtitle}</p>

          <div
            className={cn(
              'my-6 font-mono text-7xl font-bold tracking-tight tabular-nums transition-colors',
              meta.accent
            )}
          >
            {formattedTime}
          </div>

          <div className="h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className={cn('h-full transition-all duration-500', meta.ring)}
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <p className="mt-4 text-xs text-[#6B7280]">
            {isRunning ? 'Sesión en curso' : 'Listo para comenzar'}
          </p>
        </div>

        {/* Controls */}
        <div className="flex items-center justify-center gap-2.5">
          {!isRunning ? (
            <Button size="lg" onClick={onStart} className="min-w-[130px]">
              <Play className="h-4 w-4" />
              Iniciar
            </Button>
          ) : (
            <Button size="lg" variant="secondary" onClick={onPause} className="min-w-[130px]">
              <Pause className="h-4 w-4" />
              Pausar
            </Button>
          )}
          <Button size="lg" variant="outline" onClick={onReset}>
            <RotateCcw className="h-4 w-4" />
            Reiniciar
          </Button>
        </div>

        {/* Stats */}
        <div className="space-y-2 border-t border-white/[0.06] pt-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Sesiones completadas
            </span>
            <button
              onClick={onResetStats}
              className="text-[11px] text-[#6B7280] transition-colors hover:text-[#EDEDEF]"
            >
              Reiniciar contadores
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-lg border border-white/[0.06] border-l-2 border-l-emerald-500 bg-[#0E0F12] p-3">
              <div className="text-[11px] text-[#9BA1A6]">Pomodoros</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-[#EDEDEF]">
                {stats.pomodorosCompleted}
              </div>
            </div>
            <div className="rounded-lg border border-white/[0.06] border-l-2 border-l-sky-500 bg-[#0E0F12] p-3">
              <div className="text-[11px] text-[#9BA1A6]">Descansos cortos</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-[#EDEDEF]">
                {stats.shortBreaksCompleted}
              </div>
            </div>
            <div className="rounded-lg border border-white/[0.06] border-l-2 border-l-amber-500 bg-[#0E0F12] p-3">
              <div className="text-[11px] text-[#9BA1A6]">Descansos largos</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-[#EDEDEF]">
                {stats.longBreaksCompleted}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
