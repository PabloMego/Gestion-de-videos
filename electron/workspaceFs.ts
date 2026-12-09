import fs from 'fs'
import path from 'path'
import { execFile } from 'child_process'
import { shell } from 'electron'
import {
  deleteClientRecord,
  deleteProjectRecord,
  getAppSettings,
  upsertClientRecord,
  upsertProjectRecord,
} from './db'
import { probeVideo } from './ffmpeg'
import type {
  ClientInfo,
  CompletedVideoInfo,
  GlobalSummaryItem,
  ProjectInfo,
  ProjectStatus,
  ReferenceFileInfo,
  VideoFileInfo,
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
    if (code === 'EXDEV' || code === 'EPERM' || code === 'EBUSY' || code === 'EACCES') {
      fs.cpSync(src, dest, { recursive: true })
      await removePathSafe(src)
    } else {
      throw err
    }
  }
}

async function removePathSafe(targetPath: string): Promise<void> {
  if (!fs.existsSync(targetPath)) return
  try {
    fs.rmSync(targetPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 })
  } catch {
    await shell.trashItem(targetPath)
  }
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
    const refDir = path.join(clientPath, 'Referencias')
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

    const referencesCount = fs.existsSync(refDir)
      ? fs.readdirSync(refDir, { withFileTypes: true }).filter((d) => d.isFile() && isMediaFile(d.name)).length
      : 0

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
    })
  }

  return clients
}

export function createClient(name: string): ClientInfo {
  const cleanName = name.trim()
  if (!cleanName) throw new Error('El nombre del cliente no puede estar vacío.')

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
  const clientPath = path.join(root, folderName)

  fs.mkdirSync(clientPath, { recursive: true })
  fs.mkdirSync(path.join(clientPath, 'Videos'), { recursive: true })
  fs.mkdirSync(path.join(clientPath, 'Hechos'), { recursive: true })
  fs.mkdirSync(path.join(clientPath, 'Referencias'), { recursive: true })
  fs.mkdirSync(path.join(clientPath, 'Motion Graphics'), { recursive: true })
  fs.writeFileSync(path.join(clientPath, 'Motion Graphics', 'descripcion.txt'), '', 'utf-8')
  fs.writeFileSync(path.join(clientPath, ESTADOS_ARCHIVO), JSON.stringify({}, null, 4), 'utf-8')
  fs.writeFileSync(path.join(clientPath, 'notas.txt'), '', 'utf-8')

  upsertClientRecord(folderName, cleanName, '')

  return {
    folderName,
    displayName: cleanName,
    numberPrefix: nextNum,
    path: clientPath,
    pendingCount: 0,
    completedCount: 0,
    referencesCount: 0,
    hasNotes: false,
  }
}

export async function deleteClient(folderName: string): Promise<void> {
  const clientPath = path.join(getClientsRoot(), folderName)
  await removePathSafe(clientPath)
  deleteClientRecord(folderName)
}

export async function renameClient(oldFolderName: string, newDisplayName: string): Promise<ClientInfo> {
  const cleanNew = newDisplayName.trim()
  if (!cleanNew) throw new Error('El nombre del cliente no puede estar vacío.')

  const root = getClientsRoot()
  const oldPath = path.join(root, oldFolderName)
  if (!fs.existsSync(oldPath)) {
    throw new Error('No se encontró la carpeta del cliente.')
  }

  const match = oldFolderName.match(/^(\d+)\./)
  const prefix = match ? `${match[1]}.` : ''
  const newFolderName = `${prefix}${cleanNew}`
  const newPath = path.join(root, newFolderName)

  if (newFolderName !== oldFolderName) {
    if (fs.existsSync(newPath)) {
      throw new Error(`Ya existe una carpeta llamada "${newFolderName}".`)
    }
    await moveSafe(oldPath, newPath)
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

      const hasWatermarkVideo = topFiles.some((f) => f.includes('MA'))
      const hasFinalVideo = topFiles.some((f) => !f.includes('MA'))
      const sinMaDir = path.join(projPath, 'Renders', 'Sin marca de agua')
      const conMaDir = path.join(projPath, 'Renders', 'Con marca de agua')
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
        videoCount: topFiles.length,
        hasWatermarkVideo,
        hasFinalVideo,
        previewVideoPath,
        customThumbnailPath: meta.thumbnailPath,
        paid: meta.paid ?? status === 'Pagado',
        updatedAt,
      })
    }
  }

  // Completed items: loose video files in Hechos/ AND archived project folders in Hechos/.proyectos_archivados/ (or Hechos/<folder>)
  const hechosDir = path.join(clientPath, 'Hechos')
  const completed: CompletedVideoInfo[] = []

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
      })
    }

    // Legacy direct folders inside Hechos/ (excluding .proyectos_archivados)
    const directDirs = sortNaturally(
      entries.filter((e) => e.isDirectory() && e.name !== '.proyectos_archivados').map((e) => e.name)
    )
    for (const dirName of directDirs) {
      const dirPath = path.join(hechosDir, dirName)
      const stat = fs.statSync(dirPath)
      const videoCount = fs
        .readdirSync(dirPath, { withFileTypes: true })
        .filter((d) => d.isFile() && isVideoFile(d.name)).length
      upsertProjectRecord(clientFolder, dirName, 'Terminado', true)
      completed.push({
        type: 'archived-project',
        name: dirName,
        path: dirPath,
        modifiedAt: stat.mtimeMs,
        videoCount,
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
          completed.push({
            type: 'archived-project',
            name: dirName,
            path: dirPath,
            modifiedAt: stat.mtimeMs,
            videoCount,
          })
        } catch {
          // Skip folders locked or in transition
        }
      }
    }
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
  if (finalVideo) {
    // 1. Move final video to Hechos/ safely without overwriting
    const destVideoPath = getUniqueDestPath(hechosDir, finalVideo.fileName)
    await moveSafe(finalVideo.filePath, destVideoPath)
  }

  // 2. Archive the project folder into Hechos/.proyectos_archivados/
  const archivedRoot = path.join(hechosDir, '.proyectos_archivados')
  if (!fs.existsSync(archivedRoot)) {
    fs.mkdirSync(archivedRoot, { recursive: true })
  }
  const destProjectPath = getUniqueDestPath(archivedRoot, projectFolder)
  await moveSafe(projectPath, destProjectPath)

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
  const clientPath = path.join(getClientsRoot(), clientFolder)
  const projectPath = path.join(clientPath, 'Videos', projectFolder)
  await removePathSafe(projectPath)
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
  await removePathSafe(itemPath)
  const clientPath = path.join(getClientsRoot(), clientFolder)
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

export function listReferences(targetDir: string): ReferenceFileInfo[] {
  const refDir = path.join(targetDir, 'Referencias')
  if (!fs.existsSync(refDir)) return []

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
  const refDir = path.join(targetDir, 'Referencias')
  if (!fs.existsSync(refDir)) {
    fs.mkdirSync(refDir, { recursive: true })
  }

  let added = 0
  for (const src of sourcePaths) {
    if (!fs.existsSync(src)) continue
    const fileName = path.basename(src)
    const dest = getUniqueDestPath(refDir, fileName)
    fs.copyFileSync(src, dest)
    added++
  }
  return added
}

export function deleteReference(filePath: string): void {
  if (fs.existsSync(filePath)) {
    fs.rmSync(filePath, { force: true })
  }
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

export function getMotionGraphics(clientFolder: string): {
  folderPath: string
  description: string
  files: Array<{ fileName: string; filePath: string; isVideo: boolean; isImage: boolean; sizeBytes: number }>
} {
  const clientPath = path.join(getClientsRoot(), clientFolder)
  const mgDir = path.join(clientPath, 'Motion Graphics')
  if (!fs.existsSync(mgDir)) {
    fs.mkdirSync(mgDir, { recursive: true })
  }

  const descPath = path.join(mgDir, 'descripcion.txt')
  const description = fs.existsSync(descPath) ? fs.readFileSync(descPath, 'utf-8') : ''

  const entries = fs.readdirSync(mgDir, { withFileTypes: true })
  const files = entries
    .filter((e) => e.isFile() && e.name !== 'descripcion.txt')
    .map((e) => {
      const filePath = path.join(mgDir, e.name)
      const ext = path.extname(e.name).toLowerCase()
      const stat = fs.statSync(filePath)
      return {
        fileName: e.name,
        filePath,
        isVideo: VIDEO_EXTS.has(ext),
        isImage: ext === '.jpg' || ext === '.jpeg' || ext === '.png',
        sizeBytes: stat.size,
      }
    })

  return { folderPath: mgDir, description, files }
}

export function saveMotionGraphicsDescription(clientFolder: string, description: string): void {
  const clientPath = path.join(getClientsRoot(), clientFolder)
  const mgDir = path.join(clientPath, 'Motion Graphics')
  if (!fs.existsSync(mgDir)) {
    fs.mkdirSync(mgDir, { recursive: true })
  }
  fs.writeFileSync(path.join(mgDir, 'descripcion.txt'), description, 'utf-8')
}

export interface ProjectMeta {
  youtubeTitle: string
  thumbnailPath: string | null
  paid?: boolean
}

export function getProjectMeta(projectPath: string): ProjectMeta {
  const metaPath = path.join(projectPath, 'proyecto.json')
  if (!fs.existsSync(metaPath)) {
    return { youtubeTitle: path.basename(projectPath), thumbnailPath: null, paid: false }
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as Partial<ProjectMeta>
    const thumb = parsed.thumbnailPath && fs.existsSync(parsed.thumbnailPath) ? parsed.thumbnailPath : null
    return {
      youtubeTitle: parsed.youtubeTitle || path.basename(projectPath),
      thumbnailPath: thumb,
      paid: Boolean(parsed.paid),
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
  }
  fs.writeFileSync(path.join(projectPath, 'proyecto.json'), JSON.stringify(updated, null, 4), 'utf-8')
  return updated
}

export interface ClientPack {
  total: number
  completed: number
  paid?: boolean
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
