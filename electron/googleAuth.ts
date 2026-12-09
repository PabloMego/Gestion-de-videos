import { app, safeStorage, shell } from 'electron'
import http from 'http'
import fs from 'fs'
import path from 'path'
import { google } from 'googleapis'
import type { Credentials, OAuth2Client } from 'google-auth-library'
import { addUploadHistory, getAppSettings } from './db'
import type { GoogleAuthStatus, UploadResult } from './types'

const YOUTUBE_SCOPES = ['https://www.googleapis.com/auth/youtube.upload']
const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive']

type ServiceType = 'youtube' | 'drive'

interface ClientSecretData {
  client_id: string
  client_secret: string
  redirect_uris?: string[]
}

function getTokensDir(): string {
  const dir = path.join(app.getPath('userData'), 'tokens')
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
  return dir
}

function getTokenFilePath(service: ServiceType): string {
  return path.join(getTokensDir(), `${service}-token.dat`)
}

export function resolveClientSecretPath(): string | null {
  const configured = getAppSettings().googleClientSecretPath
  if (configured && fs.existsSync(configured)) {
    return configured
  }
  const candidates = [
    path.join(app.getPath('userData'), 'client_secret.json'),
    path.join(process.cwd(), 'client_secret.json'),
  ]
  for (const c of candidates) {
    if (fs.existsSync(c)) return c
  }
  return null
}

function loadClientSecret(): ClientSecretData {
  const secretPath = resolveClientSecretPath()
  if (!secretPath) {
    throw new Error(
      'No se encontró el archivo client_secret.json. Configúralo en Ajustes > Integraciones de Google.'
    )
  }

  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(fs.readFileSync(secretPath, 'utf-8')) as Record<string, unknown>
  } catch {
    throw new Error('El archivo client_secret.json no tiene un formato JSON válido.')
  }

  const section = (parsed.installed || parsed.web) as ClientSecretData | undefined
  if (!section || !section.client_id || !section.client_secret) {
    throw new Error(
      'El archivo client_secret.json no contiene client_id o client_secret válidos (usa credenciales de Aplicación de escritorio).'
    )
  }
  return section
}

function saveToken(service: ServiceType, tokens: Credentials): void {
  const json = JSON.stringify(tokens)
  const filePath = getTokenFilePath(service)
  if (safeStorage.isEncryptionAvailable()) {
    const encrypted = safeStorage.encryptString(json)
    fs.writeFileSync(filePath, encrypted)
  } else {
    fs.writeFileSync(filePath, json, 'utf-8')
  }
}

function loadToken(service: ServiceType): Credentials | null {
  const filePath = getTokenFilePath(service)
  if (!fs.existsSync(filePath)) return null
  try {
    const buf = fs.readFileSync(filePath)
    if (safeStorage.isEncryptionAvailable()) {
      try {
        const decrypted = safeStorage.decryptString(buf)
        return JSON.parse(decrypted) as Credentials
      } catch {
        // Fallback if stored as plain UTF-8 before encryption was available
        return JSON.parse(buf.toString('utf-8')) as Credentials
      }
    }
    return JSON.parse(buf.toString('utf-8')) as Credentials
  } catch {
    return null
  }
}

export function disconnectGoogleService(service: ServiceType): void {
  const filePath = getTokenFilePath(service)
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath)
  }
}

export function getGoogleAuthStatus(): GoogleAuthStatus {
  const secretPath = resolveClientSecretPath()
  return {
    hasCredentials: Boolean(secretPath),
    credentialsPath: secretPath,
    youtubeConnected: Boolean(loadToken('youtube')),
    driveConnected: Boolean(loadToken('drive')),
  }
}

async function authorizeInteractive(service: ServiceType): Promise<OAuth2Client> {
  const creds = loadClientSecret()
  const scopes = service === 'youtube' ? YOUTUBE_SCOPES : DRIVE_SCOPES

  return new Promise((resolve, reject) => {
    const server = http.createServer()
    let settled = false

    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true
        server.close()
        reject(new Error('Tiempo de espera agotado al autenticar con Google (3 minutos).'))
      }
    }, 180_000)

    server.on('error', (err) => {
      if (!settled) {
        settled = true
        clearTimeout(timeout)
        reject(new Error(`No se pudo iniciar el servidor local de autenticación: ${err.message}`))
      }
    })

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      if (!addr || typeof addr === 'string') {
        settled = true
        clearTimeout(timeout)
        server.close()
        reject(new Error('No se pudo asignar un puerto local para OAuth 2.0.'))
        return
      }

      const redirectUri = `http://127.0.0.1:${addr.port}/oauth2callback`
      const oauth2Client = new google.auth.OAuth2(creds.client_id, creds.client_secret, redirectUri)

      server.on('request', async (req, res) => {
        if (!req.url || !req.url.startsWith('/oauth2callback')) {
          res.writeHead(404)
          res.end()
          return
        }

        const url = new URL(req.url, redirectUri)
        const code = url.searchParams.get('code')
        const errorParam = url.searchParams.get('error')

        if (errorParam || !code) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end(`
            <html><body style="background:#0B0C0E;color:#EDEDEF;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;">
              <div style="text-align:center;">
                <h2>Autenticación cancelada</h2>
                <p>Puedes cerrar esta pestaña y volver a Kono Workspace.</p>
              </div>
            </body></html>
          `)
          if (!settled) {
            settled = true
            clearTimeout(timeout)
            server.close()
            reject(new Error(errorParam ? `Autorización denegada: ${errorParam}` : 'No se recibió el código de autorización.'))
          }
          return
        }

        try {
          const { tokens } = await oauth2Client.getToken(code)
          oauth2Client.setCredentials(tokens)
          saveToken(service, tokens)

          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end(`
            <html><body style="background:#0B0C0E;color:#EDEDEF;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;">
              <div style="text-align:center;">
                <h2>Conexión completada</h2>
                <p>Ya puedes cerrar esta pestaña y volver a Kono Workspace.</p>
              </div>
            </body></html>
          `)

          if (!settled) {
            settled = true
            clearTimeout(timeout)
            server.close()
            resolve(oauth2Client)
          }
        } catch (err: unknown) {
          res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end('Error al intercambiar el token.')
          if (!settled) {
            settled = true
            clearTimeout(timeout)
            server.close()
            reject(err)
          }
        }
      })

      const authUrl = oauth2Client.generateAuthUrl({
        access_type: 'offline',
        prompt: 'consent',
        scope: scopes,
      })

      shell.openExternal(authUrl).catch((err) => {
        if (!settled) {
          settled = true
          clearTimeout(timeout)
          server.close()
          reject(new Error(`No se pudo abrir el navegador para iniciar sesión: ${err.message}`))
        }
      })
    })
  })
}

export async function getAuthenticatedClient(service: ServiceType): Promise<OAuth2Client> {
  const creds = loadClientSecret()
  const saved = loadToken(service)

  if (saved) {
    const client = new google.auth.OAuth2(creds.client_id, creds.client_secret)
    client.setCredentials(saved)
    client.on('tokens', (newTokens) => {
      saveToken(service, { ...saved, ...newTokens })
    })

    // Proactively verify/refresh if expired
    const expiry = saved.expiry_date
    if (expiry && Date.now() >= expiry - 60_000) {
      try {
        const { credentials } = await client.refreshAccessToken()
        saveToken(service, { ...saved, ...credentials })
        client.setCredentials({ ...saved, ...credentials })
        return client
      } catch {
        // Token revoked or invalid -> re-authenticate interactively
        return authorizeInteractive(service)
      }
    }
    return client
  }

  return authorizeInteractive(service)
}

export async function connectGoogleService(service: ServiceType): Promise<GoogleAuthStatus> {
  await authorizeInteractive(service)
  return getGoogleAuthStatus()
}

function formatGoogleError(err: unknown): string {
  if (!err) return 'Error desconocido al conectar con Google.'
  const anyErr = err as {
    message?: string
    code?: string | number
    response?: { status?: number; data?: { error?: { message?: string; errors?: Array<{ reason?: string }> } } }
  }
  const apiMsg = anyErr.response?.data?.error?.message
  const reason = anyErr.response?.data?.error?.errors?.[0]?.reason
  if (reason === 'quotaExceeded' || reason === 'uploadLimitExceeded') {
    return 'Se ha superado la cuota diaria de la API de Google. Inténtalo más tarde.'
  }
  if (anyErr.response?.status === 401 || reason === 'authError') {
    return 'La sesión de Google ha caducado o fue revocada. Reconecta tu cuenta en Ajustes.'
  }
  if (anyErr.response?.status === 403) {
    return `Permisos insuficientes o API no habilitada en Google Cloud Console: ${apiMsg || anyErr.message}`
  }
  if (anyErr.code === 'ENOTFOUND' || anyErr.code === 'ECONNRESET' || anyErr.code === 'ETIMEDOUT') {
    return 'Error de conexión a internet. Verifica tu red e inténtalo de nuevo.'
  }
  return apiMsg || anyErr.message || 'Error inesperado durante la subida.'
}

export async function uploadToYouTube(params: {
  videoPath: string
  title: string
  description: string
  onProgress: (percent: number, statusText: string) => void
}): Promise<UploadResult> {
  try {
    if (!fs.existsSync(params.videoPath)) {
      return { success: false, error: 'El archivo de vídeo ya no existe en disco.' }
    }

    params.onProgress(2, 'Autenticando con YouTube...')
    const auth = await getAuthenticatedClient('youtube')
    const youtube = google.youtube({ version: 'v3', auth })

    const fileSize = fs.statSync(params.videoPath).size
    params.onProgress(5, 'Subiendo vídeo como oculto a YouTube...')

    const response = await youtube.videos.insert(
      {
        part: ['snippet', 'status'],
        requestBody: {
          snippet: {
            title: params.title.trim() || path.basename(params.videoPath),
            description: params.description,
          },
          status: {
            privacyStatus: 'unlisted',
          },
        },
        media: {
          body: fs.createReadStream(params.videoPath),
        },
      },
      {
        onUploadProgress: (evt) => {
          if (fileSize > 0 && evt.bytesRead) {
            const pct = Math.min(99, Math.max(5, Math.round((evt.bytesRead / fileSize) * 100)))
            params.onProgress(pct, `Subiendo a YouTube (${pct}%)...`)
          }
        },
      }
    )

    const videoId = response.data.id
    if (!videoId) {
      return { success: false, error: 'YouTube no devolvió un ID de vídeo válido.' }
    }

    const url = `https://youtu.be/${videoId}`
    addUploadHistory('youtube', path.basename(params.videoPath), url)
    params.onProgress(100, 'Subida completada')
    return { success: true, url }
  } catch (err) {
    return { success: false, error: formatGoogleError(err) }
  }
}

export async function uploadToDrive(params: {
  filePath: string
  fileName?: string
  onProgress: (percent: number, statusText: string) => void
}): Promise<UploadResult> {
  try {
    if (!fs.existsSync(params.filePath)) {
      return { success: false, error: 'El archivo ya no existe en disco.' }
    }

    params.onProgress(2, 'Autenticando con Google Drive...')
    const auth = await getAuthenticatedClient('drive')
    const drive = google.drive({ version: 'v3', auth })

    const fileName = params.fileName?.trim() || path.basename(params.filePath)
    const fileSize = fs.statSync(params.filePath).size
    params.onProgress(5, 'Subiendo archivo a Google Drive...')

    const response = await drive.files.create(
      {
        requestBody: {
          name: fileName,
        },
        media: {
          body: fs.createReadStream(params.filePath),
        },
        fields: 'id',
      },
      {
        onUploadProgress: (evt) => {
          if (fileSize > 0 && evt.bytesRead) {
            const pct = Math.min(95, Math.max(5, Math.round((evt.bytesRead / fileSize) * 100)))
            params.onProgress(pct, `Subiendo a Google Drive (${pct}%)...`)
          }
        },
      }
    )

    const fileId = response.data.id
    if (!fileId) {
      return { success: false, error: 'Google Drive no devolvió un ID de archivo válido.' }
    }

    params.onProgress(97, 'Generando enlace compartible...')
    await drive.permissions.create({
      fileId,
      requestBody: {
        role: 'reader',
        type: 'anyone',
      },
    })

    const url = `https://drive.google.com/file/d/${fileId}/view?usp=sharing`
    addUploadHistory('drive', fileName, url)
    params.onProgress(100, 'Enlace listo')
    return { success: true, url }
  } catch (err) {
    return { success: false, error: formatGoogleError(err) }
  }
}
