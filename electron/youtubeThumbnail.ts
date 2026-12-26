// Only public YouTube video identifiers are used; no other URL data is sent.
export function youtubeVideoId(input: string): string | null {
  try {
    const url = new URL(input)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    const host = url.hostname.toLowerCase()
    let id: string | null = null
    const parts = url.pathname.split('/').filter(Boolean)
    if (host === 'youtu.be' && parts.length === 1) id = parts[0]
    else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
      if (url.pathname === '/watch') id = url.searchParams.get('v')
      else if (parts.length === 2 && ['shorts', 'embed', 'live', 'v'].includes(parts[0])) id = parts[1]
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
  } catch { return null }
}
export function youtubeThumbnailUrl(input: string): string | null {
  const id = youtubeVideoId(input)
  return id ? 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' : null
}
