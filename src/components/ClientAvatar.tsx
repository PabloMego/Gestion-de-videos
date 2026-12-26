import { useState } from 'react'
import { cn } from '@/lib/utils'

export function ClientAvatar({ name, url, className }: { name: string; url?: string; className?: string }) {
  const [failedUrl, setFailedUrl] = useState<string>()
  return (
    <span aria-hidden="true" className={cn('grid shrink-0 place-items-center overflow-hidden bg-blue-400/15 font-semibold uppercase text-status-info', className)}>
      {url && failedUrl !== url ? (
        <img src={url} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={() => setFailedUrl(url)} />
      ) : name.trim().slice(0, 1)}
    </span>
  )
}
