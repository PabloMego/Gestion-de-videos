// El gestor web conserva su propia sesión de administración.
// Nunca enviamos nombres, rutas locales, identificadores ni tokens en la URL.
export const REVIEW_PORTAL_URL = 'https://konostudio.vercel.app/admin/revisiones'

export function openReviewPortal(openExternalUrl: (url: string) => Promise<void>): Promise<void> {
  return openExternalUrl(REVIEW_PORTAL_URL)
}
