export type ProjectStatus = 'Pendiente' | 'Revisión' | 'Pagado' | 'Terminado'

export interface ClientInfo {
  folderName: string
  displayName: string
  numberPrefix: number | null
  path: string
  pendingCount: number
  completedCount: number
  referencesCount: number
  hasNotes: boolean
  avatarUrl?: string
}

export interface ProjectInfo {
  folderName: string
  displayName: string
  clientFolder: string
  path: string
  status: ProjectStatus
  details?: import('../../electron/types').ProductionDetails
  archived: boolean
  videoCount: number
  hasWatermarkVideo: boolean
  hasFinalVideo: boolean
  previewVideoPath: string | null
  customThumbnailPath?: string | null
  paid?: boolean
  updatedAt: number
}

export interface VideoFileInfo {
  fileName: string
  filePath: string
  isWatermark: boolean
  sizeBytes: number
  modifiedAt: number
  durationSeconds?: number
  resolution?: string
  fps?: number
}

export interface CompletedVideoInfo {
  type: 'file' | 'archived-project'
  name: string
  path: string
  sizeBytes?: number
  modifiedAt: number
  videoCount?: number
  paid?: boolean
  publication?: import('../../electron/types').VideoPublication
}

export interface ReferenceFileInfo {
  fileName: string
  filePath: string
  isVideo: boolean
  sizeBytes: number
  modifiedAt: number
}

export interface GlobalSummaryItem {
  clientFolder: string
  clientDisplayName: string
  projectFolder: string
  projectPath: string
  status: ProjectStatus
  details?: import('../../electron/types').ProductionDetails
  previewVideoPath: string | null
  customThumbnailPath?: string | null
  videoCount: number
  updatedAt: number
}

export interface AppSettings {
  clientsRootPath: string
  googleClientSecretPath: string
  pomodoroWorkMin: number
  pomodoroShortBreakMin: number
  pomodoroLongBreakMin: number
}

export interface GoogleAuthStatus {
  hasCredentials: boolean
  credentialsPath: string | null
  youtubeConnected: boolean
  driveConnected: boolean
}

export interface PomodoroStats {
  pomodorosCompleted: number
  shortBreaksCompleted: number
  longBreaksCompleted: number
}

export interface UploadProgressEvent {
  uploadId: string
  platform: 'youtube' | 'drive'
  fileName: string
  percent: number
  statusText: string
}

export interface UploadResult {
  success: boolean
  url?: string
  error?: string
}
