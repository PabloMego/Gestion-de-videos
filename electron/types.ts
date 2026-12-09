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
}

export interface CompletedVideoInfo {
  type: 'file' | 'archived-project'
  name: string
  path: string
  sizeBytes?: number
  modifiedAt: number
  videoCount?: number
  paid?: boolean
  publication?: VideoPublication
}

export interface VideoPublication {
  youtubeTitle: string
  thumbnailPath: string | null
}

export type VideoTaskStatus = 'todo' | 'doing' | 'done'

export interface VideoTask {
  id: string
  title: string
  notes: string
  status: VideoTaskStatus
}

export type VideoTaskChange =
  | { type: 'add'; title: string; notes: string; status: VideoTaskStatus }
  | ({ type: 'edit' } & VideoTask)
  | { type: 'move'; id: string; status: VideoTaskStatus }
  | { type: 'remove'; id: string }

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
export type ClientPlatform = 'youtube' | 'twitch' | 'tiktok' | 'instagram'
export type ClientAvatarSource = ClientPlatform | 'auto' | 'initials'
export type ClientLinks = Record<ClientPlatform, string> & { avatarSource: ClientAvatarSource }

export interface ClientSetup {
  links: ClientLinks
  order:
    | { type: 'none' }
    | { type: 'single'; title: string; paid: boolean }
    | { type: 'pack'; total: number; paid: boolean }
}
