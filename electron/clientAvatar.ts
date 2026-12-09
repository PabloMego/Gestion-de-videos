import { nativeImage, net } from 'electron'
import type { ClientPlatform } from './types'
import { getClientAvatarTarget, saveClientAvatar } from './workspaceFs'

const retries = new Map<string, number>()

const sources = {
  youtube: { host: 'www.youtube.com', imageHosts: ['yt3.googleusercontent.com', 'yt3.ggpht.com'], fields: [] },
  twitch: { host: 'www.twitch.tv', imageHosts: ['jtvnw.net'], fields: ['profileImageURL', 'profile_image_url'] },
  tiktok: { host: 'www.tiktok.com', imageHosts: ['tiktokcdn.com', 'tiktokcdn-us.com', 'tiktokcdn-eu.com', 'tiktokv.com'], fields: ['avatarMedium', 'avatarThumb'] },
  instagram: { host: 'www.instagram.com', imageHosts: ['cdninstagram.com', 'fbcdn.net'], fields: ['profile_pic_url_hd', 'profile_pic_url'] },
}

async function readLimited(response: Response, maxBytes: number): Promise<Buffer> {
  if (!response.ok || !response.body) throw new Error('Profile resource is unavailable')
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let bytes = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) return Buffer.concat(chunks, bytes)
    bytes += value.byteLength
    if (bytes > maxBytes) {
      await reader.cancel()
      throw new Error('Profile resource is too large')
    }
    chunks.push(value)
  }
}

function findAvatar(html: string, platform: ClientPlatform): URL | undefined {
  const { fields, imageHosts } = sources[platform]
  const candidates: string[] = []
  for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (!/\bproperty\s*=\s*["']og:image["']/i.test(tag[0])) continue
    const content = tag[0].match(/\bcontent\s*=\s*["']([^"']+)["']/i)?.[1]
    if (content) candidates.push(content.replace(/&amp;/g, '&'))
  }
  for (const field of fields) {
    const match = html.match(new RegExp(`"${field}"\\s*:\\s*("(?:\\\\.|[^"\\\\])*")`))
    if (match) {
      try {
        candidates.push(JSON.parse(match[1]))
      } catch {
        // Ignore invalid embedded JSON.
      }
    }
  }
  return candidates.map((candidate) => URL.parse(candidate)).find((url): url is URL => Boolean(
    url?.protocol === 'https:' && !url.username && !url.password && !url.port &&
    imageHosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`)) &&
    (platform !== 'twitch' || url.pathname.startsWith('/jtv_user_pictures/')),
  ))
}

export async function refreshClientAvatar(folderName: string): Promise<boolean> {
  const target = getClientAvatarTarget(folderName)
  if (!target) return false
  const { clientPath, platform, channel, profilePath } = target
  const key = JSON.stringify([clientPath, platform, channel])
  if ((retries.get(key) ?? 0) > Date.now()) return false
  retries.set(key, Date.now() + 10 * 60 * 1000)

  try {
    const { host } = sources[platform]
    const pathname = platform === 'instagram' ? `${profilePath.replace(/\/$/, '')}/` : profilePath
    const options = { signal: AbortSignal.timeout(10_000), credentials: 'omit', redirect: 'error' } as const
    const response = await net.fetch(`https://${host}${pathname}`, options)
    const html = (await readLimited(response, 8_000_000)).toString('utf-8')
    const avatar = findAvatar(html, platform)
    if (!avatar) return false

    const imageResponse = await net.fetch(avatar.href, options)
    if (!/^image\/(?:png|jpe?g|webp)(?:;|$)/i.test(imageResponse.headers.get('content-type') ?? '')) return false
    const image = nativeImage.createFromBuffer(await readLimited(imageResponse, 3_000_000))
    if (image.isEmpty()) return false

    return saveClientAvatar(clientPath, platform, channel, image.resize({ width: 128, height: 128 }).toPNG())
  } catch {
    return false
  }
}
