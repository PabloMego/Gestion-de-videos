import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function mediaUrl(filePath: string | null | undefined): string {
  if (!filePath) return ''
  return `kono-media://local?path=${encodeURIComponent(filePath)}`
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const val = bytes / Math.pow(1024, i)
  return `${val >= 10 || i === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[i]}`
}

export function formatDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return ''
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${String(secs).padStart(2, '0')}`
}

export function statusLabel(status: string): string {
  if (status === 'Revisión') return 'En revisión'
  return status
}

/** Human-readable display only; never use this to look up or rename a folder. */
export function projectDisplayName(folder: string, clientName?: string): string {
  const clean = folder.replace(/^\d+[. _-]+/, '').trim() || folder
  if (clientName) {
    const prefix = clientName.trim() + '-'
    if (clean.toLowerCase().startsWith(prefix.toLowerCase())) return clean.slice(prefix.length).trim() || clean
  }
  return clean
}
