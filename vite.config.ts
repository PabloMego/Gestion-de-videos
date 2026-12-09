import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { execFileSync } from 'node:child_process'
import { version } from './package.json'

function getBuildVersion() {
  if (process.env.KONO_VERSION) return version
  let revision = process.env.GITHUB_SHA?.slice(0, 10)
  if (!revision) {
    try {
      revision = execFileSync('git', ['rev-parse', '--short=10', 'HEAD'], {
        cwd: __dirname,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
    } catch {
      return version
    }
  }
  return `${version}+${revision}`
}

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(getBuildVersion()),
  },
  base: './',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
})
