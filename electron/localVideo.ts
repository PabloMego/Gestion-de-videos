import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'

const videoTypes: Record<string, string> = {
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime',
  '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.avi': 'video/x-msvideo',
}

export function isLocalVideo(file: string): boolean {
  return Object.prototype.hasOwnProperty.call(videoTypes, path.extname(file).toLowerCase())
}

// Only single byte ranges are needed for Chromium's local media reader.
export function parseByteRange(value: string, size: number): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value.trim())
  if (!match || size <= 0 || (!match[1] && !match[2])) return null
  let start: number, end: number
  if (!match[1]) {
    const suffix = Number(match[2])
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return null
    start = Math.max(0, size - suffix); end = size - 1
  } else {
    start = Number(match[1]); end = match[2] ? Number(match[2]) : size - 1
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || end < start) return null
    end = Math.min(end, size - 1)
  }
  return { start, end }
}

export function localVideoResponse(root: string, filePath: string, request: Request): Response {
  if (!isLocalVideo(filePath) || !path.isAbsolute(filePath)) return new Response('Not found', { status: 404 })
  const canonicalRoot = fs.realpathSync(root)
  const canonicalFile = fs.realpathSync(filePath)
  const relative = path.relative(canonicalRoot, canonicalFile)
  if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) return new Response('Forbidden', { status: 403 })
  const stat = fs.statSync(canonicalFile)
  if (!stat.isFile()) return new Response('Not found', { status: 404 })
  return streamLocalMedia(canonicalFile, stat.size, videoTypes[path.extname(filePath).toLowerCase()], request)
}

export function streamLocalMedia(file: string, size: number, contentType: string, request: Request): Response {
  if (!['GET','HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 })
  const headers = new Headers({ 'Content-Type': contentType, 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' })
  const range = request.headers.get('range')
  const bytes = range ? parseByteRange(range, size) : null
  if (range && !bytes) {
    headers.set('Content-Range', 'bytes */' + size)
    return new Response(null, { status: 416, headers })
  }
  if (bytes) {
    headers.set('Content-Range', 'bytes ' + bytes.start + '-' + bytes.end + '/' + size)
    headers.set('Content-Length', String(bytes.end - bytes.start + 1))
  } else headers.set('Content-Length', String(size))
  if (request.method === 'HEAD' || size === 0) return new Response(null, { status: bytes ? 206 : 200, headers })
  const stream = fs.createReadStream(file, bytes ?? {})
  return new Response(Readable.toWeb(stream) as unknown as BodyInit, { status: bytes ? 206 : 200, headers })
}
