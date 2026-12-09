import { useEffect, useState } from 'react'
import { Film } from 'lucide-react'
import { cn, mediaUrl } from '@/lib/utils'

const thumbMemoryCache = new Map<string, string | null>()

interface VideoThumbnailProps {
  videoPath: string | null
  alt?: string
  className?: string
  iconClassName?: string
}

export function VideoThumbnail({ videoPath, alt = 'Miniatura', className, iconClassName }: VideoThumbnailProps) {
  const [thumbPath, setThumbPath] = useState<string | null>(() => {
    if (!videoPath) return null
    return thumbMemoryCache.get(videoPath) ?? null
  })
  const [loading, setLoading] = useState<boolean>(() => {
    if (!videoPath) return false
    return !thumbMemoryCache.has(videoPath)
  })

  useEffect(() => {
    let active = true
    if (!videoPath) {
      setThumbPath(null)
      setLoading(false)
      return
    }

    if (thumbMemoryCache.has(videoPath)) {
      setThumbPath(thumbMemoryCache.get(videoPath) ?? null)
      setLoading(false)
      return
    }

    setLoading(true)
    window.konoApi
      .getThumbnail(videoPath)
      .then((res) => {
        thumbMemoryCache.set(videoPath, res)
        if (active) {
          setThumbPath(res)
          setLoading(false)
        }
      })
      .catch(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [videoPath])

  if (thumbPath) {
    return (
      <img
        src={mediaUrl(thumbPath)}
        alt={alt}
        loading="lazy"
        className={cn('h-full w-full object-cover', className)}
      />
    )
  }

  return (
    <div
      className={cn(
        'flex h-full w-full items-center justify-center bg-[#0E0F12] text-[#525866]',
        loading && 'animate-pulse',
        className
      )}
    >
      <Film className={cn('h-5 w-5', iconClassName)} />
    </div>
  )
}
