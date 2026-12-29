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
  details?: ProductionDetails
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

export type ReferenceLinkCategory = 'video' | 'download' | 'unclassified'

export interface ReferenceLinkInput {
  url: string
  title?: string
  note?: string
  category?: Exclude<ReferenceLinkCategory, 'unclassified'>
}

export interface MaterialEntry {
  name: string
  kind: 'folder' | 'image' | 'video' | 'audio' | 'file'
  size: number
  preview: boolean
  canOpen: boolean
  modifiedAt?: number
}

export type MaterialLocation =
  | { kind: 'project'; client: string; project: string }
  | { kind: 'motionReferences'; client: string; scope: 'Videos' | 'Motions'; name: string }
  | { kind: 'motionRenders'; client: string; motion: string; version: string }
  | { kind: 'library' }

export interface MaterialImportProgress {
  id: string
  name: string
  bytes: number
  size: number
}

export interface MaterialImportResult {
  copied: number
  duplicates: string[]
  failed: string[]
}

export interface ReferenceLinkInfo {
  id: string
  url: string
  title: string
  note: string
  createdAt: number
  source: 'metadata' | 'shortcut'
  category: ReferenceLinkCategory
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
  details?: ProductionDetails
  previewVideoPath: string | null
  customThumbnailPath?: string | null
  videoCount: number
  updatedAt: number
}

export interface AppSettings {
  clientsRootPath: string
  googleClientSecretPath: string
}

export interface GoogleAuthStatus {
  hasCredentials: boolean
  credentialsPath: string | null
  youtubeConnected: boolean
  driveConnected: boolean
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

export interface ClientProfile {
  email: string; whatsapp: string; paymentTerms: string; preferences: string
  x: string; kick: string; facebook: string; discord: string; customLinks: string; avatarFile: string; codexUrl: string
}
export interface ProductionDetails {
  production: 'Esperando material' | 'Pendiente' | 'En edición' | 'En revisión' | 'Entregado' | 'Archivado'
  payment: 'Gratuito' | 'Pendiente' | 'Parcial' | 'Pagado'
  dueDate: string; briefing: string; capcutFolder: string; notes: string; deliveryUrl: string; approved: boolean; timestamps: string; packIncluded: boolean
}
export interface MotionSpec { resolution: string; fps: number; format: 'MP4' | 'MOV' | 'WebM'; alpha: boolean }
export interface MotionVersion { hasPrompt?: boolean; id: string; folder: string; notes: string; createdAt: number; files: string[]; media?: Record<string, { durationSeconds?: number; resolution?: string; fps?: number }> }
export interface MotionRecord {
  id: string; name: string; description: string; category: string; spec: MotionSpec
  state: 'Pendiente' | 'En producción' | 'En revisión' | 'Aprobado'
  archived: boolean; finalVersion: string; projectLink: string; projectPath?: string; versions: MotionVersion[]
}
