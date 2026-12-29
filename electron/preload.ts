import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  AppSettings,
  ClientInfo,
  ClientLinks,
  ClientSetup,
  VideoPublication,
  VideoTask,
  VideoTaskChange,
  CompletedVideoInfo,
  GlobalSummaryItem,
  GoogleAuthStatus,
  MaterialEntry,
  MaterialImportProgress,
  MaterialImportResult,
  MaterialLocation,
  ProjectInfo,
  ProjectStatus,
  ReferenceFileInfo,
  ReferenceLinkCategory,
  ReferenceLinkInfo,
  ReferenceLinkInput,
  UploadProgressEvent,
  UploadResult,
  VideoFileInfo,
} from './types'

import type { ClientProfile, ProductionDetails, MotionRecord, MotionSpec } from './types'
import type { getManual, reserveMotionVersion, previewMotionVersion } from './production'

export interface KonoApi {
  getMotionReferenceFolder: (location: Extract<MaterialLocation, { kind: 'motionReferences' }>) => Promise<string>
  listMaterials: (location: MaterialLocation, parts: string[]) => Promise<MaterialEntry[]>
  createLibraryFolder: (parts: string[], name: string) => Promise<void>
  materialThumbnail: (location: MaterialLocation, parts: string[]) => Promise<{ thumbnail: string | null; duration?: number }>
  openMaterial: (location: MaterialLocation, parts: string[], folder: boolean) => Promise<void>
  importMaterial: (location: MaterialLocation, parts: string[], files: File[], id: string) => Promise<MaterialImportResult>
  onMaterialImportProgress: (callback: (progress: MaterialImportProgress) => void) => () => void
  dragMaterial: (location: MaterialLocation, parts: string[]) => void
  onMaterialDragError: (callback: () => void) => () => void
  trashMaterial: (location: MaterialLocation, parts: string[]) => Promise<void>
  listSourceVideos: (folder: string, project: string) => Promise<VideoFileInfo[]>
  getApprovedPackCount: (folder: string) => Promise<number>
  attachMotionReferences: (folder: string) => Promise<number>
  getClientProfile: (folder: string) => Promise<ClientProfile>
  saveClientProfile: (folder: string, profile: ClientProfile) => Promise<ClientProfile>
  setClientProfileAvatar: (folder: string, remove: boolean) => Promise<ClientProfile | null>
  getProduction: (folder: string, project: string, status: ProjectStatus) => Promise<ProductionDetails>
  saveProduction: (folder: string, project: string, data: ProductionDetails) => Promise<ProductionDetails>
  chooseCapcutFolder: () => Promise<string | null>
  getStyleManual: (folder: string) => Promise<ReturnType<typeof getManual>>
  saveStyleManual: (folder: string, content: string) => Promise<void>
  listMotions: (folder: string) => Promise<MotionRecord[]>
  createMotion: (folder: string, name: string, description: string, category: string, spec: MotionSpec) => Promise<MotionRecord>
  updateMotion: (folder: string, id: string, update: Partial<MotionRecord>) => Promise<void>
  previewMotionVersion: (folder: string, name: string, id: string, notes: string) => Promise<ReturnType<typeof previewMotionVersion>>
  readMotionVersionPrompt: (folder: string, id: string, version: string) => Promise<string>
  reserveMotionVersion: (folder: string, name: string, id: string, notes: string, expected?: { version: string; prompt: string }) => Promise<ReturnType<typeof reserveMotionVersion>>

  // Clients
  listClients: () => Promise<ClientInfo[]>
  createClient: (name: string, setup?: ClientSetup) => Promise<ClientInfo>
  renameClient: (oldFolderName: string, newName: string) => Promise<ClientInfo>
  deleteClient: (folderName: string) => Promise<void>
  getClientLinks: (folderName: string) => Promise<ClientLinks>
  saveClientLinks: (folderName: string, links: ClientLinks) => Promise<ClientLinks>

  // Projects
  listProjects: (clientFolder: string) => Promise<{ pending: ProjectInfo[]; completed: CompletedVideoInfo[] }>
  createProject: (clientFolder: string, projectName: string) => Promise<ProjectInfo>
  importCompletedVideos: (clientFolder: string) => Promise<number>
  setProjectStatus: (
    clientFolder: string,
    projectFolder: string,
    status: ProjectStatus
  ) => Promise<{ movedToCompleted: boolean }>
  restoreProjectToPending: (clientFolder: string, projectFolder: string) => Promise<void>
  deleteProject: (clientFolder: string, projectFolder: string) => Promise<void>
  deleteCompletedItem: (clientFolder: string, itemPath: string, itemName: string) => Promise<void>

  // Videos & Thumbnails
  listProjectVideos: (projectPath: string) => Promise<{ normal: VideoFileInfo[]; watermark: VideoFileInfo[] }>
  getThumbnail: (videoPath: string) => Promise<string | null>
  getGlobalSummary: () => Promise<GlobalSummaryItem[]>

  // References
  listReferences: (targetDir: string) => Promise<ReferenceFileInfo[]>
  listReferenceLinks: (targetDir: string) => Promise<ReferenceLinkInfo[]>
  addReferenceLink: (targetDir: string, input: ReferenceLinkInput) => Promise<ReferenceLinkInfo>
  categorizeReferenceLink: (targetDir: string, id: string, category: ReferenceLinkCategory) => Promise<void>
  removeReferenceLink: (targetDir: string, id: string) => Promise<void>
  addReferences: (targetDir: string) => Promise<number>
  deleteReference: (filePath: string) => Promise<void>

  // Notes
  getClientNotes: (clientFolder: string) => Promise<string>
  saveClientNotes: (clientFolder: string, content: string) => Promise<void>

  // Motion Graphics
  getMotionGraphics: (clientFolder: string) => Promise<{
    folderPath: string
    description: string
    files: Array<{ fileName: string; filePath: string; sizeBytes: number }>
  }>
  saveMotionGraphicsDescription: (clientFolder: string, description: string) => Promise<void>

  // Project Page Meta (Title & Thumbnail & Paid)
  getProjectMeta: (projectPath: string) => Promise<{ youtubeTitle: string; thumbnailPath: string | null; paid?: boolean }>
  saveProjectMeta: (
    projectPath: string,
    meta: { youtubeTitle?: string; thumbnailPath?: string | null; paid?: boolean }
  ) => Promise<{ youtubeTitle: string; thumbnailPath: string | null; paid?: boolean }>
  selectProjectThumbnail: (projectPath: string) => Promise<string | null>
  pickCompletedThumbnail: () => Promise<string | null>
  getVideoTasks: (folder: string, item: string) => Promise<VideoTask[]>
  changeVideoTask: (folder: string, item: string, change: VideoTaskChange) => Promise<VideoTask[]>
  saveCompletedPublication: (clientFolder: string, itemPath: string, title: string, thumbnail?: string | null) => Promise<VideoPublication>

  // Client Pack
  getClientPack: (clientFolder: string) => Promise<{ total: number; completed: number; paid?: boolean }>
  saveClientPack: (
    clientFolder: string,
    pack: { total: number; completed: number; paid?: boolean }
  ) => Promise<{ total: number; completed: number; paid?: boolean }>

  // Shell & OS
  openInExplorer: (targetPath: string) => Promise<void>
  openFile: (filePath: string) => Promise<void>
  openExternalUrl: (url: string) => Promise<void>
  copyToClipboard: (text: string) => Promise<void>

  // Settings & Cache
  getSettings: () => Promise<AppSettings>
  saveSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>
  selectClientsRootFolder: () => Promise<string | null>
  selectGoogleSecretFile: () => Promise<string | null>
  getThumbCacheStats: () => Promise<{ count: number; sizeBytes: number }>
  clearThumbCache: () => Promise<void>


  // Google Auth & Uploads
  getGoogleAuthStatus: () => Promise<GoogleAuthStatus>
  connectGoogleService: (service: 'youtube' | 'drive') => Promise<GoogleAuthStatus>
  disconnectGoogleService: (service: 'youtube' | 'drive') => Promise<GoogleAuthStatus>
  uploadToYouTube: (params: {
    uploadId: string
    videoPath: string
    title: string
    description: string
  }) => Promise<UploadResult>
  uploadToDrive: (params: {
    uploadId: string
    filePath: string
    fileName?: string
  }) => Promise<UploadResult>

  // Window controls
  windowMinimize: () => Promise<void>
  windowMaximize: () => Promise<void>
  windowClose: () => Promise<void>

  // Events
  onWorkspaceChanged: (callback: () => void) => () => void
  onUpdateDownloaded: (callback: (version: string) => void) => () => void
  onUploadProgress: (callback: (evt: UploadProgressEvent) => void) => () => void
}

const api: KonoApi = {
  getMotionReferenceFolder: (location) => ipcRenderer.invoke('materials:motionReferences', location),
  listMaterials: (location, parts) => ipcRenderer.invoke('materials:list', location, parts),
  createLibraryFolder: (parts, name) => ipcRenderer.invoke('materials:createLibraryFolder', parts, name),
  materialThumbnail: (location, parts) => ipcRenderer.invoke('materials:thumbnail', location, parts),
  openMaterial: (location, parts, folder) => ipcRenderer.invoke('materials:open', location, parts, folder),
  importMaterial: (location, parts, files, id) => {
    const paths = files.map(file => webUtils.getPathForFile(file)).filter(Boolean)
    return ipcRenderer.invoke('materials:import', location, parts, paths, id)
  },
  onMaterialImportProgress: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: MaterialImportProgress) => callback(progress)
    ipcRenderer.on('materials:progress', listener)
    return () => ipcRenderer.removeListener('materials:progress', listener)
  },
  dragMaterial: (location, parts) => ipcRenderer.send('materials:drag', location, parts),
  onMaterialDragError: (callback) => {
    const listener = () => callback()
    ipcRenderer.on('materials:dragError', listener)
    return () => ipcRenderer.removeListener('materials:dragError', listener)
  },
  trashMaterial: (location, parts) => ipcRenderer.invoke('materials:trash', location, parts),
  listSourceVideos: (folder, project) => ipcRenderer.invoke('production:sources', folder, project),
  getApprovedPackCount: (folder) => ipcRenderer.invoke('production:packApproved', folder),
  attachMotionReferences: (folder) => ipcRenderer.invoke('motion:attach', folder),
  getClientProfile: (folder) => ipcRenderer.invoke('production:profile', folder),
  saveClientProfile: (folder, data) => ipcRenderer.invoke('production:saveProfile', folder, data),
  setClientProfileAvatar: (folder, remove) => ipcRenderer.invoke('production:avatar', folder, remove),
  getProduction: (folder, project, status) => ipcRenderer.invoke('production:get', folder, project, status),
  saveProduction: (folder, project, data) => ipcRenderer.invoke('production:save', folder, project, data),
  chooseCapcutFolder: () => ipcRenderer.invoke('production:chooseFolder'),
  getStyleManual: (folder) => ipcRenderer.invoke('motion:manual', folder),
  saveStyleManual: (folder, content) => ipcRenderer.invoke('motion:saveManual', folder, content),
  listMotions: (folder) => ipcRenderer.invoke('motion:list', folder),
  createMotion: (folder, name, description, category, spec) => ipcRenderer.invoke('motion:create', folder, name, description, category, spec),
  updateMotion: (folder, id, update) => ipcRenderer.invoke('motion:update', folder, id, update),
  previewMotionVersion: (folder, name, id, notes) => ipcRenderer.invoke('motion:preview', folder, name, id, notes),
  readMotionVersionPrompt: (folder, id, version) => ipcRenderer.invoke('motion:readPrompt', folder, id, version),
  reserveMotionVersion: (folder, name, id, notes, expected) => ipcRenderer.invoke('motion:reserve', folder, name, id, notes, expected),
  listClients: () => ipcRenderer.invoke('clients:list'),
  createClient: (name, setup) => ipcRenderer.invoke('clients:create', name, setup),
  renameClient: (oldFolderName, newName) => ipcRenderer.invoke('clients:rename', oldFolderName, newName),
  deleteClient: (folderName) => ipcRenderer.invoke('clients:delete', folderName),

  listProjects: (clientFolder) => ipcRenderer.invoke('projects:list', clientFolder),
  createProject: (clientFolder, projectName) => ipcRenderer.invoke('projects:create', clientFolder, projectName),
  importCompletedVideos: (clientFolder) => ipcRenderer.invoke('projects:importCompleted', clientFolder),
  setProjectStatus: (clientFolder, projectFolder, status) =>
    ipcRenderer.invoke('projects:setStatus', clientFolder, projectFolder, status),
  restoreProjectToPending: (clientFolder, projectFolder) =>
    ipcRenderer.invoke('projects:restore', clientFolder, projectFolder),
  deleteProject: (clientFolder, projectFolder) => ipcRenderer.invoke('projects:delete', clientFolder, projectFolder),
  deleteCompletedItem: (clientFolder, itemPath, itemName) =>
    ipcRenderer.invoke('projects:deleteCompletedItem', clientFolder, itemPath, itemName),

  listProjectVideos: (projectPath) => ipcRenderer.invoke('videos:listProject', projectPath),
  getThumbnail: (videoPath) => ipcRenderer.invoke('videos:thumbnail', videoPath),
  getGlobalSummary: () => ipcRenderer.invoke('summary:global'),

  listReferences: (targetDir) => ipcRenderer.invoke('references:list', targetDir),
  listReferenceLinks: (targetDir) => ipcRenderer.invoke('references:links:list', targetDir),
  addReferenceLink: (targetDir, input) => ipcRenderer.invoke('references:links:add', targetDir, input),
  categorizeReferenceLink: (targetDir, id, category) => ipcRenderer.invoke('references:links:categorize', targetDir, id, category),
  removeReferenceLink: (targetDir, id) => ipcRenderer.invoke('references:links:remove', targetDir, id),
  addReferences: (targetDir) => ipcRenderer.invoke('references:add', targetDir),
  deleteReference: (filePath) => ipcRenderer.invoke('references:delete', filePath),

  getClientNotes: (clientFolder) => ipcRenderer.invoke('notes:get', clientFolder),
  saveClientNotes: (clientFolder, content) => ipcRenderer.invoke('notes:save', clientFolder, content),

  getMotionGraphics: (clientFolder) => ipcRenderer.invoke('mg:get', clientFolder),
  saveMotionGraphicsDescription: (clientFolder, description) =>
    ipcRenderer.invoke('mg:saveDescription', clientFolder, description),

  getProjectMeta: (projectPath) => ipcRenderer.invoke('projectMeta:get', projectPath),
  saveProjectMeta: (projectPath, meta) => ipcRenderer.invoke('projectMeta:save', projectPath, meta),
  selectProjectThumbnail: (projectPath) => ipcRenderer.invoke('projectMeta:selectThumbnail', projectPath),
  pickCompletedThumbnail: () => ipcRenderer.invoke('completed:pickThumbnail'),
  getVideoTasks: (folder, item) => ipcRenderer.invoke('videoTasks:list', folder, item),
  changeVideoTask: (folder, item, change) => ipcRenderer.invoke('videoTasks:change', folder, item, change),
  saveCompletedPublication: (folder, item, title, thumbnail) => ipcRenderer.invoke('completed:savePublication', folder, item, title, thumbnail),

  getClientPack: (clientFolder) => ipcRenderer.invoke('pack:get', clientFolder),
  getClientLinks: (clientFolder) => ipcRenderer.invoke('clientLinks:get', clientFolder),
  saveClientLinks: (clientFolder, links) => ipcRenderer.invoke('clientLinks:save', clientFolder, links),
  saveClientPack: (clientFolder, pack) => ipcRenderer.invoke('pack:save', clientFolder, pack),

  openInExplorer: (targetPath) => ipcRenderer.invoke('shell:openExplorer', targetPath),
  openFile: (filePath) => ipcRenderer.invoke('shell:openFile', filePath),
  openExternalUrl: (url) => ipcRenderer.invoke('shell:openExternal', url),
  copyToClipboard: (text) => ipcRenderer.invoke('shell:copyClipboard', text),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (partial) => ipcRenderer.invoke('settings:save', partial),
  selectClientsRootFolder: () => ipcRenderer.invoke('settings:selectClientsRoot'),
  selectGoogleSecretFile: () => ipcRenderer.invoke('settings:selectGoogleSecret'),
  getThumbCacheStats: () => ipcRenderer.invoke('cache:stats'),
  clearThumbCache: () => ipcRenderer.invoke('cache:clear'),


  getGoogleAuthStatus: () => ipcRenderer.invoke('google:status'),
  connectGoogleService: (service) => ipcRenderer.invoke('google:connect', service),
  disconnectGoogleService: (service) => ipcRenderer.invoke('google:disconnect', service),
  uploadToYouTube: (params) => ipcRenderer.invoke('google:uploadYouTube', params),
  uploadToDrive: (params) => ipcRenderer.invoke('google:uploadDrive', params),

  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowMaximize: () => ipcRenderer.invoke('window:maximize'),
  windowClose: () => ipcRenderer.invoke('window:close'),

  onWorkspaceChanged: (callback) => {
    const listener = () => callback()
    ipcRenderer.on('workspace:changed', listener)
    return () => ipcRenderer.removeListener('workspace:changed', listener)
  },
  onUpdateDownloaded: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, version: string) => callback(version)
    ipcRenderer.on('updates:downloaded', listener)
    return () => ipcRenderer.removeListener('updates:downloaded', listener)
  },
  onUploadProgress: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, data: UploadProgressEvent) => callback(data)
    ipcRenderer.on('upload:progress', listener)
    return () => ipcRenderer.removeListener('upload:progress', listener)
  },
}

contextBridge.exposeInMainWorld('konoApi', api)
