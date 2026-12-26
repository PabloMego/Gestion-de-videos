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
    accent: 'text-primary',
    ring: 'hsl(var(--primary))',
  },
  short_break: {
    label: 'Descanso corto',
    subtitle: 'Pausa breve de 5 minutos para despejar la mente',
    accent: 'text-status-info',
    ring: 'hsl(var(--brand-blue))',
  },
  long_break: {
    label: 'Descanso largo',
    subtitle: 'Pausa de recuperación de 15 minutos',
    accent: 'text-status-warn',
    ring: 'hsl(var(--status-warn))',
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
    <div className="workspace-page max-w-[920px] space-y-6">
      <header>
        <h1 className="workspace-heading">Pomodoro</h1>
        <p className="mt-2 text-sm text-soft">Organiza tu sesión de edición en bloques de trabajo y descanso.</p>
      </header>
      <div className="workspace-panel space-y-5 p-5 lg:p-6">
        {/* Mode Selector */}
        <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-line/[0.06] bg-inset p-1">
          <button
            onClick={() => onChangeMode('work')}
            aria-pressed={mode === 'work'}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors',
              mode === 'work'
                ? 'bg-primary/10 text-primary'
                : 'text-soft hover:text-foreground'
            )}
          >
            <Briefcase className="h-3.5 w-3.5 text-primary" />
            Trabajo
          </button>
          <button
            onClick={() => onChangeMode('short_break')}
            aria-pressed={mode === 'short_break'}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors',
              mode === 'short_break'
                ? 'bg-sky-400/10 text-status-info'
                : 'text-soft hover:text-foreground'
            )}
          >
            <Coffee className="h-3.5 w-3.5 text-status-info" />
            Descanso corto
          </button>
          <button
            onClick={() => onChangeMode('long_break')}
            aria-pressed={mode === 'long_break'}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors',
              mode === 'long_break'
                ? 'bg-amber-400/10 text-status-warn'
                : 'text-soft hover:text-foreground'
            )}
          >
            <Palmtree className="h-3.5 w-3.5 text-status-warn" />
            Descanso largo
          </button>
        </div>

        {/* Clock Display */}
        <div className="flex flex-col items-center rounded-2xl border border-line/[0.06] bg-gradient-to-b from-brand-lilac/20 to-canvas px-6 py-8 text-center">
          <div className="grid h-56 w-56 place-items-center rounded-full p-1.5" style={{ background: `conic-gradient(${meta.ring} ${progressPercent}%, hsl(var(--border)) 0)` }}>
            <div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-inset">
              <p className="text-xs font-medium text-soft">{meta.label}</p>
              <p className={cn('mt-1 text-5xl font-semibold tracking-[-0.06em] tabular-nums', meta.accent)}>{formattedTime}</p>
              <p className="mt-2 text-[11px] text-dim">{isRunning ? 'Sesión en curso' : 'Listo para comenzar'}</p>
            </div>
          </div>
          <p className="mt-4 text-xs text-dim">{meta.subtitle}</p>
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

      </div>
      <section className="workspace-panel p-5">
        {/* Stats */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              Sesiones completadas
            </h2>
            <button
              onClick={onResetStats}
              className="text-[11px] text-dim transition-colors hover:text-foreground"
            >
              Reiniciar contadores
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-lg border border-line/[0.06] border-l-2 border-l-emerald-500 bg-inset p-3">
              <div className="text-[11px] text-soft">Pomodoros</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                {stats.pomodorosCompleted}
              </div>
            </div>
            <div className="rounded-lg border border-line/[0.06] border-l-2 border-l-sky-500 bg-inset p-3">
              <div className="text-[11px] text-soft">Descansos cortos</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                {stats.shortBreaksCompleted}
              </div>
            </div>
            <div className="rounded-lg border border-line/[0.06] border-l-2 border-l-amber-500 bg-inset p-3">
              <div className="text-[11px] text-soft">Descansos largos</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                {stats.longBreaksCompleted}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
