import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

export function createSiteModuleLoader() {
  const root = fileURLToPath(new URL('../', import.meta.url))
  return createServer({
    root,
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  })
}
