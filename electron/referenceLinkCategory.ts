import type { ReferenceLinkCategory } from './types'

export function inferReferenceLinkCategory(url: string): ReferenceLinkCategory {
  const { hostname, pathname, searchParams } = new URL(url)
  const host = hostname.toLowerCase().replace(/\.$/, '')
  const isHost = (domain: string) => host === domain || host.endsWith('.' + domain)
  const downloadHosts = ['gofile.io', 'drive.google.com', 'drive.usercontent.google.com',
    'dropbox.com', 'dropboxusercontent.com', 'wetransfer.com', 'we.tl', 'mega.nz', 'mediafire.com', '1drv.ms', 'onedrive.live.com']
  if (downloadHosts.some(isHost) || /\.(zip|rar|7z|tar|gz)$/i.test(pathname) ||
      searchParams.has('download') || searchParams.get('dl') === '1') return 'download'

  if (isHost('youtu.be') || (isHost('youtube.com') && /^\/(?:watch|shorts\/|live\/|embed\/|playlist)/i.test(pathname)) ||
      (isHost('vimeo.com') && /(?:^|\/)\d+(?:\/|$)/.test(pathname)) ||
      (isHost('twitch.tv') && (/^\/videos\//.test(pathname) || host === 'clips.twitch.tv' || pathname.includes('/clip/'))) ||
      (isHost('tiktok.com') && (pathname.includes('/video/') || host === 'vm.tiktok.com' || host === 'vt.tiktok.com')) ||
      (isHost('instagram.com') && /^\/reels?\//.test(pathname))) return 'video'
  return 'unclassified'
}
