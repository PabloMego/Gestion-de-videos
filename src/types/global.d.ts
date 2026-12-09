import type { KonoApi } from '../../electron/preload'

declare global {
  interface Window {
    konoApi: KonoApi
  }
}

export {}
