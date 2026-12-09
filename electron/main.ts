import { app, BrowserWindow, clipboard, dialog, ipcMain, net, protocol, shell } from 'electron'
import path from 'path'
import fs from 'fs'
import { pathToFileURL } from 'url'
import chokidar, { FSWatcher } from 'chokidar'
import {
  getAppSettings,
  getDb,
  getPomodoroStats,
  saveAppSettings,
  savePomodoroStats,
} from './db'
import { clearThumbCache, getThumbCacheStats, getVideoThumbnail } from './ffmpeg'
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
  createProject,
  deleteClient,
  deleteCompletedItem,
  deleteProject,
  deleteReference,
  getClientNotes,
  getClientPack,
  getClientsRoot,
  getGlobalSummary,
  getMotionGraphics,
  getProjectMeta,
  importCompletedVideos,
  listClients,
  listProjects,
  listProjectVideos,
  listReferences,
  renameClient,
  restoreProjectToPending,
  saveClientNotes,
  saveClientPack,
  saveMotionGraphicsDescription,
  saveProjectMeta,
  setProjectStatus,
} from './workspaceFs'
import type { AppSettings, PomodoroStats, ProjectStatus } from './types'

let mainWindow: BrowserWindow | null = null
let watcher: FSWatcher | null = null
let watchDebounce: NodeJS.Timeout | null = null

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

  const notify = () => {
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
  watcher.on('change', (filePath) => {
    if (filePath.endsWith('estados.json') || filePath.endsWith('notas.txt')) {
      notify()
    }
  })
}

function getIconPath(): string | undefined {
  const candidates = [
    path.join(process.cwd(), 'build', 'icon.ico'),
    path.join(app.getAppPath(), 'build', 'icon.ico'),
    path.join(__dirname, '..', 'build', 'icon.ico'),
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
    title: 'Kono Workspace',
    backgroundColor: '#0B0C0E',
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
  ipcMain.handle('clients:create', (_e, name: string) => createClient(name))
  ipcMain.handle('clients:rename', (_e, oldFolderName: string, newName: string) =>
    renameClient(oldFolderName, newName)
  )
  ipcMain.handle('clients:delete', (_e, folderName: string) => deleteClient(folderName))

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
      setProjectStatus(clientFolder, projectFolder, status)
  )
  ipcMain.handle('projects:restore', (_e, clientFolder: string, projectFolder: string) =>
    restoreProjectToPending(clientFolder, projectFolder)
  )
  ipcMain.handle('projects:delete', (_e, clientFolder: string, projectFolder: string) =>
    deleteProject(clientFolder, projectFolder)
  )
  ipcMain.handle(
    'projects:deleteCompletedItem',
    (_e, clientFolder: string, itemPath: string, itemName: string) =>
      deleteCompletedItem(clientFolder, itemPath, itemName)
  )

  // Videos & Thumbnails
  ipcMain.handle('videos:listProject', (_e, projectPath: string) => listProjectVideos(projectPath))
  ipcMain.handle('videos:thumbnail', (_e, videoPath: string) => getVideoThumbnail(videoPath))
  ipcMain.handle('summary:global', () => getGlobalSummary())

  // References
  ipcMain.handle('references:list', (_e, targetDir: string) => listReferences(targetDir))
  ipcMain.handle('references:add', async (_e, targetDir: string) => {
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

  // Motion Graphics
  ipcMain.handle('mg:get', (_e, clientFolder: string) => getMotionGraphics(clientFolder))
  ipcMain.handle('mg:saveDescription', (_e, clientFolder: string, description: string) =>
    saveMotionGraphicsDescription(clientFolder, description)
  )

  // Project Page Meta
  ipcMain.handle('projectMeta:get', (_e, projectPath: string) => getProjectMeta(projectPath))
  ipcMain.handle(
    'projectMeta:save',
    (_e, projectPath: string, meta: { youtubeTitle?: string; thumbnailPath?: string | null; paid?: boolean }) =>
      saveProjectMeta(projectPath, meta)
  )
  ipcMain.handle('projectMeta:selectThumbnail', async (_e, projectPath: string) => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Seleccionar miniatura del vídeo',
      properties: ['openFile'],
      filters: [{ name: 'Imágenes', extensions: ['jpg', 'jpeg', 'png', 'webp'] }],
    })
    if (res.canceled || res.filePaths.length === 0) return null
    const src = res.filePaths[0]
    const ext = path.extname(src) || '.png'
    const dest = path.join(projectPath, `miniatura${ext}`)
    fs.copyFileSync(src, dest)
    saveProjectMeta(projectPath, { thumbnailPath: dest })
    return dest
  })

  // Client Pack
  ipcMain.handle('pack:get', (_e, clientFolder: string) => getClientPack(clientFolder))
  ipcMain.handle('pack:save', (_e, clientFolder: string, pack: { total: number; completed: number; paid?: boolean }) =>
    saveClientPack(clientFolder, pack)
  )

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
  ipcMain.handle('shell:openExternal', (_e, url: string) => shell.openExternal(url))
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

  // Pomodoro
  ipcMain.handle('pomodoro:getStats', () => getPomodoroStats())
  ipcMain.handle('pomodoro:saveStats', (_e, stats: PomodoroStats) => savePomodoroStats(stats))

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

const gotSingleInstanceLock = app.requestSingleInstanceLock()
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
        const filePath = url.searchParams.get('path')
        if (!filePath || !fs.existsSync(filePath)) {
          return new Response('Not found', { status: 404 })
        }
        return net.fetch(pathToFileURL(filePath).toString())
      } catch {
        return new Response('Bad request', { status: 400 })
      }
    })

    registerIpcHandlers()
    createWindow()
    startWorkspaceWatcher()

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
