import { app, BrowserWindow, clipboard, dialog, ipcMain, nativeImage, net, protocol, shell } from 'electron'
import path from 'path'
import fs from 'fs'
import { pathToFileURL } from 'url'
import chokidar, { FSWatcher } from 'chokidar'
import { startAppUpdates } from './appUpdates'
import { refreshClientAvatar } from './clientAvatar'
import {
  getAppSettings,
  getDb,
  saveAppSettings,
} from './db'
import { clearThumbCache, getThumbCacheStats, getVideoThumbnail, probeVideo } from './ffmpeg'
import {
  connectGoogleService,
  disconnectGoogleService,
  getGoogleAuthStatus,
  uploadToDrive,
  uploadToYouTube,
} from './googleAuth'
import {
  addReferences,
  createClient,
  changeVideoTask,
  createProject,
  deleteClient,
  deleteCompletedItem,
  deleteProject,
  deleteReference,
  getClientNotes,
  getClientLinks,
  getClientPack,
  getApprovedPackCount,
  getClientsRoot,
  getGlobalSummary,
  getMotionGraphics,
  getProjectMeta,
  getVideoTasks,
  importCompletedVideos,
  listClients,
  listProjects,
  listProjectVideos,
  listSourceVideos,
  listReferences,
  renameClient,
  restoreProjectToPending,
  saveClientNotes,
  saveClientLinks,
  saveCompletedPublication,
  saveClientPack,
  saveMotionGraphicsDescription,
  saveProjectMeta,
  setProjectStatus,
} from './workspaceFs'
import { isLocalVideo, localVideoResponse } from './localVideo'
import { createLibraryFolder, isMaterialVideo, listMaterials, materialOpenPath, materialResponse, resolveMaterial } from './materials'
import { importMaterials } from './materialImport'
import { listReferenceLinks, addReferenceLink, categorizeReferenceLink, removeReferenceLink, referenceDirectory } from './referenceLinks'
import { existingChild, getProfile, saveProfile, setProfileAvatar, getProduction, saveProduction, getManual, saveManual, listMotions, createMotion, updateMotion, reserveMotionVersion, previewMotionVersion, readMotionVersionPrompt, attachMotionReferences } from './production'
import type { ClientProfile, MaterialLocation, ProductionDetails, MotionRecord, MotionSpec, ReferenceLinkCategory, ReferenceLinkInput } from './types'
import type { AppSettings, ClientLinks, ClientSetup, ProjectStatus, VideoTaskChange } from './types'

let mainWindow: BrowserWindow | null = null
let watcher: FSWatcher | null = null
let watchDebounce: NodeJS.Timeout | null = null
let workspaceMutation = Promise.resolve()

// Register custom protocol for safe local image/video loading
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'kono-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
    },
  },
])

function startWorkspaceWatcher(): void {
  if (watcher) {
    watcher.close().catch(() => {})
    watcher = null
  }

  const root = getClientsRoot()
  watcher = chokidar.watch(root, {
    ignoreInitial: true,
    depth: 4,
    awaitWriteFinish: {
      stabilityThreshold: 300,
      pollInterval: 100,
    },
  })

  const notify = (changedPath?: string) => {
    if (changedPath && /^tareas\.json(?:\..+\.tmp)?$/.test(path.basename(changedPath))) return
    if (watchDebounce) clearTimeout(watchDebounce)
    watchDebounce = setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('workspace:changed')
      }
    }, 250)
  }

  watcher.on('add', notify)
  watcher.on('unlink', notify)
  watcher.on('addDir', notify)
  watcher.on('unlinkDir', notify)
  watcher.on('error', (error) => console.error('Error al vigilar la carpeta de clientes:', error))
  watcher.on('change', (filePath) => {
    if (['estados.json', 'notas.txt', 'enlaces.json', 'avatar-youtube.json'].includes(path.basename(filePath))) {
      notify()
    }
  })
}

function pauseWatcherWhile<T>(fn: () => Promise<T> | T): Promise<T> {
  const operation = workspaceMutation.then(async () => {
    if (watchDebounce) clearTimeout(watchDebounce)
    if (watcher) {
      const currentWatcher = watcher
      watcher = null
      await currentWatcher.close()
    }
    try {
      return await fn()
    } finally {
      if (mainWindow && !watcher) startWorkspaceWatcher()
    }
  })
  workspaceMutation = operation.then(() => {}, () => {})
  return operation
}

function getIconPath(): string | undefined {
  const candidates = [
    path.join(process.resourcesPath, 'workspace-icon.png'),
    path.join(app.getAppPath(), 'build', 'workspace-icon.png'),
  ]
  for (const c of candidates) {
    if (fs.existsSync(c)) return c
  }
  return undefined
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: isPreview ? 'Kono Workspace - Preview' : 'Kono Workspace',
    backgroundColor: '#FFF7EA',
    frame: false,
    titleBarStyle: 'hidden',
    icon: getIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  const isDev = !app.isPackaged && process.env.VITE_DEV_SERVER_URL !== 'false'
  if (isPreview) mainWindow.on('page-title-updated', (event) => event.preventDefault())
  if (isDev && process.env.NODE_ENV !== 'production') {
    mainWindow.loadURL('http://localhost:5173')
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function registerIpcHandlers(): void {
  // Clients
  ipcMain.handle('clients:list', () => listClients())
  ipcMain.handle('clients:create', (_e, name: string, setup?: ClientSetup) =>
    workspaceMutation.then(() => createClient(name, setup))
  )
  ipcMain.handle('clients:rename', (_e, oldFolderName: string, newName: string) =>
    pauseWatcherWhile(() => renameClient(oldFolderName, newName))
  )
  ipcMain.handle('clients:delete', (_e, folderName: string) =>
    pauseWatcherWhile(() => deleteClient(folderName))
  )

  // Projects
  ipcMain.handle('projects:list', (_e, clientFolder: string) => listProjects(clientFolder))
  ipcMain.handle('projects:create', (_e, clientFolder: string, projectName: string) =>
    createProject(clientFolder, projectName)
  )
  ipcMain.handle('projects:importCompleted', async (_e, clientFolder: string) => {
    if (!mainWindow) return 0
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Seleccionar vídeos terminados',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Vídeos', extensions: ['mp4', 'avi', 'mov', 'mkv'] }],
    })
    if (res.canceled || res.filePaths.length === 0) return 0
    return importCompletedVideos(clientFolder, res.filePaths)
  })
  ipcMain.handle(
    'projects:setStatus',
    (_e, clientFolder: string, projectFolder: string, status: ProjectStatus) =>
      pauseWatcherWhile(() => setProjectStatus(clientFolder, projectFolder, status))
  )
  ipcMain.handle('projects:restore', (_e, clientFolder: string, projectFolder: string) =>
    pauseWatcherWhile(() => restoreProjectToPending(clientFolder, projectFolder))
  )
  ipcMain.handle('projects:delete', (_e, clientFolder: string, projectFolder: string) =>
    pauseWatcherWhile(() => deleteProject(clientFolder, projectFolder))
  )
  ipcMain.handle(
    'projects:deleteCompletedItem',
    (_e, clientFolder: string, itemPath: string, itemName: string) =>
      pauseWatcherWhile(() => deleteCompletedItem(clientFolder, itemPath, itemName))
  )

  // Videos & Thumbnails
  ipcMain.handle('videos:listProject', (_e, projectPath: string) => listProjectVideos(projectPath))
  ipcMain.handle('videos:thumbnail', (_e, videoPath: string) => getVideoThumbnail(videoPath))
  ipcMain.handle('summary:global', () => getGlobalSummary())

  // References
  ipcMain.handle('references:links:list', (_e, targetDir: string) => listReferenceLinks(getClientsRoot(), targetDir))
  ipcMain.handle('references:links:add', (_e, targetDir: string, input: ReferenceLinkInput) => addReferenceLink(getClientsRoot(), targetDir, input))
  ipcMain.handle('references:links:categorize', (_e, targetDir: string, id: string, category: ReferenceLinkCategory) =>
    categorizeReferenceLink(getClientsRoot(), targetDir, id, category))
  ipcMain.handle('references:links:remove', (_e, targetDir: string, id: string) => removeReferenceLink(getClientsRoot(), targetDir, id))
  ipcMain.handle('references:list', (_e, targetDir: string) => listReferences(targetDir))
  ipcMain.handle('references:add', async (_e, targetDir: string) => {
    referenceDirectory(getClientsRoot(), targetDir)
    if (!mainWindow) return 0
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Seleccionar archivos de referencia',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Archivos multimedia',
          extensions: ['mp4', 'avi', 'mov', 'mkv', 'jpg', 'jpeg', 'png'],
        },
      ],
    })
    if (res.canceled || res.filePaths.length === 0) return 0
    return addReferences(targetDir, res.filePaths)
  })
  ipcMain.handle('references:delete', (_e, filePath: string) => deleteReference(filePath))

  // Notes
  ipcMain.handle('notes:get', (_e, clientFolder: string) => getClientNotes(clientFolder))
  ipcMain.handle('notes:save', (_e, clientFolder: string, content: string) =>
    saveClientNotes(clientFolder, content)
  )

  // Local production data. Resolve paths from known workspace folder names.
  const clientDir = (folder: string) => existingChild(getClientsRoot(), folder)
  const projectDir = (folder: string, project: string) => existingChild(existingChild(clientDir(folder), 'Videos'), project)
  ipcMain.handle('production:profile', (_e, folder: string) => getProfile(clientDir(folder)))
  ipcMain.handle('production:saveProfile', (_e, folder: string, data: ClientProfile) => saveProfile(clientDir(folder), data))
  ipcMain.handle('production:avatar', async (_e, folder: string, remove: boolean) => {
    if (remove) return setProfileAvatar(clientDir(folder), null)
    if (!mainWindow) return null
    const result = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: [{ name: 'Imagen', extensions: ['png','jpg','jpeg','webp'] }] })
    return result.canceled ? null : setProfileAvatar(clientDir(folder), result.filePaths[0])
  })
  ipcMain.handle('production:sources', (_e, folder: string, project: string) => listSourceVideos(projectDir(folder, project)))
  ipcMain.handle('production:get', (_e, folder: string, project: string, status: ProjectStatus) => {
    const dir = projectDir(folder, project)
    return getProduction(dir, status, Boolean(getProjectMeta(dir).paid))
  })
  ipcMain.handle('production:save', (_e, folder: string, project: string, data: ProductionDetails) => pauseWatcherWhile(async () => {
    const dir = projectDir(folder, project)
    const result = saveProduction(dir, data)
    saveProjectMeta(dir, { paid: data.payment === 'Pagado' })
    // Keep the existing status index compatible without moving any project automatically.
    await setProjectStatus(folder, project, data.production === 'En revisión' ? 'Revisión' : 'Pendiente')
    mainWindow?.webContents.send('workspace:changed')
    return result
  }))
  ipcMain.handle('production:chooseFolder', async () => {
    if (!mainWindow) return null
    const result = await dialog.showOpenDialog(mainWindow, { title: 'Seleccionar carpeta de proyecto de CapCut', properties: ['openDirectory'] })
    return result.canceled ? null : result.filePaths[0]
  })
  ipcMain.handle('motion:manual', (_e, folder: string) => getManual(clientDir(folder)))
  ipcMain.handle('motion:saveManual', (_e, folder: string, value: string) => saveManual(clientDir(folder), value))
  ipcMain.handle('motion:list', async (_e, folder: string) => Promise.all(listMotions(clientDir(folder)).map(async motion => ({
    ...motion, versions: await Promise.all(motion.versions.map(async version => ({
      ...version, media: Object.fromEntries(await Promise.all(version.files.map(async file => [file, await probeVideo(file)] as const))),
    }))),
  }))))
  ipcMain.handle('motion:attach', async (_e, folder: string) => {
    if (!mainWindow) return 0
    const result = await dialog.showOpenDialog(mainWindow, { title: 'Adjuntar referencias o guías de marca', properties: ['openFile','multiSelections'] })
    return result.canceled ? 0 : attachMotionReferences(clientDir(folder), result.filePaths)
  })
  ipcMain.handle('production:packApproved', (_e, folder: string) => getApprovedPackCount(folder))
  ipcMain.handle('motion:create', (_e, folder: string, name: string, description: string, category: string, spec: MotionSpec) => createMotion(clientDir(folder), name, description, category, spec))
  ipcMain.handle('motion:update', (_e, folder: string, id: string, update: Partial<MotionRecord>) => updateMotion(clientDir(folder), id, update))
  ipcMain.handle('motion:preview', (_e, folder: string, name: string, id: string, notes: string) => previewMotionVersion(clientDir(folder), name, id, notes))
  ipcMain.handle('motion:readPrompt', (_e, folder: string, id: string, version: string) => readMotionVersionPrompt(clientDir(folder), id, version))
  ipcMain.handle('motion:reserve', (_e, folder: string, name: string, id: string, notes: string, expected?: { version: string; prompt: string }) => reserveMotionVersion(clientDir(folder), name, id, notes, expected))

  // Motion Graphics
  ipcMain.handle('mg:get', (_e, clientFolder: string) => getMotionGraphics(clientFolder))
  ipcMain.handle('mg:saveDescription', (_e, clientFolder: string, description: string) =>
    saveMotionGraphicsDescription(clientFolder, description)
  )

  // Project Page Meta
  ipcMain.handle('projectMeta:get', (_e, projectPath: string) => getProjectMeta(projectPath))
  ipcMain.handle('videoTasks:list', (_e, clientFolder: string, itemPath: string) =>
    workspaceMutation.then(() => getVideoTasks(clientFolder, itemPath))
  )
  ipcMain.handle('videoTasks:change', (_e, clientFolder: string, itemPath: string, change: VideoTaskChange) =>
    workspaceMutation.then(() => changeVideoTask(clientFolder, itemPath, change))
  )
  ipcMain.handle(
    'projectMeta:save',
    (_e, projectPath: string, meta: { youtubeTitle?: string; thumbnailPath?: string | null; paid?: boolean }) =>
      saveProjectMeta(projectPath, meta)
  )
  const pickThumbnail = async (): Promise<string | null> => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Seleccionar miniatura del vídeo',
      properties: ['openFile'],
      filters: [{ name: 'Imágenes', extensions: ['jpg', 'jpeg', 'png', 'webp'] }],
    })
    if (res.canceled || res.filePaths.length === 0) return null
    return res.filePaths[0]
  }
  ipcMain.handle('projectMeta:selectThumbnail', async (_e, projectPath: string) => {
    const src = await pickThumbnail()
    if (!src) return null
    const ext = path.extname(src) || '.png'
    const dest = path.join(projectPath, `miniatura${ext}`)
    fs.copyFileSync(src, dest)
    saveProjectMeta(projectPath, { thumbnailPath: dest })
    return dest
  })
  ipcMain.handle('completed:pickThumbnail', () => pickThumbnail())
  ipcMain.handle(
    'completed:savePublication',
    (_e, clientFolder: string, itemPath: string, title: string, thumbnail?: string | null) =>
      workspaceMutation.then(() => saveCompletedPublication(clientFolder, itemPath, title, thumbnail))
  )

  const loadAvatar = (clientFolder: string) => {
    void refreshClientAvatar(clientFolder).then((updated) => {
      if (updated && mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('workspace:changed')
    }).catch(() => {})
  }
  ipcMain.handle('clientLinks:get', (_e, clientFolder: string) => {
    const links = getClientLinks(clientFolder)
    loadAvatar(clientFolder)
    return links
  })
  ipcMain.handle('clientLinks:save', (_e, clientFolder: string, links: ClientLinks) =>
    workspaceMutation.then(() => {
      const saved = saveClientLinks(clientFolder, links)
      loadAvatar(clientFolder)
      return saved
    })
  )

  // Client Pack
  ipcMain.handle('pack:get', (_e, clientFolder: string) => getClientPack(clientFolder))
  ipcMain.handle('pack:save', (_e, clientFolder: string, pack: { total: number; completed: number; paid?: boolean }) =>
    saveClientPack(clientFolder, pack)
  )

  ipcMain.handle('materials:motionReferences', (_event, location: MaterialLocation) => {
    if (location?.kind !== 'motionReferences') throw new Error('Ámbito de referencias no válido.')
    return resolveMaterial(getClientsRoot(), location, []).file
  })
  ipcMain.handle('materials:list', (_e, location: MaterialLocation, parts: string[]) =>
    listMaterials(getClientsRoot(), location, parts))
  ipcMain.handle('materials:createLibraryFolder', (_e, parts: string[], name: string) =>
    createLibraryFolder(getClientsRoot(), parts, name))
  ipcMain.handle('materials:thumbnail', async (_e, location: MaterialLocation, parts: string[]) => {
    const { file, stat } = resolveMaterial(getClientsRoot(), location, parts)
    if (!stat.isFile() || !isMaterialVideo(file)) return { thumbnail: null }
    const [thumbnail, info] = await Promise.all([getVideoThumbnail(file), probeVideo(file)])
    return { thumbnail, duration: info.durationSeconds }
  })
  ipcMain.handle('materials:open', async (_e, location: MaterialLocation, parts: string[], folder: boolean) => {
    const target = materialOpenPath(getClientsRoot(), location, parts, folder === true)
    const error = await shell.openPath(target)
    if (error) throw new Error(error)
  })
  ipcMain.handle('materials:trash', async (_e, location: MaterialLocation, parts: string[]) => {
    if (location?.kind === 'motionRenders') throw new Error('La galería de renders es de solo lectura.')
    const { file, stat } = resolveMaterial(getClientsRoot(), location, parts)
    if (!stat.isFile()) throw new Error('Selecciona un archivo para enviarlo a la papelera.')
    await shell.trashItem(file)
  })
  ipcMain.handle('materials:import', (event, location: MaterialLocation, parts: string[], files: string[], id: string) =>
    importMaterials(getClientsRoot(), location, parts, files, id, progress => {
      if (!event.sender.isDestroyed()) event.sender.send('materials:progress', progress)
    }))
  ipcMain.on('materials:drag', (event, location: MaterialLocation, parts: string[]) => {
    try {
      const { file, stat } = resolveMaterial(getClientsRoot(), location, parts)
      if (!stat.isFile()) throw new Error('Elige un archivo para arrastrarlo.')
      const iconPath = getIconPath()
      const icon = iconPath && nativeImage.createFromPath(iconPath).resize({ width: 32, height: 32 })
      if (!icon || icon.isEmpty()) throw new Error('No se pudo preparar el arrastre.')
      // Start while the mouse is still held. Windows receives a native file
      // list and Electron offers copy/link effects, preserving the original.
      event.sender.startDrag({ file, files: [file], icon })
    } catch {
      if (!event.sender.isDestroyed()) event.sender.send('materials:dragError')
    }
  })

  // Shell & OS
  ipcMain.handle('shell:openExplorer', async (_e, targetPath: string) => {
    if (fs.existsSync(targetPath)) {
      const err = await shell.openPath(targetPath)
      if (err) throw new Error(err)
    } else {
      throw new Error('La carpeta no existe.')
    }
  })
  ipcMain.handle('shell:openFile', async (_e, filePath: string) => {
    if (fs.existsSync(filePath)) {
      const err = await shell.openPath(filePath)
      if (err) throw new Error(err)
    } else {
      throw new Error('El archivo no existe.')
    }
  })
  ipcMain.handle('shell:openExternal', (_e, url: string) => {
    const target = new URL(url)
    if (target.protocol !== 'https:' || target.username || target.password) {
      throw new Error('El enlace debe usar HTTPS.')
    }
    return shell.openExternal(target.href)
  })
  ipcMain.handle('shell:copyClipboard', (_e, text: string) => {
    clipboard.writeText(text)
  })

  // Settings & Cache
  ipcMain.handle('settings:get', () => getAppSettings())
  ipcMain.handle('settings:save', (_e, partial: Partial<AppSettings>) => {
    const updated = saveAppSettings(partial)
    if (partial.clientsRootPath !== undefined) {
      startWorkspaceWatcher()
    }
    return updated
  })
  ipcMain.handle('settings:selectClientsRoot', async () => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Seleccionar carpeta raíz de Clientes',
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: getAppSettings().clientsRootPath,
    })
    if (res.canceled || res.filePaths.length === 0) return null
    const chosen = res.filePaths[0]
    saveAppSettings({ clientsRootPath: chosen })
    startWorkspaceWatcher()
    return chosen
  })
  ipcMain.handle('settings:selectGoogleSecret', async () => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Seleccionar archivo client_secret.json',
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }],
    })
    if (res.canceled || res.filePaths.length === 0) return null
    const chosen = res.filePaths[0]
    saveAppSettings({ googleClientSecretPath: chosen })
    return chosen
  })
  ipcMain.handle('cache:stats', () => getThumbCacheStats())
  ipcMain.handle('cache:clear', () => clearThumbCache())


  // Google Auth & Uploads
  ipcMain.handle('google:status', () => getGoogleAuthStatus())
  ipcMain.handle('google:connect', (_e, service: 'youtube' | 'drive') => connectGoogleService(service))
  ipcMain.handle('google:disconnect', (_e, service: 'youtube' | 'drive') => {
    disconnectGoogleService(service)
    return getGoogleAuthStatus()
  })
  ipcMain.handle(
    'google:uploadYouTube',
    async (
      _e,
      params: { uploadId: string; videoPath: string; title: string; description: string }
    ) => {
      const result = await uploadToYouTube({
        videoPath: params.videoPath,
        title: params.title,
        description: params.description,
        onProgress: (percent, statusText) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('upload:progress', {
              uploadId: params.uploadId,
              platform: 'youtube',
              fileName: path.basename(params.videoPath),
              percent,
              statusText,
            })
          }
        },
      })
      if (result.success && result.url) {
        clipboard.writeText(result.url)
      }
      return result
    }
  )
  ipcMain.handle(
    'google:uploadDrive',
    async (_e, params: { uploadId: string; filePath: string; fileName?: string }) => {
      const result = await uploadToDrive({
        filePath: params.filePath,
        fileName: params.fileName,
        onProgress: (percent, statusText) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('upload:progress', {
              uploadId: params.uploadId,
              platform: 'drive',
              fileName: params.fileName || path.basename(params.filePath),
              percent,
              statusText,
            })
          }
        },
      })
      if (result.success && result.url) {
        clipboard.writeText(result.url)
      }
      return result
    }
  )

  // Window Controls
  ipcMain.handle('window:minimize', () => mainWindow?.minimize())
  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize()
    } else {
      mainWindow.maximize()
    }
  })
  ipcMain.handle('window:close', () => mainWindow?.close())
}

// A disposable profile keeps previews of both builds away from installed user data.
const isPreview = process.env.KONO_WORKSPACE_PREVIEW === '1'
if (isPreview) {
  app.setName('Kono Workspace Preview')
  app.setAppUserModelId('com.kono.workspace.preview')
  const previewDir = path.resolve(process.cwd(), '.kono-preview')
  fs.mkdirSync(previewDir, { recursive: true })
  app.setPath('userData', previewDir)
}

const gotSingleInstanceLock = isPreview || app.requestSingleInstanceLock()
if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    getDb()

    protocol.handle('kono-media', (request) => {
      try {
        const url = new URL(request.url)
        if (url.hostname === 'material') return materialResponse(getClientsRoot(), request)
        const filePath = url.searchParams.get('path')
        if (!filePath || !fs.existsSync(filePath)) {
          return new Response('Not found', { status: 404 })
        }
        if (isLocalVideo(filePath)) return localVideoResponse(getClientsRoot(), filePath, request)
        return net.fetch(pathToFileURL(filePath).toString())
      } catch {
        return new Response('Bad request', { status: 400 })
      }
    })

    registerIpcHandlers()
    createWindow()
    startWorkspaceWatcher()
    if (!isPreview) {
      startAppUpdates((version) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('updates:downloaded', version)
        }
      })
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow()
      }
    })
  })

  app.on('window-all-closed', () => {
    if (watcher) {
      watcher.close().catch(() => {})
    }
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}
