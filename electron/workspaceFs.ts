import fs from 'fs'
import path from 'path'
import { execFile } from 'child_process'
import { createHash, randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'timers/promises'
import {
  deleteClientRecord,
  deleteProjectRecord,
  getAppSettings,
  upsertClientRecord,
  upsertProjectRecord,
} from './db'
import { referenceDirectory, listReferenceLinks } from './referenceLinks'
import { ensureMotionWorkspace, getProduction, manualAvatar } from './production'
import { probeVideo } from './ffmpeg'
import type {
  ClientInfo,
  ClientLinks,
  ClientPlatform,
  ClientSetup,
  CompletedVideoInfo,
  GlobalSummaryItem,
  ProjectInfo,
  ProjectStatus,
  ReferenceFileInfo,
  VideoFileInfo,
  VideoPublication,
  VideoTask,
  VideoTaskChange,
  VideoTaskStatus,
} from './types'

export const SUBCARPETAS_VIDEO = [
  '0.archivos',
  '1.imágenes y videos',
  '2.sonido',
  '3.música',
  '4.locución',
  '5.transcripción',
  'Referencias',
  'Renders/Sin marca de agua',
  'Renders/Con marca de agua',
]

export const ESTADOS_ARCHIVO = 'estados.json'
const VIDEO_EXTS = new Set(['.mp4', '.avi', '.mov', '.mkv'])
const MEDIA_EXTS = new Set(['.mp4', '.avi', '.mov', '.mkv', '.jpg', '.jpeg', '.png'])

export function isVideoFile(fileName: string): boolean {
  return VIDEO_EXTS.has(path.extname(fileName).toLowerCase())
}

export function isMediaFile(fileName: string): boolean {
  return MEDIA_EXTS.has(path.extname(fileName).toLowerCase())
}

export function sortNaturally(items: string[]): string[] {
  const keyFn = (s: string): [number, string] => {
    const leading = s.match(/^(\d+)/)
    if (leading) return [parseInt(leading[1], 10), s]
    const anyNum = s.match(/(\d+)/)
    if (anyNum) return [parseInt(anyNum[1], 10), s]
    return [1e9, s]
  }
  return [...items].sort((a, b) => {
    const [na, sa] = keyFn(a)
    const [nb, sb] = keyFn(b)
    if (na !== nb) return na - nb
    return sa.localeCompare(sb, 'es', { sensitivity: 'base' })
  })
}

export function getClientsRoot(): string {
  const root = getAppSettings().clientsRootPath
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true })
  }
  return root
}

function normalizeStatus(raw: unknown): ProjectStatus {
  const s = String(raw || 'Pendiente').trim()
  if (s === 'En revisión' || s === 'Revisión') return 'Revisión'
  if (s === 'Pagado') return 'Pagado'
  if (s === 'Terminado') return 'Terminado'
  return 'Pendiente'
}

export function cargarEstados(clientePath: string): Record<string, ProjectStatus> {
  const filePath = path.join(clientePath, ESTADOS_ARCHIVO)
  if (!fs.existsSync(filePath)) return {}
  try {
    const raw = fs.readFileSync(filePath, 'utf-8')
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const result: Record<string, ProjectStatus> = {}
    for (const [k, v] of Object.entries(parsed)) {
      result[k] = normalizeStatus(v)
    }
    return result
  } catch {
    return {}
  }
}

export function guardarEstados(clientePath: string, estados: Record<string, ProjectStatus>): void {
  const filePath = path.join(clientePath, ESTADOS_ARCHIVO)
  fs.writeFileSync(filePath, JSON.stringify(estados, null, 4), 'utf-8')
}

function findFirstVideoRecursive(dirPath: string): string | null {
  if (!fs.existsSync(dirPath)) return null
  const entries = fs.readdirSync(dirPath, { withFileTypes: true })
  // Check top-level files first
  for (const entry of entries) {
    if (entry.isFile() && isVideoFile(entry.name)) {
      return path.join(dirPath, entry.name)
    }
  }
  // Then check subdirectories
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const found = findFirstVideoRecursive(path.join(dirPath, entry.name))
      if (found) return found
    }
  }
  return null
}

function findFinalVideoRecursive(dirPath: string): { filePath: string; fileName: string } | null {
  if (!fs.existsSync(dirPath)) return null
  const entries = fs.readdirSync(dirPath, { withFileTypes: true })
  // Prefer top-level non-MA video first
  for (const entry of entries) {
    if (entry.isFile() && isVideoFile(entry.name) && !entry.name.includes('MA')) {
      return { filePath: path.join(dirPath, entry.name), fileName: entry.name }
    }
  }
  for (const entry of entries) {
    if (entry.isDirectory() && entry.name !== 'Referencias') {
      const found = findFinalVideoRecursive(path.join(dirPath, entry.name))
      if (found) return found
    }
  }
  return null
}

function getUniqueDestPath(destDir: string, fileName: string): string {
  let candidate = path.join(destDir, fileName)
  if (!fs.existsSync(candidate)) return candidate
  const ext = path.extname(fileName)
  const base = path.basename(fileName, ext)
  let counter = 1
  while (fs.existsSync(candidate)) {
    candidate = path.join(destDir, `${base}_${counter}${ext}`)
    counter++
  }
  return candidate
}

async function moveSafe(src: string, dest: string): Promise<void> {
  try {
    fs.renameSync(src, dest)
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code
    if (code === 'EXDEV') {
      fs.cpSync(src, dest, { recursive: true })
      await removePathSafe(src)
    } else {
      throw err
    }
  }
}

async function removePathSafe(targetPath: string): Promise<void> {
  try {
    await fs.promises.rm(targetPath, { recursive: true, force: true, maxRetries: 6, retryDelay: 200 })
  } catch (error) {
    throw new Error(`No se pudo eliminar «${path.basename(targetPath)}». ${fileOperationDetail(error)}`)
  }
}

function fileOperationDetail(error: unknown): string {
  const { code, message } = error as NodeJS.ErrnoException
  if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES') {
    return `Windows bloquea el acceso (${code}). Cierra los programas que estén usando sus archivos y vuelve a intentarlo.`
  }
  return message
}

function workspaceItemPath(parent: string, name: string): string {
  const target = path.resolve(parent, name)
  if (name !== path.basename(name) || path.dirname(target) !== path.resolve(parent) || name.includes(':')) {
    throw new Error('La ruta seleccionada no es válida.')
  }
  return target
}

export function pinQuickAccessWindows(folderPath: string): void {
  if (process.platform !== 'win32') return
  const absPath = path.resolve(folderPath).replace(/'/g, "''")
  const psScript = `
    $Path = '${absPath}'
    $shell = New-Object -ComObject shell.application
    $folder = $shell.Namespace((Split-Path $Path))
    $item = $folder.ParseName((Split-Path $Path -Leaf))
    if ($item) {
      try { $item.InvokeVerb('pintar en acceso rápido') } catch {
        try { $item.InvokeVerb('Pin to Quick access') } catch {}
      }
    }
  `
  execFile(
    'powershell.exe',
    ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', psScript],
    { windowsHide: true },
    () => {
      // Best-effort Windows Quick Access pinning; ignore errors silently
    }
  )
}

export function listClients(): ClientInfo[] {
  const root = getClientsRoot()
  const entries = fs
    .readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .map((d) => d.name)

  const sorted = sortNaturally(entries)
  const clients: ClientInfo[] = []

  for (const folderName of sorted) {
    const clientPath = path.join(root, folderName)
    const match = folderName.match(/^(\d+)\.(.*)$/)
    const numberPrefix = match ? parseInt(match[1], 10) : null
    const displayName = match ? match[2].trim() || folderName : folderName

    const videosDir = path.join(clientPath, 'Videos')
    const hechosDir = path.join(clientPath, 'Hechos')
    const notesPath = path.join(clientPath, 'notas.txt')

    const pendingCount = fs.existsSync(videosDir)
      ? fs.readdirSync(videosDir, { withFileTypes: true }).filter((d) => d.isDirectory()).length
      : 0

    let completedCount = 0
    if (fs.existsSync(hechosDir)) {
      completedCount += fs
        .readdirSync(hechosDir, { withFileTypes: true })
        .filter((d) => d.isFile() && isVideoFile(d.name)).length
      const archivedDir = path.join(hechosDir, '.proyectos_archivados')
      if (fs.existsSync(archivedDir)) {
        completedCount += fs
          .readdirSync(archivedDir, { withFileTypes: true })
          .filter((d) => d.isDirectory()).length
      }
    }

    let referencesCount = 0
    try {
      const safeRefDir = referenceDirectory(root, clientPath)
      if (safeRefDir) referencesCount = fs.readdirSync(safeRefDir, { withFileTypes: true }).filter(d => d.isFile() && isMediaFile(d.name)).length
      referencesCount += listReferenceLinks(root, clientPath).length
    } catch { /* Invalid metadata is reported in the reference panel. */ }

    let notesContent = ''
    let hasNotes = false
    if (fs.existsSync(notesPath)) {
      try {
        notesContent = fs.readFileSync(notesPath, 'utf-8')
        hasNotes = notesContent.trim().length > 0
      } catch {
        hasNotes = false
      }
    }

    // Safe sync to SQLite without touching disk files
    upsertClientRecord(folderName, displayName, notesContent)

    clients.push({
      folderName,
      displayName,
      numberPrefix,
      path: clientPath,
      pendingCount,
      completedCount,
      referencesCount,
      hasNotes,
      avatarUrl: (() => { try { return manualAvatar(clientPath) || readClientAvatar(clientPath) } catch { return readClientAvatar(clientPath) } })(),
    })
  }

  return clients
}

export function createClient(name: string, setup?: ClientSetup): ClientInfo {
  const cleanName = name.trim()
  if (!cleanName) throw new Error('El nombre del cliente no puede estar vacío.')
  validateOrderName(cleanName)
  const links = setup ? cleanClientLinks(setup.links) : null
  const order = setup?.order
  const firstTitle = order?.type === 'single' ? order.title.trim() || 'Primer vídeo' : ''
  if (firstTitle) validateOrderName(firstTitle)
  if (order?.type === 'pack' && (!Number.isInteger(order.total) || order.total < 2 || order.total > 100)) {
    throw new Error('El pack debe tener entre 2 y 100 vídeos.')
  }

  const root = getClientsRoot()
  const existing = fs
    .readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)

  const numbers = existing
    .map((c) => {
      const m = c.match(/^(\d+)\./)
      return m ? parseInt(m[1], 10) : 0
    })
    .filter((n) => n > 0)

  const nextNum = numbers.length > 0 ? Math.max(...numbers) + 1 : 1
  const folderName = `${nextNum}.${cleanName}`
  const clientPath = workspaceItemPath(root, folderName)

  fs.mkdirSync(clientPath)
  try {
    fs.mkdirSync(path.join(clientPath, 'Videos'), { recursive: true })
    fs.mkdirSync(path.join(clientPath, 'Hechos'), { recursive: true })
    fs.mkdirSync(path.join(clientPath, 'Referencias'), { recursive: true })
    fs.mkdirSync(path.join(clientPath, 'Motion Graphics'), { recursive: true })
    fs.writeFileSync(path.join(clientPath, 'Motion Graphics', 'descripcion.txt'), '', 'utf-8')
    ensureMotionWorkspace(clientPath)
    fs.writeFileSync(path.join(clientPath, ESTADOS_ARCHIVO), JSON.stringify({}, null, 4), 'utf-8')
    fs.writeFileSync(path.join(clientPath, 'notas.txt'), '', 'utf-8')

    if (links) saveClientLinks(folderName, links)
    if (order?.type === 'pack') {
      saveClientPack(folderName, { total: order.total, completed: 0, paid: order.paid })
    }
    if (order?.type === 'single') {
      const project = createProject(folderName, firstTitle)
      saveProjectMeta(project.path, { youtubeTitle: firstTitle, paid: Boolean(order.paid) })
    }
    upsertClientRecord(folderName, cleanName, '')
  } catch (error) {
    fs.rmSync(clientPath, { recursive: true, force: true })
    deleteClientRecord(folderName)
    throw error
  }

  return {
    folderName,
    displayName: cleanName,
    numberPrefix: nextNum,
    path: clientPath,
    pendingCount: order?.type === 'single' ? 1 : 0,
    completedCount: 0,
    referencesCount: 0,
    hasNotes: false,
  }
}

export async function deleteClient(folderName: string): Promise<void> {
  const clientPath = workspaceItemPath(getClientsRoot(), folderName)
  await removePathSafe(clientPath)
  deleteClientRecord(folderName)
}

export async function renameClient(oldFolderName: string, newDisplayName: string): Promise<ClientInfo> {
  const cleanNew = newDisplayName.trim()
  if (!cleanNew) throw new Error('El nombre del cliente no puede estar vacío.')

  const root = getClientsRoot()
  const oldPath = workspaceItemPath(root, oldFolderName)
  if (!fs.existsSync(oldPath)) {
    throw new Error('No se encontró la carpeta del cliente.')
  }

  const match = oldFolderName.match(/^(\d+)\./)
  const prefix = match ? `${match[1]}.` : ''
  const newFolderName = `${prefix}${cleanNew}`
  const newPath = workspaceItemPath(root, newFolderName)
  if (/[<>:"/\\|?*\x00-\x1f]|\.$/.test(newFolderName) || newFolderName.startsWith('.') ||
      /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(newFolderName)) {
    throw new Error('El nuevo nombre no es válido para una carpeta de Windows.')
  }

  if (newFolderName !== oldFolderName) {
    const sameNameIgnoringCase = process.platform === 'win32' &&
      newFolderName.toLowerCase() === oldFolderName.toLowerCase()
    if (fs.existsSync(newPath) && (!sameNameIgnoringCase || fs.readdirSync(root).includes(newFolderName))) {
      throw new Error(`Ya existe una carpeta llamada "${newFolderName}".`)
    }
    for (let attempt = 0; ; attempt++) {
      try {
        fs.renameSync(oldPath, newPath)
        break
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code
        if (attempt === 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(code ?? '')) {
          throw new Error(`No se pudo renombrar «${oldFolderName}». ${fileOperationDetail(error)}`)
        }
        await delay(200 * (attempt + 1))
      }
    }
    deleteClientRecord(oldFolderName)
  }

  upsertClientRecord(newFolderName, cleanNew)
  const updated = listClients().find((c) => c.folderName === newFolderName)
  if (!updated) {
    throw new Error('No se pudo leer el cliente renombrado.')
  }
  return updated
}

export function listProjects(clientFolder: string): {
  pending: ProjectInfo[]
  completed: CompletedVideoInfo[]
} {
  const clientPath = path.join(getClientsRoot(), clientFolder)
  if (!fs.existsSync(clientPath)) {
    return { pending: [], completed: [] }
  }

  const estados = cargarEstados(clientPath)
  const videosDir = path.join(clientPath, 'Videos')
  const pending: ProjectInfo[] = []

  if (fs.existsSync(videosDir)) {
    const projectFolders = sortNaturally(
      fs
        .readdirSync(videosDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
    )

    for (const folderName of projectFolders) {
      const projPath = path.join(videosDir, folderName)
      const status = estados[folderName] || 'Pendiente'
      const topFiles = fs
        .readdirSync(projPath, { withFileTypes: true })
        .filter((d) => d.isFile() && isVideoFile(d.name))
        .map((d) => d.name)

      let hasWatermarkVideo = topFiles.some((f) => f.includes('MA'))
      let hasFinalVideo = topFiles.some((f) => !f.includes('MA'))
      const sinMaDir = path.join(projPath, 'Renders', 'Sin marca de agua')
      const conMaDir = path.join(projPath, 'Renders', 'Con marca de agua')
      const renderCount = (dir: string) => fs.existsSync(dir) ? fs.readdirSync(dir,{withFileTypes:true}).filter(d => d.isFile() && isVideoFile(d.name)).length : 0
      const cleanRenders = renderCount(sinMaDir)
      const watermarkRenders = renderCount(conMaDir)
      hasFinalVideo ||= cleanRenders > 0
      hasWatermarkVideo ||= watermarkRenders > 0
      const firstInDir = (dir: string): string | null => {
        if (!fs.existsSync(dir)) return null
        const f = sortNaturally(
          fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isFile() && isVideoFile(d.name)).map((d) => d.name)
        )[0]
        return f ? path.join(dir, f) : null
      }

      const previewVideoPath =
        firstInDir(sinMaDir) ||
        firstInDir(conMaDir) ||
        (topFiles[0] ? path.join(projPath, topFiles[0]) : null) ||
        findFirstVideoRecursive(projPath)
      const meta = getProjectMeta(projPath)

      let updatedAt = Date.now()
      try {
        updatedAt = fs.statSync(projPath).mtimeMs
      } catch {
        // ignore
      }

      upsertProjectRecord(clientFolder, folderName, status, false)

      pending.push({
        folderName,
        displayName: folderName,
        clientFolder,
        path: projPath,
        status,
        archived: false,
        videoCount: topFiles.length + cleanRenders + watermarkRenders,
        hasWatermarkVideo,
        hasFinalVideo,
        previewVideoPath,
        customThumbnailPath: meta.thumbnailPath,
        paid: Boolean(meta.paid || status === 'Pagado'),
        details: getProduction(projPath, status, Boolean(meta.paid)),
        updatedAt,
      })
    }
  }

  // Completed items: loose video files in Hechos/ AND archived project folders in Hechos/.proyectos_archivados/ (or Hechos/<folder>)
  const hechosDir = path.join(clientPath, 'Hechos')
  const completed: CompletedVideoInfo[] = []
  const archivedPublications = new Map<string, ProjectMeta>()

  if (fs.existsSync(hechosDir)) {
    const entries = fs.readdirSync(hechosDir, { withFileTypes: true })
    const fileNames = sortNaturally(entries.filter((e) => e.isFile() && isVideoFile(e.name)).map((e) => e.name))

    for (const f of fileNames) {
      const fPath = path.join(hechosDir, f)
      const stat = fs.statSync(fPath)
      completed.push({
        type: 'file',
        name: f,
        path: fPath,
        sizeBytes: stat.size,
        modifiedAt: stat.mtimeMs,
        publication: getLooseVideoPublication(fPath),
      })
    }

    // Legacy direct folders inside Hechos/ (excluding .proyectos_archivados)
    const directDirs = sortNaturally(
      entries.filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name)
    )
    for (const dirName of directDirs) {
      const dirPath = path.join(hechosDir, dirName)
      const stat = fs.statSync(dirPath)
      const videoCount = fs
        .readdirSync(dirPath, { withFileTypes: true })
        .filter((d) => d.isFile() && isVideoFile(d.name)).length
      upsertProjectRecord(clientFolder, dirName, 'Terminado', true)
      const meta = getProjectMeta(dirPath)
      completed.push({
        type: 'archived-project',
        name: dirName,
        path: dirPath,
        modifiedAt: stat.mtimeMs,
        videoCount,
        paid: meta.paid,
        publication: meta,
      })
    }

    // Standard archived projects in Hechos/.proyectos_archivados/
    const archivedDir = path.join(hechosDir, '.proyectos_archivados')
    if (fs.existsSync(archivedDir)) {
      const archivedFolders = sortNaturally(
        fs
          .readdirSync(archivedDir, { withFileTypes: true })
          .filter((e) => e.isDirectory())
          .map((e) => e.name)
      )
      for (const dirName of archivedFolders) {
        const dirPath = path.join(archivedDir, dirName)
        try {
          const stat = fs.statSync(dirPath)
          const videoCount = fs
            .readdirSync(dirPath, { withFileTypes: true })
            .filter((d) => d.isFile() && isVideoFile(d.name)).length
          upsertProjectRecord(clientFolder, dirName, 'Terminado', true)
          const meta = getProjectMeta(dirPath)
          if (meta.completedVideoName) archivedPublications.set(meta.completedVideoName, meta)
          completed.push({
            type: 'archived-project',
            name: dirName,
            path: dirPath,
            modifiedAt: stat.mtimeMs,
            videoCount,
            paid: meta.paid,
            publication: meta,
          })
        } catch {
          // Skip folders locked or in transition
        }
      }
    }
  }

  for (const item of completed) {
    if (item.type !== 'file') continue
    const archived = archivedPublications.get(item.name)
    if (archived) item.publication = archived
  }
  return { pending, completed }
}

export function createProject(clientFolder: string, projectName: string): ProjectInfo {
  const cleanName = projectName.trim()
  if (!cleanName) throw new Error('El nombre del proyecto no puede estar vacío.')

  const clientPath = path.join(getClientsRoot(), clientFolder)
  const videosDir = path.join(clientPath, 'Videos')
  if (!fs.existsSync(videosDir)) {
    fs.mkdirSync(videosDir, { recursive: true })
  }

  const existingDirs = fs
    .readdirSync(videosDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)

  const baseClientName = clientFolder.includes('.') ? clientFolder.split('.', 2)[1] : clientFolder
  let num = existingDirs.length + 1
  let folderName = `${String(num).padStart(2, '0')}.${baseClientName}-${cleanName}`

  while (fs.existsSync(path.join(videosDir, folderName))) {
    num++
    folderName = `${String(num).padStart(2, '0')}.${baseClientName}-${cleanName}`
  }

  const projectPath = path.join(videosDir, folderName)
  fs.mkdirSync(projectPath, { recursive: true })

  for (const sub of SUBCARPETAS_VIDEO) {
    fs.mkdirSync(path.join(projectPath, sub), { recursive: true })
  }

  const estados = cargarEstados(clientPath)
  estados[folderName] = 'Pendiente'
  guardarEstados(clientPath, estados)
  upsertProjectRecord(clientFolder, folderName, 'Pendiente', false)

  pinQuickAccessWindows(projectPath)

  return {
    folderName,
    displayName: folderName,
    clientFolder,
    path: projectPath,
    status: 'Pendiente',
    archived: false,
    videoCount: 0,
    hasWatermarkVideo: false,
    hasFinalVideo: false,
    previewVideoPath: null,
    updatedAt: Date.now(),
  }
}

export function importCompletedVideos(clientFolder: string, filePaths: string[]): number {
  const clientPath = path.join(getClientsRoot(), clientFolder)
  const hechosDir = path.join(clientPath, 'Hechos')
  if (!fs.existsSync(hechosDir)) {
    fs.mkdirSync(hechosDir, { recursive: true })
  }

  const looseFiles = fs
    .readdirSync(hechosDir, { withFileTypes: true })
    .filter((d) => d.isFile() && isVideoFile(d.name))
  let numero = looseFiles.length + 1
  let imported = 0

  for (const src of filePaths) {
    if (!fs.existsSync(src)) continue
    const baseName = path.basename(src)
    const dest = getUniqueDestPath(hechosDir, `${numero}.${baseName}`)
    fs.copyFileSync(src, dest)
    numero++
    imported++
  }

  return imported
}

export async function setProjectStatus(
  clientFolder: string,
  projectFolder: string,
  newStatus: ProjectStatus
): Promise<{ movedToCompleted: boolean }> {
  const clientPath = path.join(getClientsRoot(), clientFolder)
  if (newStatus === 'Terminado') {
    await moveProjectToCompleted(clientFolder, projectFolder)
    return { movedToCompleted: true }
  }

  const estados = cargarEstados(clientPath)
  estados[projectFolder] = newStatus
  guardarEstados(clientPath, estados)
  upsertProjectRecord(clientFolder, projectFolder, newStatus, false)
  return { movedToCompleted: false }
}

export async function moveProjectToCompleted(clientFolder: string, projectFolder: string): Promise<void> {
  const clientPath = path.join(getClientsRoot(), clientFolder)
  const projectPath = path.join(clientPath, 'Videos', projectFolder)
  const hechosDir = path.join(clientPath, 'Hechos')

  if (!fs.existsSync(projectPath)) {
    throw new Error(`No se encontró la carpeta del proyecto "${projectFolder}".`)
  }
  if (!fs.existsSync(hechosDir)) {
    fs.mkdirSync(hechosDir, { recursive: true })
  }

  const finalVideo = findFinalVideoRecursive(projectPath)
  let completedVideoName: string | undefined
  if (finalVideo) {
    // 1. Move final video to Hechos/ safely without overwriting
    const destVideoPath = getUniqueDestPath(hechosDir, finalVideo.fileName)
    await moveSafe(finalVideo.filePath, destVideoPath)
    completedVideoName = path.basename(destVideoPath)
  }

  // 2. Archive the project folder into Hechos/.proyectos_archivados/
  const archivedRoot = path.join(hechosDir, '.proyectos_archivados')
  if (!fs.existsSync(archivedRoot)) {
    fs.mkdirSync(archivedRoot, { recursive: true })
  }
  const destProjectPath = getUniqueDestPath(archivedRoot, projectFolder)
  await moveSafe(projectPath, destProjectPath)
  if (completedVideoName || getProjectMeta(destProjectPath).completedVideoName) {
    saveProjectMeta(destProjectPath, { completedVideoName: completedVideoName ?? null })
  }

  // 3. Update estados.json and SQLite
  const estados = cargarEstados(clientPath)
  estados[projectFolder] = 'Terminado'
  guardarEstados(clientPath, estados)
  upsertProjectRecord(clientFolder, projectFolder, 'Terminado', true)
}

export async function restoreProjectToPending(clientFolder: string, projectFolder: string): Promise<void> {
  const clientPath = path.join(getClientsRoot(), clientFolder)
  const videosDir = path.join(clientPath, 'Videos')
  const hechosDir = path.join(clientPath, 'Hechos')
  const archivedPath = path.join(hechosDir, '.proyectos_archivados', projectFolder)
  const legacyPath = path.join(hechosDir, projectFolder)

  const sourcePath = fs.existsSync(archivedPath)
    ? archivedPath
    : fs.existsSync(legacyPath)
      ? legacyPath
      : null

  if (!sourcePath) {
    throw new Error(`No se encontró el proyecto archivado "${projectFolder}".`)
  }

  if (!fs.existsSync(videosDir)) {
    fs.mkdirSync(videosDir, { recursive: true })
  }

  const destPath = getUniqueDestPath(videosDir, projectFolder)
  await moveSafe(sourcePath, destPath)

  const destName = path.basename(destPath)
  const estados = cargarEstados(clientPath)
  estados[destName] = 'Pendiente'
  if (destName !== projectFolder && projectFolder in estados) {
    delete estados[projectFolder]
  }
  guardarEstados(clientPath, estados)
  upsertProjectRecord(clientFolder, destName, 'Pendiente', false)
}

export async function deleteProject(clientFolder: string, projectFolder: string): Promise<void> {
  const clientPath = workspaceItemPath(getClientsRoot(), clientFolder)
  await removePathSafe(workspaceItemPath(path.join(clientPath, 'Videos'), projectFolder))
  const estados = cargarEstados(clientPath)
  if (projectFolder in estados) {
    delete estados[projectFolder]
    guardarEstados(clientPath, estados)
  }
  deleteProjectRecord(clientFolder, projectFolder)
}

export async function deleteCompletedItem(
  clientFolder: string,
  itemPath: string,
  itemName: string
): Promise<void> {
  const clientPath = workspaceItemPath(getClientsRoot(), clientFolder)
  const completedDir = path.join(clientPath, 'Hechos')
  const item = path.resolve(itemPath)
  if (item !== workspaceItemPath(completedDir, itemName) &&
      item !== workspaceItemPath(path.join(completedDir, '.proyectos_archivados'), itemName)) {
    throw new Error('La ruta del elemento terminado no es válida.')
  }
  const isLooseVideo = path.dirname(item) === completedDir && fs.lstatSync(item).isFile() && isVideoFile(itemName)
  await removePathSafe(item)
  if (isLooseVideo) {
    const linked = findCompletedArchive(completedDir, itemName)
    if (linked) saveProjectMeta(linked, { completedVideoName: null })
    const publication = looseVideoPublicationPath(item)
    if (fs.existsSync(publication)) await removePathSafe(publication)
  }
  const estados = cargarEstados(clientPath)
  if (itemName in estados) {
    delete estados[itemName]
    guardarEstados(clientPath, estados)
  }
  deleteProjectRecord(clientFolder, itemName)
}

export async function listProjectVideos(projectPath: string): Promise<{
  normal: VideoFileInfo[]
  watermark: VideoFileInfo[]
}> {
  if (!fs.existsSync(projectPath)) {
    return { normal: [], watermark: [] }
  }

  const normal: VideoFileInfo[] = []
  const watermark: VideoFileInfo[] = []
  const seen = new Set<string>()

  const addVideo = async (filePath: string, forceWatermark?: boolean) => {
    if (seen.has(filePath)) return
    seen.add(filePath)
    const fileName = path.basename(filePath)
    const stat = fs.statSync(filePath)
    const isWatermark = forceWatermark !== undefined ? forceWatermark : fileName.includes('MA')
    const meta = await probeVideo(filePath)
    const info: VideoFileInfo = {
      fileName,
      filePath,
      isWatermark,
      sizeBytes: stat.size,
      modifiedAt: stat.mtimeMs,
      durationSeconds: meta.durationSeconds,
      resolution: meta.resolution,
      fps: meta.fps,
    }
    if (isWatermark) {
      watermark.push(info)
    } else {
      normal.push(info)
    }
  }

  const scanDir = async (dir: string, forceWatermark?: boolean) => {
    if (!fs.existsSync(dir)) return
    const files = sortNaturally(
      fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((d) => d.isFile() && isVideoFile(d.name))
        .map((d) => d.name)
    )
    for (const fileName of files) {
      await addVideo(path.join(dir, fileName), forceWatermark)
    }
  }

  await scanDir(path.join(projectPath, 'Renders', 'Sin marca de agua'), false)
  await scanDir(path.join(projectPath, 'Renders', 'Con marca de agua'), true)
  await scanDir(projectPath)

  return { normal, watermark }
}

export async function listSourceVideos(projectPath: string): Promise<VideoFileInfo[]> {
  const sources: VideoFileInfo[] = []
  async function visit(dir: string): Promise<void> {
    if (!fs.statSync(dir,{throwIfNoEntry:false})?.isDirectory() || fs.lstatSync(dir).isSymbolicLink()) return
    for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
      const filePath = path.join(dir,entry.name)
      if (entry.isDirectory()) await visit(filePath)
      else if (entry.isFile() && isMotionGraphicsVideo(entry.name)) {
        const stat = fs.statSync(filePath)
        sources.push({fileName:entry.name,filePath,isWatermark:false,sizeBytes:stat.size,modifiedAt:stat.mtimeMs,...await probeVideo(filePath)})
      }
    }
  }
  for (const dir of ['0.archivos','1.imágenes y videos']) await visit(path.join(projectPath,dir))
  return sources
}

export function listReferences(targetDir: string): ReferenceFileInfo[] {
  const refDir = referenceDirectory(getClientsRoot(), targetDir)
  if (!refDir) return []

  const files = fs
    .readdirSync(refDir, { withFileTypes: true })
    .filter((d) => d.isFile() && isMediaFile(d.name))
    .map((d) => {
      const filePath = path.join(refDir, d.name)
      const stat = fs.statSync(filePath)
      return {
        fileName: d.name,
        filePath,
        isVideo: isVideoFile(d.name),
        sizeBytes: stat.size,
        modifiedAt: stat.mtimeMs,
      }
    })

  // Sort by most recently modified first (matching ReferenciasProyectoDialog)
  return files.sort((a, b) => b.modifiedAt - a.modifiedAt)
}

export function addReferences(targetDir: string, sourcePaths: string[]): number {
  const refDir = referenceDirectory(getClientsRoot(), targetDir, true)!

  let added = 0
  for (const src of sourcePaths) {
    if (!fs.statSync(src, { throwIfNoEntry: false })?.isFile() || !isMediaFile(src)) continue
    const fileName = path.basename(src)
    const dest = getUniqueDestPath(refDir, fileName)
    fs.copyFileSync(src, dest, fs.constants.COPYFILE_EXCL)
    added++
  }
  return added
}

export function deleteReference(filePath: string): void {
  if (!path.isAbsolute(filePath) || path.basename(path.dirname(filePath)).toLowerCase() !== 'referencias' || !isMediaFile(filePath)) throw new Error('Referencia no válida.')
  const dir = referenceDirectory(getClientsRoot(), path.dirname(path.dirname(filePath)))
  if (!dir || path.relative(dir, path.resolve(filePath)) !== path.basename(filePath)) throw new Error('Referencia fuera del espacio de trabajo.')
  const stat = fs.lstatSync(filePath, { throwIfNoEntry: false })
  if (stat?.isFile() && !stat.isSymbolicLink()) fs.unlinkSync(filePath)
}

export function getClientNotes(clientFolder: string): string {
  const notesPath = path.join(getClientsRoot(), clientFolder, 'notas.txt')
  if (!fs.existsSync(notesPath)) return ''
  return fs.readFileSync(notesPath, 'utf-8')
}

export function saveClientNotes(clientFolder: string, content: string): void {
  const clientPath = path.join(getClientsRoot(), clientFolder)
  if (!fs.existsSync(clientPath)) return
  const notesPath = path.join(clientPath, 'notas.txt')
  fs.writeFileSync(notesPath, content, 'utf-8')
  const displayName = clientFolder.includes('.') ? clientFolder.split('.', 2)[1] : clientFolder
  upsertClientRecord(clientFolder, displayName, content)
}

export function getGlobalSummary(): GlobalSummaryItem[] {
  const clients = listClients()
  const items: GlobalSummaryItem[] = []

  for (const client of clients) {
    const { pending } = listProjects(client.folderName)
    for (const proj of pending) {
      if (proj.status !== 'Terminado') {
        items.push({
          clientFolder: client.folderName,
          clientDisplayName: client.displayName,
          projectFolder: proj.folderName,
          projectPath: proj.path,
          status: proj.status,
          details: proj.details,
          previewVideoPath: proj.previewVideoPath,
          customThumbnailPath: proj.customThumbnailPath ?? null,
          videoCount: proj.videoCount,
          updatedAt: proj.updatedAt,
        })
      }
    }
  }

  return items
}

function findMotionGraphicsRenders(folder: string, insideOut = false): string[] {
  const renders: string[] = []
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const entryPath = path.join(folder, entry.name)
    if (entry.isDirectory() && entry.name !== 'node_modules' && !entry.name.startsWith('.')) {
      renders.push(...findMotionGraphicsRenders(entryPath, insideOut || entry.name.toLowerCase() === 'out'))
    } else if (insideOut && entry.isFile() && isMotionGraphicsVideo(entry.name)) {
      renders.push(entryPath)
    }
  }
  return renders
}

function isMotionGraphicsVideo(fileName: string): boolean {
  const extension = path.extname(fileName).toLowerCase()
  return VIDEO_EXTS.has(extension) || extension === '.webm' || extension === '.m4v'
}

export function getMotionGraphics(clientFolder: string): {
  folderPath: string
  description: string
  files: Array<{ fileName: string; filePath: string; sizeBytes: number }>
} {
  const clientPath = path.join(getClientsRoot(), clientFolder)
  const mgDir = path.join(clientPath, 'Motion Graphics')
  if (!fs.existsSync(mgDir)) {
    if (!fs.existsSync(clientPath)) return { folderPath: mgDir, description: '', files: [] }
    fs.mkdirSync(mgDir)
  }

  const descPath = path.join(mgDir, 'descripcion.txt')
  const description = fs.existsSync(descPath) ? fs.readFileSync(descPath, 'utf-8') : ''

  const files = findMotionGraphicsRenders(mgDir)
    .flatMap((filePath) => {
      const fileName = path.basename(filePath)
      const stat = fs.statSync(filePath, { throwIfNoEntry: false })
      if (!stat?.isFile()) return []
      return {
        fileName,
        filePath,
        sizeBytes: stat.size,
      }
    })

  return { folderPath: mgDir, description, files }
}

export function saveMotionGraphicsDescription(clientFolder: string, description: string): void {
  const clientPath = path.join(getClientsRoot(), clientFolder)
  const mgDir = path.join(clientPath, 'Motion Graphics')
  if (!fs.existsSync(mgDir)) {
    if (!fs.existsSync(clientPath)) return
    fs.mkdirSync(mgDir)
  }
  fs.writeFileSync(path.join(mgDir, 'descripcion.txt'), description, 'utf-8')
}

export interface ProjectMeta extends VideoPublication {
  paid?: boolean
  completedVideoName?: string | null
}

export function getProjectMeta(projectPath: string): ProjectMeta {
  const metaPath = path.join(projectPath, 'proyecto.json')
  if (!fs.existsSync(metaPath)) {
    return { youtubeTitle: path.basename(projectPath), thumbnailPath: null, paid: false }
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as Partial<ProjectMeta>
    let thumb: string | null = null
    if (parsed.thumbnailPath) {
      const savedPath = path.resolve(projectPath, parsed.thumbnailPath)
      const relocatedPath = path.join(projectPath, path.basename(parsed.thumbnailPath))
      if (fs.existsSync(savedPath)) thumb = savedPath
      else if (fs.existsSync(relocatedPath)) thumb = relocatedPath
    }
    return {
      youtubeTitle: parsed.youtubeTitle || path.basename(projectPath),
      thumbnailPath: thumb,
      paid: Boolean(parsed.paid),
      completedVideoName: typeof parsed.completedVideoName === 'string' ? parsed.completedVideoName : undefined,
    }
  } catch {
    return { youtubeTitle: path.basename(projectPath), thumbnailPath: null, paid: false }
  }
}

export function saveProjectMeta(projectPath: string, meta: Partial<ProjectMeta>): ProjectMeta {
  const current = getProjectMeta(projectPath)
  const updated: ProjectMeta = {
    youtubeTitle: meta.youtubeTitle !== undefined ? meta.youtubeTitle : current.youtubeTitle,
    thumbnailPath: meta.thumbnailPath !== undefined ? meta.thumbnailPath : current.thumbnailPath,
    paid: meta.paid !== undefined ? meta.paid : current.paid,
    completedVideoName: meta.completedVideoName === undefined ? current.completedVideoName : meta.completedVideoName,
  }
  const thumbnailPath = updated.thumbnailPath && path.dirname(updated.thumbnailPath) === path.resolve(projectPath)
    ? path.basename(updated.thumbnailPath)
    : updated.thumbnailPath
  fs.writeFileSync(path.join(projectPath, 'proyecto.json'), JSON.stringify({ ...updated, thumbnailPath }, null, 4), 'utf-8')
  return updated
}

function looseVideoPublicationPath(videoPath: string): string {
  const key = createHash('sha256').update(path.basename(videoPath).toLowerCase()).digest('hex')
  return path.join(path.dirname(videoPath), '.publicaciones', key)
}

function getLooseVideoPublication(videoPath: string): VideoPublication {
  const folder = looseVideoPublicationPath(videoPath)
  if (fs.existsSync(path.join(folder, 'proyecto.json'))) return getProjectMeta(folder)
  return { youtubeTitle: path.parse(videoPath).name, thumbnailPath: null }
}

function findCompletedArchive(completedDir: string, videoName: string): string | undefined {
  const archive = path.join(completedDir, '.proyectos_archivados')
  if (!fs.existsSync(archive)) return
  const entry = fs.readdirSync(archive, { withFileTypes: true }).find((folder) =>
    folder.isDirectory() && getProjectMeta(path.join(archive, folder.name)).completedVideoName === videoName)
  if (entry) return path.join(archive, entry.name)
}

export function saveCompletedPublication(
  clientFolder: string,
  itemPath: string,
  title: string,
  thumbnailSource?: string | null,
): VideoPublication {
  const destination = completedDataPath(clientFolder, itemPath)
  const youtubeTitle = title.trim()
  if (!youtubeTitle) throw new Error('Introduce un título para el vídeo.')
  fs.mkdirSync(destination, { recursive: true })

  const previous = getProjectMeta(destination).thumbnailPath
  let thumbnailPath = thumbnailSource === null ? null : previous
  if (thumbnailSource) {
    const ext = path.extname(thumbnailSource).toLowerCase()
    if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
      throw new Error('Elige una imagen JPG, PNG o WebP.')
    }
    thumbnailPath = path.join(destination, `miniatura-publicacion-${randomUUID()}${ext}`)
    fs.copyFileSync(thumbnailSource, thumbnailPath)
  }
  try {
    const saved = saveProjectMeta(destination, { youtubeTitle, thumbnailPath })
    if (previous && previous !== thumbnailPath && path.dirname(previous) === destination &&
        path.basename(previous).startsWith('miniatura-publicacion-')) {
      try { fs.rmSync(previous, { force: true }) } catch { /* The new image is already saved. */ }
    }
    return saved
  } catch (error) {
    if (thumbnailSource && thumbnailPath) {
      try { fs.rmSync(thumbnailPath, { force: true }) } catch { /* Preserve the original error. */ }
    }
    throw error
  }
}

function completedDataPath(clientFolder: string, itemPath: string): string {
  const clientPath = workspaceItemPath(getClientsRoot(), clientFolder)
  const completedDir = path.join(clientPath, 'Hechos')
  const archive = path.join(completedDir, '.proyectos_archivados')
  const item = path.resolve(itemPath)
  const name = path.basename(item)
  const parent = path.dirname(item)
  const stat = fs.lstatSync(item)
  const looseVideo = parent === completedDir && stat.isFile() && isVideoFile(name)
  const archivedProject = (parent === archive || parent === completedDir) &&
    stat.isDirectory() && !name.startsWith('.')
  if (!looseVideo && !archivedProject) throw new Error('Selecciona un vídeo terminado o un proyecto archivado.')

  if (looseVideo) {
    const linked = findCompletedArchive(completedDir, name)
    return linked ?? looseVideoPublicationPath(item)
  }
  return item
}

function videoTasksPath(clientFolder: string, itemPath: string): string {
  const root = workspaceItemPath(getClientsRoot(), clientFolder)
  const item = path.resolve(itemPath)
  const videos = path.join(root, 'Videos')
  const boardFolder = path.dirname(item) === videos && fs.lstatSync(item).isDirectory()
    ? item : completedDataPath(clientFolder, itemPath)
  return path.join(boardFolder, 'tareas.json')
}

function readVideoTasks(file: string): VideoTask[] {
  try {
    const tasks = JSON.parse(fs.readFileSync(file, 'utf-8'))
    if (!Array.isArray(tasks)) throw new Error('El archivo de tareas no tiene el formato esperado.')
    return tasks
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

export function getVideoTasks(clientFolder: string, itemPath: string): VideoTask[] {
  return readVideoTasks(videoTasksPath(clientFolder, itemPath))
}

function checkTaskStatus(status: VideoTaskStatus): VideoTaskStatus {
  if (status !== 'todo' && status !== 'doing' && status !== 'done') {
    throw new Error('El estado de la tarea no es válido.')
  }
  return status
}

export function changeVideoTask(clientFolder: string, itemPath: string, change: VideoTaskChange): VideoTask[] {
  const file = videoTasksPath(clientFolder, itemPath)
  const tasks = readVideoTasks(file)
  if (change.type === 'add' || change.type === 'edit') {
    const title = change.title.trim()
    const notes = change.notes.trim()
    if (!title || title.length > 200 || notes.length > 2000) throw new Error('Revisa el título y las notas de la tarea.')
    const task = { id: change.type === 'add' ? randomUUID() : change.id, title, notes, status: checkTaskStatus(change.status) }
    if (change.type === 'add') tasks.push(task)
    else {
      const index = tasks.findIndex(({ id }) => id === change.id)
      if (index < 0) throw new Error('La tarea ya no existe.')
      tasks[index] = task
    }
  } else {
    const index = tasks.findIndex(({ id }) => id === change.id)
    if (index < 0) throw new Error('La tarea ya no existe.')
    if (change.type === 'move') tasks[index].status = checkTaskStatus(change.status)
    else if (change.type === 'remove') tasks.splice(index, 1)
    else throw new Error('El cambio solicitado no es válido.')
  }

  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temporary = `${file}.${randomUUID()}.tmp`
  try {
    fs.writeFileSync(temporary, JSON.stringify(tasks, null, 2), 'utf-8')
    fs.renameSync(temporary, file)
  } finally {
    if (fs.existsSync(temporary)) fs.rmSync(temporary, { force: true })
  }
  return tasks
}

export interface ClientPack {
  total: number
  completed: number
  paid?: boolean
}

function validateOrderName(name: string): void {
  if (/[<>:"/\\|?*\x00-\x1f]/.test(name) || /[. ]$/.test(name)) {
    throw new Error('Usa un nombre sin caracteres especiales de carpeta ni un punto al final.')
  }
}

const clientLinkHosts = {
  youtube: new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']),
  twitch: new Set(['twitch.tv', 'www.twitch.tv', 'm.twitch.tv']),
  tiktok: new Set(['tiktok.com', 'www.tiktok.com', 'm.tiktok.com']),
  instagram: new Set(['instagram.com', 'www.instagram.com', 'm.instagram.com']),
}
const platformLabels = { youtube: 'YouTube', twitch: 'Twitch', tiktok: 'TikTok', instagram: 'Instagram' }
const clientPlatforms = Object.keys(clientLinkHosts) as ClientPlatform[]
const socialProfilePath = {
  youtube: /^\/(?:@[^/]+|(?:channel|c|user)\/[^/]+)(?=\/|$)/,
  twitch: /^\/[a-z\d_]+\/?$/i,
  tiktok: /^\/@[a-z\d_.]+\/?$/i,
  instagram: /^\/[a-z\d_.]+\/?$/i,
}

function normalizeClientLink(platform: ClientPlatform, value: unknown): string {
  if (typeof value !== 'string') return ''
  const input = value.trim()
  if (!input) return ''

  const url = URL.parse(/^[a-z][a-z\d+.-]*:/i.test(input) ? input : `https://${input}`)
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
      url.port || !clientLinkHosts[platform].has(url.hostname) || url.pathname === '/') {
    throw new Error(`Introduce una dirección válida del canal de ${platformLabels[platform]}.`)
  }
  if ((platform === 'tiktok' || platform === 'instagram') && !socialProfilePath[platform].test(url.pathname)) {
    throw new Error(`Introduce el enlace del perfil de ${platformLabels[platform]}.`)
  }
  url.protocol = 'https:'
  return url.href
}

export function getClientLinks(clientFolder: string): ClientLinks {
  const clientPath = workspaceItemPath(getClientsRoot(), clientFolder)
  return readClientLinks(clientPath)
}

function readClientLinks(clientPath: string): ClientLinks {
  let saved: Partial<ClientLinks>
  try {
    saved = JSON.parse(fs.readFileSync(path.join(clientPath, 'enlaces.json'), 'utf-8')) ?? {}
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return cleanClientLinks({})
    throw error
  }
  return cleanClientLinks(saved)
}

export function saveClientLinks(clientFolder: string, links: ClientLinks): ClientLinks {
  const clientPath = workspaceItemPath(getClientsRoot(), clientFolder)
  const clean = cleanClientLinks(links)
  fs.writeFileSync(path.join(clientPath, 'enlaces.json'), JSON.stringify(clean, null, 2), 'utf-8')
  return clean
}

function cleanClientLinks(links: Partial<ClientLinks>): ClientLinks {
  const profiles = {
    youtube: normalizeClientLink('youtube', links.youtube),
    twitch: normalizeClientLink('twitch', links.twitch),
    tiktok: normalizeClientLink('tiktok', links.tiktok),
    instagram: normalizeClientLink('instagram', links.instagram),
  }
  const source = links.avatarSource
  const avatarSource = source === 'initials' || (source && source !== 'auto' && clientPlatforms.includes(source) && profiles[source])
    ? source : 'auto'
  return { ...profiles, avatarSource }
}

function selectedProfile(links: ClientLinks) {
  if (links.avatarSource === 'initials') return
  const platform = links.avatarSource === 'auto' ? clientPlatforms.find((key) => links[key]) : links.avatarSource
  if (platform) return { platform, channel: links[platform] }
}

function clientAvatarPath(clientPath: string, platform: ClientPlatform, channel: string): string {
  const key = createHash('sha256').update(channel).digest('hex').slice(0, 20)
  return path.join(clientPath, '.avatars', `${platform}-${key}.png`)
}

function readClientAvatar(clientPath: string): string | undefined {
  try {
    const profile = selectedProfile(readClientLinks(clientPath))
    if (!profile) return
    const file = clientAvatarPath(clientPath, profile.platform, profile.channel)
    if (fs.existsSync(file)) return `kono-media://local?path=${encodeURIComponent(file)}`
    if (profile.platform !== 'youtube') return
    const avatar = JSON.parse(fs.readFileSync(path.join(clientPath, 'avatar-youtube.json'), 'utf-8'))
    if (avatar.channel === profile.channel && typeof avatar.image === 'string') {
      const image = URL.parse(avatar.image)
      if (image?.protocol === 'https:' && !image.username && !image.password && !image.port &&
          ['yt3.googleusercontent.com', 'yt3.ggpht.com'].includes(image.hostname)) return image.href
    }
  } catch {
    // Older clients and clients without an avatar display their initials.
  }
}

export function saveClientAvatar(clientPath: string, platform: ClientPlatform, channel: string, image: Buffer): boolean {
  const current = selectedProfile(readClientLinks(clientPath))
  if (current?.platform !== platform || current.channel !== channel) return false
  const target = clientAvatarPath(clientPath, platform, channel)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, image)
  return true
}

export function getClientAvatarTarget(clientFolder: string) {
  const clientPath = workspaceItemPath(getClientsRoot(), clientFolder)
  if (readClientAvatar(clientPath)) return
  const profile = selectedProfile(readClientLinks(clientPath))
  if (!profile) return
  const { platform, channel } = profile
  const url = new URL(channel)
  const profilePath = url.pathname.match(socialProfilePath[platform])?.[0]
  if (!profilePath) return
  return { clientPath, platform, channel, profilePath }
}

export function getApprovedPackCount(clientFolder: string): number {
  const clientPath = workspaceItemPath(getClientsRoot(), clientFolder)
  const roots = [path.join(clientPath, 'Videos'), path.join(clientPath, 'Hechos'), path.join(clientPath, 'Hechos', '.proyectos_archivados')]
  let approved = 0
  for (const root of roots) {
    if (!fs.existsSync(root)) continue
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue
      const dir = path.join(root, entry.name)
      const details = getProduction(dir, 'Pendiente', false)
      if (details.packIncluded && details.approved) approved++
    }
  }
  return approved
}

export function getClientPack(clientFolder: string): ClientPack {
  const packPath = path.join(getClientsRoot(), clientFolder, 'pack.json')
  if (!fs.existsSync(packPath)) return { total: 0, completed: 0, paid: false }
  try {
    const parsed = JSON.parse(fs.readFileSync(packPath, 'utf-8')) as Partial<ClientPack>
    return {
      total: Math.max(0, Number(parsed.total) || 0),
      completed: Math.max(0, Number(parsed.completed) || 0),
      paid: Boolean(parsed.paid),
    }
  } catch {
    return { total: 0, completed: 0, paid: false }
  }
}

export function saveClientPack(clientFolder: string, pack: ClientPack): ClientPack {
  const clientPath = path.join(getClientsRoot(), clientFolder)
  if (!fs.existsSync(clientPath)) return { total: 0, completed: 0, paid: false }
  const clean: ClientPack = {
    total: Math.max(0, Math.round(pack.total)),
    completed: Math.max(0, Math.min(Math.round(pack.completed), Math.max(0, Math.round(pack.total)))),
    paid: Boolean(pack.paid),
  }
  fs.writeFileSync(path.join(clientPath, 'pack.json'), JSON.stringify(clean, null, 4), 'utf-8')
  return clean
}
