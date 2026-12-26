import Database from 'better-sqlite3'
import { app } from 'electron'
import path from 'path'
import fs from 'fs'
import type { AppSettings, PomodoroStats, ProjectStatus } from './types'

let db: Database.Database | null = null

export function getDb(): Database.Database {
  if (db) return db

  const userDataDir = app.getPath('userData')
  if (!fs.existsSync(userDataDir)) {
    fs.mkdirSync(userDataDir, { recursive: true })
  }

  const dbPath = path.join(userDataDir, 'kono-workspace.db')
  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS clients (
      folder_name TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      client_folder TEXT NOT NULL,
      folder_name TEXT NOT NULL,
      status TEXT NOT NULL,
      archived INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pomodoro_stats (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      pomodoros_completed INTEGER NOT NULL DEFAULT 0,
      short_breaks_completed INTEGER NOT NULL DEFAULT 0,
      long_breaks_completed INTEGER NOT NULL DEFAULT 0
    );

    INSERT OR IGNORE INTO pomodoro_stats (id, pomodoros_completed, short_breaks_completed, long_breaks_completed)
    VALUES (1, 0, 0, 0);

    CREATE TABLE IF NOT EXISTS upload_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform TEXT NOT NULL,
      file_name TEXT NOT NULL,
      url TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
  `)

  return db
}

export function getSetting(key: string): string | null {
  const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
  return row ? row.value : null
}

export function setSetting(key: string, value: string): void {
  getDb()
    .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, value)
}

export function getDefaultClientsRoot(): string {
  if (!app.isPackaged && process.env.KONO_WORKSPACE_PREVIEW === '1') return path.join(app.getPath('userData'), 'Clientes')
  // Default to ./Clientes in the app's working directory or Documents/Clientes
  const localClientes = path.join(process.cwd(), 'Clientes')
  if (fs.existsSync(localClientes)) {
    return localClientes
  }
  const docsClientes = path.join(app.getPath('documents'), 'Kono Workspace', 'Clientes')
  return docsClientes
}

export function getAppSettings(): AppSettings {
  return {
    clientsRootPath: getSetting('clientsRootPath') || getDefaultClientsRoot(),
    googleClientSecretPath: getSetting('googleClientSecretPath') || '',
    pomodoroWorkMin: Number(getSetting('pomodoroWorkMin') || 25),
    pomodoroShortBreakMin: Number(getSetting('pomodoroShortBreakMin') || 5),
    pomodoroLongBreakMin: Number(getSetting('pomodoroLongBreakMin') || 15),
  }
}

export function saveAppSettings(partial: Partial<AppSettings>): AppSettings {
  if (partial.clientsRootPath !== undefined) {
    setSetting('clientsRootPath', partial.clientsRootPath)
  }
  if (partial.googleClientSecretPath !== undefined) {
    setSetting('googleClientSecretPath', partial.googleClientSecretPath)
  }
  if (partial.pomodoroWorkMin !== undefined) {
    setSetting('pomodoroWorkMin', String(partial.pomodoroWorkMin))
  }
  if (partial.pomodoroShortBreakMin !== undefined) {
    setSetting('pomodoroShortBreakMin', String(partial.pomodoroShortBreakMin))
  }
  if (partial.pomodoroLongBreakMin !== undefined) {
    setSetting('pomodoroLongBreakMin', String(partial.pomodoroLongBreakMin))
  }
  return getAppSettings()
}

export function upsertClientRecord(folderName: string, displayName: string, notes?: string): void {
  const now = Date.now()
  if (notes !== undefined) {
    getDb()
      .prepare(
        `INSERT INTO clients (folder_name, display_name, notes, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(folder_name) DO UPDATE SET
           display_name = excluded.display_name,
           notes = excluded.notes,
           updated_at = excluded.updated_at`
      )
      .run(folderName, displayName, notes, now)
  } else {
    getDb()
      .prepare(
        `INSERT INTO clients (folder_name, display_name, notes, updated_at)
         VALUES (?, ?, '', ?)
         ON CONFLICT(folder_name) DO UPDATE SET
           display_name = excluded.display_name,
           updated_at = excluded.updated_at`
      )
      .run(folderName, displayName, now)
  }
}

export function deleteClientRecord(folderName: string): void {
  const database = getDb()
  database.prepare('DELETE FROM clients WHERE folder_name = ?').run(folderName)
  database.prepare('DELETE FROM projects WHERE client_folder = ?').run(folderName)
}

export function upsertProjectRecord(
  clientFolder: string,
  folderName: string,
  status: ProjectStatus,
  archived: boolean
): void {
  const id = `${clientFolder}/${folderName}`
  getDb()
    .prepare(
      `INSERT INTO projects (id, client_folder, folder_name, status, archived, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         status = excluded.status,
         archived = excluded.archived,
         updated_at = excluded.updated_at`
    )
    .run(id, clientFolder, folderName, status, archived ? 1 : 0, Date.now())
}

export function deleteProjectRecord(clientFolder: string, folderName: string): void {
  const id = `${clientFolder}/${folderName}`
  getDb().prepare('DELETE FROM projects WHERE id = ?').run(id)
}

export function getPomodoroStats(): PomodoroStats {
  const row = getDb()
    .prepare('SELECT pomodoros_completed, short_breaks_completed, long_breaks_completed FROM pomodoro_stats WHERE id = 1')
    .get() as {
    pomodoros_completed: number
    short_breaks_completed: number
    long_breaks_completed: number
  }
  return {
    pomodorosCompleted: row.pomodoros_completed,
    shortBreaksCompleted: row.short_breaks_completed,
    longBreaksCompleted: row.long_breaks_completed,
  }
}

export function savePomodoroStats(stats: PomodoroStats): PomodoroStats {
  getDb()
    .prepare(
      `UPDATE pomodoro_stats
       SET pomodoros_completed = ?, short_breaks_completed = ?, long_breaks_completed = ?
       WHERE id = 1`
    )
    .run(stats.pomodorosCompleted, stats.shortBreaksCompleted, stats.longBreaksCompleted)
  return getPomodoroStats()
}

export function addUploadHistory(platform: 'youtube' | 'drive', fileName: string, url: string): void {
  getDb()
    .prepare('INSERT INTO upload_history (platform, file_name, url, created_at) VALUES (?, ?, ?, ?)')
    .run(platform, fileName, url, Date.now())
}
