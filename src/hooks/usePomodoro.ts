import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { PomodoroStats } from '@/types/workspace'

export type PomodoroMode = 'work' | 'short_break' | 'long_break'

const DURATIONS: Record<PomodoroMode, number> = {
  work: 25 * 60,
  short_break: 5 * 60,
  long_break: 15 * 60,
}

function playAlarmSound() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AudioCtx()
    const notes = [880, 1046.5, 1318.5]
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.18)
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.18)
      gain.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + idx * 0.18 + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.18 + 0.4)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(ctx.currentTime + idx * 0.18)
      osc.stop(ctx.currentTime + idx * 0.18 + 0.42)
    })
  } catch {
    // ignore audio errors
  }
}

export function usePomodoro() {
  const [mode, setMode] = useState<PomodoroMode>('work')
  const [timeLeft, setTimeLeft] = useState<number>(DURATIONS.work)
  const [isRunning, setIsRunning] = useState(false)
  const [stats, setStats] = useState<PomodoroStats>({
    pomodorosCompleted: 0,
    shortBreaksCompleted: 0,
    longBreaksCompleted: 0,
  })

  const modeRef = useRef(mode)
  modeRef.current = mode
  const statsRef = useRef(stats)
  statsRef.current = stats

  useEffect(() => {
    window.konoApi
      .getPomodoroStats()
      .then((s) => setStats(s))
      .catch(() => {})
  }, [])

  const handleComplete = useCallback(() => {
    setIsRunning(false)
    playAlarmSound()

    const currentMode = modeRef.current
    const currentStats = statsRef.current

    if (currentMode === 'work') {
      const nextPomodoros = currentStats.pomodorosCompleted + 1
      const updated = { ...currentStats, pomodorosCompleted: nextPomodoros }
      setStats(updated)
      window.konoApi.savePomodoroStats(updated).catch(() => {})

      if (nextPomodoros % 4 === 0) {
        toast.success('¡Buen trabajo! Es hora de un descanso largo de 15 minutos.')
        if (Notification.permission === 'granted') {
          new Notification('Kono Workspace — Pomodoro', {
            body: '¡Buen trabajo! Es hora de un descanso largo de 15 minutos.',
          })
        }
        setMode('long_break')
        setTimeLeft(DURATIONS.long_break)
      } else {
        toast.success('¡Buen trabajo! Toma un descanso corto de 5 minutos.')
        if (Notification.permission === 'granted') {
          new Notification('Kono Workspace — Pomodoro', {
            body: '¡Buen trabajo! Toma un descanso corto de 5 minutos.',
          })
        }
        setMode('short_break')
        setTimeLeft(DURATIONS.short_break)
      }
    } else {
      const updated =
        currentMode === 'short_break'
          ? { ...currentStats, shortBreaksCompleted: currentStats.shortBreaksCompleted + 1 }
          : { ...currentStats, longBreaksCompleted: currentStats.longBreaksCompleted + 1 }
      setStats(updated)
      window.konoApi.savePomodoroStats(updated).catch(() => {})

      toast.info('El descanso ha terminado. ¡Es hora de trabajar!')
      if (Notification.permission === 'granted') {
        new Notification('Kono Workspace — Pomodoro', {
          body: 'El descanso ha terminado. ¡Es hora de trabajar!',
        })
      }
      setMode('work')
      setTimeLeft(DURATIONS.work)
    }
  }, [])

  useEffect(() => {
    if (!isRunning) return
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer)
          handleComplete()
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [isRunning, handleComplete])

  const start = useCallback(() => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {})
    }
    setIsRunning(true)
  }, [])

  const pause = useCallback(() => setIsRunning(false), [])

  const reset = useCallback(() => {
    setIsRunning(false)
    setTimeLeft(DURATIONS[modeRef.current])
  }, [])

  const changeMode = useCallback((nextMode: PomodoroMode) => {
    setIsRunning(false)
    setMode(nextMode)
    setTimeLeft(DURATIONS[nextMode])
  }, [])

  const resetStats = useCallback(() => {
    const empty: PomodoroStats = {
      pomodorosCompleted: 0,
      shortBreaksCompleted: 0,
      longBreaksCompleted: 0,
    }
    setStats(empty)
    window.konoApi.savePomodoroStats(empty).catch(() => {})
    toast.success('Estadísticas de Pomodoro reiniciadas.')
  }, [])

  const minutes = Math.floor(timeLeft / 60)
  const seconds = timeLeft % 60
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  const progressPercent = Math.round(((DURATIONS[mode] - timeLeft) / DURATIONS[mode]) * 100)

  return {
    mode,
    timeLeft,
    formattedTime,
    progressPercent,
    isRunning,
    stats,
    start,
    pause,
    reset,
    changeMode,
    resetStats,
  }
}
