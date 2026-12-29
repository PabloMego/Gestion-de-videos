import { app } from 'electron'
import { execFile } from 'child_process'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import ffmpegStatic from 'ffmpeg-static'
import ffprobeStatic from 'ffprobe-static'

function resolveBinaryPath(binPath: string | null | undefined): string | null {
  if (!binPath) return null
  // When packaged with electron-builder asarUnpack, binaries live in app.asar.unpacked
  const unpacked = binPath.replace('app.asar', 'app.asar.unpacked')
  if (fs.existsSync(unpacked)) return unpacked
  if (fs.existsSync(binPath)) return binPath
  return null
}

function getFfmpegPath(): string {
  const resolved = resolveBinaryPath(ffmpegStatic)
  return resolved || 'ffmpeg'
}

function getFfprobePath(): string {
  const resolved = resolveBinaryPath(ffprobeStatic?.path)
  return resolved || 'ffprobe'
}

function getThumbCacheDir(): string {
  const dir = path.join(app.getPath('userData'), 'thumb-cache')
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
  return dir
}

// Simple concurrency queue so we don't spawn 30 ffmpeg processes at once
const MAX_CONCURRENT = 3
let activeCount = 0
const queue: Array<() => void> = []

function runQueued<T>(task: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const execute = () => {
      activeCount++
      task()
        .then(resolve)
        .catch(reject)
        .finally(() => {
          activeCount--
          const next = queue.shift()
          if (next) next()
        })
    }

    if (activeCount < MAX_CONCURRENT) {
      execute()
    } else {
      queue.push(execute)
    }
  })
}

// In-flight deduplication so requesting the same video twice shares the same job
const inflightThumbnails = new Map<string, Promise<string | null>>()

export async function getVideoThumbnail(videoPath: string): Promise<string | null> {
  if (!videoPath || !fs.existsSync(videoPath)) return null

  let stat: fs.Stats
  try {
    stat = fs.statSync(videoPath)
  } catch {
    return null
  }

  const keySource = `${videoPath}|${stat.mtimeMs}|${stat.size}`
  const hash = crypto.createHash('sha1').update(keySource).digest('hex')
  const outPath = path.join(getThumbCacheDir(), `${hash}.jpg`)

  if (fs.existsSync(outPath)) {
    return outPath
  }

  const existingJob = inflightThumbnails.get(hash)
  if (existingJob) {
    return existingJob
  }

  const job = runQueued(
    () =>
      new Promise<string | null>((resolve) => {
        const ffmpegBin = getFfmpegPath()
        const runExtract = (timePos: string, onFail?: () => void) => {
          execFile(
            ffmpegBin,
            ['-nostdin', '-y', '-ss', timePos, '-protocol_whitelist', 'file', '-i', videoPath, '-vframes', '1', '-q:v', '3', '-vf', 'scale=480:-2', outPath],
            { windowsHide: true, timeout: 15000 },
            (err) => {
              if (!err && fs.existsSync(outPath)) {
                resolve(outPath)
              } else if (onFail) {
                onFail()
              } else {
                resolve(null)
              }
            }
          )
        }

        // Try 00:00:01 first; if video is shorter than 1s, fallback to 00:00:00
        runExtract('00:00:01', () => runExtract('00:00:00'))
      })
  ).finally(() => {
    inflightThumbnails.delete(hash)
  })

  inflightThumbnails.set(hash, job)
  return job
}

export interface VideoProbeInfo {
  durationSeconds?: number
  resolution?: string
  fps?: number
}

const probeCache = new Map<string, VideoProbeInfo>()

export async function probeVideo(videoPath: string): Promise<VideoProbeInfo> {
  if (!videoPath || !fs.existsSync(videoPath)) return {}

  let stat: fs.Stats
  try {
    stat = fs.statSync(videoPath)
  } catch {
    return {}
  }

  const cacheKey = `${videoPath}|${stat.mtimeMs}|${stat.size}`
  const cached = probeCache.get(cacheKey)
  if (cached) return cached

  const info = await runQueued(
    () =>
      new Promise<VideoProbeInfo>((resolve) => {
        const ffprobeBin = getFfprobePath()
        execFile(
          ffprobeBin,
          [
            '-v',
            'error',
            '-protocol_whitelist',
            'file',
            '-select_streams',
            'v:0',
            '-show_entries',
            'stream=width,height,avg_frame_rate:format=duration',
            '-of',
            'json',
            videoPath,
          ],
          { windowsHide: true, timeout: 10000 },
          (err, stdout) => {
            if (err || !stdout) {
              resolve({})
              return
            }
            try {
              const parsed = JSON.parse(stdout)
              const stream = parsed.streams?.[0]
              const duration = parsed.format?.duration ? Math.round(Number(parsed.format.duration)) : undefined
              const resolution =
                stream?.width && stream?.height ? `${stream.width}x${stream.height}` : undefined
              const [numerator, denominator] = String(stream?.avg_frame_rate ?? '').split('/').map(Number)
              const frameRate = numerator / denominator
              resolve({ durationSeconds: duration, resolution, fps: Number.isFinite(frameRate) && frameRate > 0 ? Math.round(frameRate * 100) / 100 : undefined })
            } catch {
              resolve({})
            }
          }
        )
      })
  )

  probeCache.set(cacheKey, info)
  return info
}

export function getThumbCacheStats(): { count: number; sizeBytes: number } {
  const dir = getThumbCacheDir()
  if (!fs.existsSync(dir)) return { count: 0, sizeBytes: 0 }
  const files = fs.readdirSync(dir)
  let sizeBytes = 0
  for (const f of files) {
    try {
      sizeBytes += fs.statSync(path.join(dir, f)).size
    } catch {
      // ignore
    }
  }
  return { count: files.length, sizeBytes }
}

export function clearThumbCache(): void {
  const dir = getThumbCacheDir()
  if (!fs.existsSync(dir)) return
  for (const f of fs.readdirSync(dir)) {
    try {
      fs.unlinkSync(path.join(dir, f))
    } catch {
      // ignore
    }
  }
}
