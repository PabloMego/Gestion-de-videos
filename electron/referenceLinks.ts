import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { ReferenceLinkCategory, ReferenceLinkInfo, ReferenceLinkInput } from './types'
import { inferReferenceLinkCategory } from './referenceLinkCategory'

const STORE_NAME = 'enlaces-kono.json'
const LIMIT = 2_000_000
type Saved = Omit<ReferenceLinkInfo, 'source' | 'category'> & { category?: ReferenceLinkInput['category'] }
type Store = { version: 1; links: Saved[] }

function statMaybe(file: string): fs.Stats | undefined {
  try { return fs.lstatSync(file) } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw e
  }
}

// Only client folders or real project folders at the established workspace positions are valid.
// Reject symlinks/junctions at every level beneath the configured root.
export function referenceDirectory(root: string, target: string, create = false): string | undefined {
  if (typeof target !== 'string' || !path.isAbsolute(target) || /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(target)) {
    throw new Error('Ruta de referencias no válida.')
  }
  const base = path.resolve(root)
  const relative = path.relative(base, path.resolve(target))
  const parts = relative.split(path.sep)
  const normal = (part: string) => part.toLowerCase()
  const motionScope = parts.length === 5 && normal(parts[1]) === 'motion graphics' &&
    normal(parts[2]) === 'referencias motion' && ['videos', 'motions'].includes(normal(parts[3])) &&
    !parts[4].startsWith('.')
  const valid = motionScope || parts.length === 1 ||
    (parts.length === 2 && normal(parts[1]) === 'motion graphics') ||
    (parts.length === 3 && ['videos','hechos'].includes(normal(parts[1])) && !parts[2].startsWith('.')) ||
    (parts.length === 4 && normal(parts[1]) === 'hechos' && normal(parts[2]) === '.proyectos_archivados' && !parts[3].startsWith('.'))
  if (!relative || path.isAbsolute(relative) || parts[0] === '..' || parts[0].startsWith('.') || !valid) {
    throw new Error('Las referencias deben pertenecer a un cliente o proyecto del espacio de trabajo.')
  }
  let dir = base
  for (const part of parts) {
    dir = path.join(dir, part)
    const stat = statMaybe(dir)
    if (!stat?.isDirectory() || stat.isSymbolicLink()) throw new Error('La carpeta no existe o es un enlace simbólico.')
  }
  const refs = motionScope ? dir : path.join(dir, 'Referencias')
  let stat = statMaybe(refs)
  if (!stat && create) {
    fs.mkdirSync(refs)
    stat = statMaybe(refs)
  }
  if (!stat) return undefined
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('La carpeta Referencias no es segura.')
  const actualRoot = fs.realpathSync(base)
  const actual = path.relative(actualRoot, fs.realpathSync(refs))
  if (!actual || actual === '..' || actual.startsWith('..' + path.sep) || path.isAbsolute(actual)) {
    throw new Error('La carpeta Referencias está fuera del espacio de trabajo.')
  }
  return refs
}

export function normalizeReferenceUrl(input: unknown): string {
  if (typeof input !== 'string') throw new Error('Introduce un enlace HTTPS válido.')
  const value = input.trim()
  if (value.length > 8192 || !/^https:\/\/[^/\\\s]/i.test(value) || /[\u0000-\u001f\u007f\\]/.test(value)) {
    throw new Error('Introduce un enlace HTTPS válido.')
  }
  let url: URL
  try { url = new URL(value) } catch { throw new Error('Introduce un enlace HTTPS válido.') }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) {
    throw new Error('Usa HTTPS y evita credenciales en el enlace.')
  }
  return url.href
}

function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string' || value.length > max) throw new Error('El texto de la referencia no es válido o es demasiado largo.')
  return value.trim()
}

function checkedFile(file: string, max: number): fs.Stats | undefined {
  const stat = statMaybe(file)
  if (!stat) return undefined
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink > 1 || stat.size > max) {
    throw new Error('El archivo de referencias no es seguro o supera el tamaño permitido.')
  }
  return stat
}

function readStore(dir: string): Store {
  const file = path.join(dir, STORE_NAME)
  if (!checkedFile(file, LIMIT)) return { version: 1, links: [] }
  // An existing malformed or unrelated file must never be replaced.
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Store
  if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.links) || parsed.links.length > 5000) {
    throw new Error('El archivo de enlaces existente no tiene un formato compatible; no se ha modificado.')
  }
  const ids = new Set<string>()
  const urls = new Set<string>()
  const links = parsed.links.map(row => {
    if (!row || typeof row.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(row.id) ||
        typeof row.createdAt !== 'number' || !Number.isFinite(row.createdAt)) throw new Error('Metadatos de referencia no válidos.')
    const url = normalizeReferenceUrl(row.url)
    if (ids.has(row.id) || urls.has(url)) throw new Error('Metadatos de referencia duplicados.')
    ids.add(row.id); urls.add(url)
    return { ...row, url, title: cleanText(row.title, 240), note: cleanText(row.note, 4000) }
  })
  return { ...parsed, links }
}

function writeStore(dir: string, data: Store): void {
  const file = path.join(dir, STORE_NAME)
  const content = JSON.stringify(data, null, 2) + '\n'
  if (Buffer.byteLength(content) > LIMIT || data.links.length > 5000) throw new Error('Se ha alcanzado el límite de referencias.')
  // Refuse to replace an unexpected file, including an invalid JSON file or symlink.
  readStore(dir)
  const temp = path.join(dir, '.enlaces-kono-' + randomUUID() + '.tmp')
  try {
    fs.writeFileSync(temp, content, { encoding: 'utf8', flag: 'wx' })
    fs.renameSync(temp, file)
  } finally {
    fs.rmSync(temp, { force: true })
  }
}

// Windows Internet Shortcut files are imported as read-only cards, not executed.
function shortcuts(dir: string): ReferenceLinkInfo[] {
  const links: ReferenceLinkInfo[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || path.extname(entry.name).toLowerCase() !== '.url') continue
    const file = path.join(dir, entry.name)
    try {
      const stat = checkedFile(file, 64 * 1024)
      if (!stat) continue
      const bytes = fs.readFileSync(file)
      const content = bytes[0] === 255 && bytes[1] === 254
        ? bytes.subarray(2).toString('utf16le')
        : bytes.toString('utf8').replace(/^\uFEFF/, '')
      let inSection = false
      let raw: string | undefined
      for (const line of content.split(/\r?\n/)) {
        const section = /^\s*\[([^\]]+)\]\s*$/.exec(line)
        if (section) { inSection = section[1].toLowerCase() === 'internetshortcut'; continue }
        if (inSection && /^\s*url\s*=/i.test(line)) { raw = line.slice(line.indexOf('=') + 1); break }
      }
      const url = normalizeReferenceUrl(raw)
      links.push({ id: 'shortcut:' + entry.name, url, title: path.basename(entry.name, path.extname(entry.name)), note: '', createdAt: stat.mtimeMs, source: 'shortcut', category: inferReferenceLinkCategory(url) })
    } catch { /* Invalid, unsafe or non-HTTPS shortcuts are ignored without touching them. */ }
  }
  return links
}

function linkInfo(row: Saved): ReferenceLinkInfo {
  const inferred = inferReferenceLinkCategory(row.url)
  const manual = row.category === 'download' || row.category === 'video' ? row.category : 'unclassified'
  return { ...row, source: 'metadata', category: inferred === 'unclassified' ? manual : inferred }
}

function checkCategory(url: string, category: unknown): asserts category is ReferenceLinkInput['category'] {
  if (category === undefined) return
  if (category !== 'video' && category !== 'download') throw new Error('Selecciona una categoría de enlace válida.')
  const inferred = inferReferenceLinkCategory(url)
  if (inferred === 'download' && category === 'video') throw new Error('Guarda este enlace en Enlaces de descarga.')
  if (inferred === 'video' && category === 'download') throw new Error('Guarda este enlace en Referencias audiovisuales.')
}

export function listReferenceLinks(root: string, target: string): ReferenceLinkInfo[] {
  const dir = referenceDirectory(root, target)
  if (!dir) return []
  const stored = readStore(dir).links.map(linkInfo)
  const seen = new Set(stored.map(row => row.url))
  for (const shortcut of shortcuts(dir)) {
    if (!seen.has(shortcut.url)) { stored.push(shortcut); seen.add(shortcut.url) }
  }
  return stored.sort((a,b) => b.createdAt - a.createdAt)
}

export function addReferenceLink(root: string, target: string, input: ReferenceLinkInput): ReferenceLinkInfo {
  const url = normalizeReferenceUrl(input?.url)
  const title = cleanText(input?.title ?? '', 240)
  const note = cleanText(input?.note ?? '', 4000)
  const category = input?.category
  checkCategory(url, category)
  const dir = referenceDirectory(root, target, true)!
  const data = readStore(dir)
  if (data.links.some(row => row.url === url) || shortcuts(dir).some(row => row.url === url)) throw new Error('Este enlace ya está guardado en las referencias.')
  const entry: Saved = { id: randomUUID(), url, title, note, createdAt: Date.now(), category }
  data.links.push(entry)
  writeStore(dir, data)
  return linkInfo(entry)
}

export function categorizeReferenceLink(root: string, target: string, id: string, category: ReferenceLinkCategory): void {
  const dir = referenceDirectory(root, target)
  if (!dir) throw new Error('Enlace no encontrado.')
  const data = readStore(dir)
  const row = data.links.find(link => link.id === id)
  if (!row) throw new Error('El enlace no se puede clasificar desde Workspace.')
  if (category === 'unclassified') throw new Error('Selecciona una categoría de enlace válida.')
  checkCategory(row.url, category)
  row.category = category
  writeStore(dir, data)
}

export function removeReferenceLink(root: string, target: string, id: string): void {
  const dir = referenceDirectory(root, target)
  if (!dir) throw new Error('Referencia no encontrada.')
  const data = readStore(dir)
  const index = data.links.findIndex(row => row.id === id)
  if (index < 0) throw new Error('Solo se pueden quitar enlaces añadidos desde Workspace. Los accesos directos existentes se conservan.')
  data.links.splice(index, 1)
  writeStore(dir, data)
}
