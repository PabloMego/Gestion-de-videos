import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { resolveMaterial, visibleMaterialName } from './materials'
import type { MaterialImportProgress, MaterialImportResult, MaterialLocation } from './types'

export async function importMaterials(
  root: string, location: MaterialLocation, parts: string[], sources: string[], id: string,
  progress: (event: MaterialImportProgress) => void,
): Promise<MaterialImportResult> {
  if (location?.kind === 'motionRenders') throw new Error('La galería de renders es de solo lectura.')
  if (!Array.isArray(sources) || sources.length > 1000) {
    throw new Error('Destino o selección de material no válida.')
  }
  const result: MaterialImportResult = { copied: 0, duplicates: [], failed: [] }
  if (!sources.length) return result
  const { file: destination, stat } = resolveMaterial(root, location, parts)
  if (!stat.isDirectory()) throw new Error('Elige una carpeta para copiar los archivos.')
  for (const source of new Set(sources)) {
    if (typeof source !== 'string' || !path.isAbsolute(source)) continue
    const name = path.basename(source)
    if (!visibleMaterialName(name, location.kind === 'project' && parts.length === 0)) {
      result.failed.push(name)
      continue
    }

    const toCreate = path.join(destination, name)
    const created: Array<{ target: string; stat: fs.Stats }> = []
    let activeFile = name
    let lastUpdate = 0
    const notify = (size: number, bytes: number) => progress({ id, name: activeFile, size, bytes })

    const copy = async (input: string, segments: string[]): Promise<void> => {
      const leaf = segments.at(-1)!
      const inputStat = await fsp.lstat(input)
      if (inputStat.isSymbolicLink() || !(inputStat.isFile() || inputStat.isDirectory())) {
        throw new Error('No se puede copiar un acceso directo.')
      }
      if (!visibleMaterialName(leaf, location.kind === 'project' && parts.length + segments.length === 1)) {
        throw new Error('El nombre está reservado.')
      }
      const parent = resolveMaterial(root, location, [...parts, ...segments.slice(0, -1)])
      const target = path.join(parent.file, leaf)
      if (inputStat.isDirectory()) {
        await fsp.mkdir(target)
        created.push({ target, stat: fs.lstatSync(target) })
        const nested = await fsp.readdir(input)
        for (const item of nested) await copy(path.join(input, item), [...segments, item])
        return
      }
      const inputHandle = await fsp.open(input, 'r')
      try {
        const opened = await inputHandle.stat()
        if (!opened.isFile() || opened.ino !== inputStat.ino || opened.dev !== inputStat.dev) {
          throw new Error('El archivo cambió antes de copiarse.')
        }
        const outputHandle = await fsp.open(target, 'wx')
        try {
          created.push({ target, stat: await outputHandle.stat() })
          activeFile = leaf
          let bytes = 0
          notify(opened.size, bytes)
          const meter = new Transform({
            transform(chunk: Buffer, _encoding, done) {
              bytes += chunk.length
              const now = Date.now()
              if (now - lastUpdate > 120) {
                lastUpdate = now
                notify(opened.size, bytes)
              }
              done(null, chunk)
            },
          })
          await pipeline(inputHandle.createReadStream(), meter, outputHandle.createWriteStream())
          notify(opened.size, bytes)
        } finally {
          await outputHandle.close()
        }
      } finally {
        await inputHandle.close()
      }
    }

    try {
      const sourceStat = await fsp.lstat(source)
      if (sourceStat.isDirectory()) {
        const relative = path.relative(await fsp.realpath(source), destination)
        if (!relative || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep))) {
          throw new Error('No se puede copiar una carpeta dentro de sí misma.')
        }
      }
      if (fs.lstatSync(toCreate, { throwIfNoEntry: false })) {
        result.duplicates.push(name)
        continue
      }
      await copy(source, [name])
      result.copied++
    } catch (error) {
      if (!created.length && (error as NodeJS.ErrnoException).code === 'EEXIST') {
        result.duplicates.push(name)
        continue
      }
      result.failed.push(name)
      for (const item of created.reverse()) {
        try {
          const current = await fsp.lstat(item.target)
          if (current.ino !== item.stat.ino || current.dev !== item.stat.dev) continue
          if (current.isDirectory()) await fsp.rmdir(item.target)
          else await fsp.unlink(item.target)
        } catch { /* Leave any replacement or independently added content intact. */ }
      }
    }
  }
  return result
}
