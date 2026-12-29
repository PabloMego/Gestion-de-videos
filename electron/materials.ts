import fs from 'node:fs'
import path from 'node:path'
import { streamLocalMedia } from './localVideo'
import { existingChild, isMotionRenderFile, motionReferenceDirectory, motionRenderDirectory } from './production'
import type { MaterialEntry, MaterialLocation } from './types'

const imageLimit = 12 * 1024 * 1024
const imageTypes = new Map([
  ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'], ['.gif', 'image/gif'], ['.avif', 'image/avif'], ['.bmp', 'image/bmp'],
])
const videoTypes = new Map([
  ['.mp4', 'video/mp4'], ['.m4v', 'video/mp4'], ['.mov', 'video/quicktime'],
  ['.webm', 'video/webm'], ['.mkv', 'video/x-matroska'], ['.avi', 'video/x-msvideo'],
  ['.mpg', 'video/mpeg'], ['.mpeg', 'video/mpeg'], ['.mxf', 'application/mxf'],
])
const audioTypes = new Map([
  ['.mp3', 'audio/mpeg'], ['.wav', 'audio/wav'], ['.flac', 'audio/flac'],
  ['.m4a', 'audio/mp4'], ['.aac', 'audio/aac'], ['.ogg', 'audio/ogg'],
  ['.opus', 'audio/ogg'], ['.aif', 'audio/aiff'], ['.aiff', 'audio/aiff'],
])
const externalTypes = new Set(['.tif', '.tiff', '.heic', '.psd', '.pdf', '.txt', '.srt', '.vtt', '.csv', '.zip', '.7z', '.rar'])
const projectSections = new Set(['referencias', 'renders'])
const appFiles = new Set(['produccion-kono.json', 'proyecto.json', 'tareas.json', 'version.json', 'encargo.md', 'enlaces-kono.json'])
const nameOrder = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })
const libraryFolders = ['Música', 'Efectos de sonido', 'Imágenes', 'Vídeos']

export function isMaterialVideo(file: string): boolean {
  return videoTypes.has(path.extname(file).toLowerCase())
}

export function visibleMaterialName(name: unknown, projectRoot: boolean): name is string {
  return typeof name === 'string' && name.length > 0 && !name.startsWith('.') &&
    !/[<>:"/\\|?*\x00-\x1f]|[. ]$|^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name) &&
    !appFiles.has(name.toLowerCase()) && !(projectRoot && projectSections.has(name.toLowerCase()))
}

function libraryPath(root: string) {
  const clients = path.resolve(root)
  const parent = path.dirname(clients)
  const library = path.join(parent, 'Recursos')
  if (parent === clients || !path.relative(clients, library)) {
    throw new Error('La biblioteca necesita una carpeta independiente junto a la carpeta de clientes.')
  }
  return { parent, library }
}

function prepareLibrary(root: string) {
  const { parent, library } = libraryPath(root)
  if (!fs.lstatSync(library, { throwIfNoEntry: false })) fs.mkdirSync(library)
  existingChild(parent, 'Recursos')
  if (!path.relative(fs.realpathSync(root), fs.realpathSync(library))) {
    throw new Error('La biblioteca y la carpeta de clientes deben ser independientes.')
  }
  for (const name of libraryFolders) {
    const target = path.join(library, name)
    if (!fs.lstatSync(target, { throwIfNoEntry: false })) fs.mkdirSync(target)
  }
}

export function resolveMaterial(root: string, location: MaterialLocation, parts: readonly string[]) {
  if (!location || (location.kind !== 'library' && !visibleMaterialName(location.client, false)) || !Array.isArray(parts) ||
      parts.length > 128 || !parts.every((name, index) => visibleMaterialName(name, location.kind === 'project' && index === 0))) {
    throw new Error('Ruta de material no válida.')
  }
  let base: string
  if (location.kind === 'library') {
    base = existingChild(libraryPath(root).parent, 'Recursos')
    if (!path.relative(fs.realpathSync(root), fs.realpathSync(base))) throw new Error('La biblioteca no es independiente.')
  } else {
    const clientPath = existingChild(root, location.client)
    if (location.kind === 'project' && visibleMaterialName(location.project, false)) {
      base = existingChild(existingChild(clientPath, 'Videos'), location.project)
    } else if (location.kind === 'motionReferences' && visibleMaterialName(location.name, false)) {
      base = motionReferenceDirectory(clientPath, location.scope, location.name)
    } else if (location.kind === 'motionRenders' && visibleMaterialName(location.motion, false) &&
        (parts.length === 0 || (parts.length === 1 && isMotionRenderFile(parts[0])))) {
      base = motionRenderDirectory(clientPath, location.motion, location.version)
    } else {
      throw new Error('Área de material no válida.')
    }
  }
  const projectPath = fs.realpathSync(base)
  let file = projectPath
  let stat = fs.lstatSync(projectPath)
  for (const [index, name] of parts.entries()) {
    if (!stat.isDirectory()) throw new Error('La carpeta de material no existe.')
    file = path.join(file, name)
    stat = fs.lstatSync(file)
    if (stat.isSymbolicLink() || !(stat.isDirectory() || (stat.isFile() && stat.nlink === 1))) {
      throw new Error('El material debe ser un archivo o carpeta real del proyecto.')
    }
    // Check each component so a mounted directory cannot redirect a subsequent lookup.
    const relative = path.relative(projectPath, fs.realpathSync(file))
    if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative) ||
        relative.split(path.sep).length !== index + 1) {
      throw new Error('El material está fuera del proyecto.')
    }
  }
  return { file, stat }
}

function materialEntry(name: string, stat: fs.Stats): MaterialEntry {
  if (stat.isDirectory()) return { name, kind: 'folder', size: 0, preview: false, canOpen: true }
  const ext = path.extname(name).toLowerCase()
  const kind = imageTypes.has(ext) ? 'image' : videoTypes.has(ext) ? 'video' : audioTypes.has(ext) ? 'audio' : 'file'
  return {
    name, kind, size: stat.size, modifiedAt: stat.mtimeMs,
    preview: kind !== 'file' && (kind !== 'image' || stat.size <= imageLimit),
    canOpen: kind !== 'file' || externalTypes.has(ext),
  }
}

export function listMaterials(root: string, location: MaterialLocation, parts: string[]): MaterialEntry[] {
  if (location?.kind === 'library' && Array.isArray(parts) && parts.length === 0) prepareLibrary(root)
  const { file, stat } = resolveMaterial(root, location, parts)
  if (!stat.isDirectory()) throw new Error('La carpeta de material no existe.')
  const entries: MaterialEntry[] = []
  for (const dirent of fs.readdirSync(file, { withFileTypes: true })) {
    if (!visibleMaterialName(dirent.name, location.kind === 'project' && parts.length === 0) || !(dirent.isDirectory() || dirent.isFile())) continue
    if (location.kind === 'motionRenders' && (!dirent.isFile() || !isMotionRenderFile(dirent.name))) continue
    const info = fs.lstatSync(path.join(file, dirent.name), { throwIfNoEntry: false })
    if (info && (info.isDirectory() || (info.isFile() && info.nlink === 1))) entries.push(materialEntry(dirent.name, info))
  }
  return entries.sort((a, b) => Number(b.kind === 'folder') - Number(a.kind === 'folder') || nameOrder.compare(a.name, b.name))
}

export function createLibraryFolder(root: string, parts: string[], input: unknown): void {
  const name = typeof input === 'string' ? input.trim() : input
  if (!visibleMaterialName(name, false) || name.length > 255) throw new Error('Introduce un nombre de carpeta válido.')
  const { file, stat } = resolveMaterial(root, { kind: 'library' }, parts)
  if (!stat.isDirectory()) throw new Error('Elige una carpeta para crear la subcarpeta.')
  fs.mkdirSync(path.join(file, name))
}

export function materialOpenPath(root: string, location: MaterialLocation, parts: string[], folder: boolean): string {
  const { file, stat } = resolveMaterial(root, location, parts)
  if (folder ? !stat.isDirectory() : !stat.isFile() || !materialEntry(path.basename(file), stat).canOpen) {
    throw new Error('Este elemento no se puede abrir desde Workspace.')
  }
  return file
}

export function materialResponse(root: string, request: Request): Response {
  try {
    const params = new URL(request.url).searchParams
    const parts = JSON.parse(params.get('parts') ?? 'null')
    const location = JSON.parse(params.get('location') ?? 'null')
    const { file, stat } = resolveMaterial(root, location, parts)
    const ext = path.extname(file).toLowerCase()
    const contentType = imageTypes.get(ext) ?? videoTypes.get(ext) ?? audioTypes.get(ext)
    if (stat.isFile() && contentType && materialEntry(path.basename(file), stat).preview) {
      return streamLocalMedia(file, stat.size, contentType, request)
    }
  } catch {
    // A folder or file can disappear while the project is open.
  }
  return new Response(null, { status: 404 })
}
