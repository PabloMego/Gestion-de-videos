import { app, net } from 'electron'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, rm } from 'node:fs/promises'
import path from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream } from 'node:stream/web'

const releaseUrl = 'https://github.com/PabloMego/Gestion-de-videos/releases'
const checkInterval = 10 * 60 * 1000

function versionParts(version: string): number[] {
  if (!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version)) {
    throw new Error('Invalid update version')
  }
  return version.split('.').map(Number)
}

export function startAppUpdates(onDownloaded: (version: string) => void) {
  if (!app.isPackaged || process.platform !== 'win32' || process.arch !== 'x64') return

  const cacheDir = path.join(app.getPath('userData'), 'updates')
  const installer = path.join(cacheDir, 'Kono-Workspace-Setup.exe')
  let pending = false
  let checking = false
  let closing = false

  const check = async () => {
    if (pending || checking || closing) return
    checking = true
    try {
      const manifest = await net.fetch(`${releaseUrl}/latest/download/kono-update.json`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(30_000),
      })
      if (manifest.status === 404) return
      if (!manifest.ok) throw new Error(`Update check returned ${manifest.status}`)

      const { version, sha512, size } = await manifest.json()
      if (typeof version !== 'string' || typeof sha512 !== 'string' ||
          !/^[a-f0-9]{128}$/.test(sha512) || !Number.isSafeInteger(size) ||
          size < 1 || size > 1_000_000_000) {
        throw new Error('Invalid update manifest')
      }

      const current = versionParts(app.getVersion())
      const next = versionParts(version)
      const difference = next.findIndex((part, index) => part !== current[index])
      if (difference < 0 || next[difference] < current[difference]) return

      const signal = AbortSignal.timeout(10 * 60 * 1000)
      const response = await net.fetch(
        `${releaseUrl}/download/v${version}/Kono-Workspace-Setup-${version}.exe`,
        { signal },
      )
      if (!response.ok || !response.body) throw new Error(`Installer download returned ${response.status}`)

      await mkdir(cacheDir, { recursive: true })
      const hash = createHash('sha512')
      let received = 0
      await pipeline(
        Readable.fromWeb(response.body as unknown as ReadableStream),
        new Transform({
          transform(chunk: Buffer, _encoding, callback) {
            received += chunk.length
            if (received > size) return callback(new Error('Installer exceeds the declared size'))
            hash.update(chunk)
            callback(null, chunk)
          },
        }),
        createWriteStream(installer),
        { signal },
      )
      if (received !== size || hash.digest('hex') !== sha512) throw new Error('Installer verification failed')
      pending = true
      onDownloaded(version)
    } catch (error) {
      console.warn('Kono Workspace update:', error)
      await rm(installer, { force: true }).catch(() => {})
    } finally {
      checking = false
    }
  }

  const timer = setInterval(() => void check(), checkInterval)
  timer.unref()
  void rm(installer, { force: true }).catch(() => {}).then(check)

  app.once('before-quit', () => {
    closing = true
    clearInterval(timer)
    if (!pending) return
    const process = spawn(installer, ['/S', '--updated'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    })
    process.on('error', (error) => console.warn('Kono Workspace installer:', error))
    process.unref()
  })
}
