import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const runtimeEnv = (globalThis as typeof globalThis & {
  process?: { env?: Record<string, string | undefined> }
}).process?.env ?? {}

const apiPort = Number(runtimeEnv.RAG_API_PORT || 8000)
const webPort = Number(runtimeEnv.RAG_WEB_PORT || 5173)

export default defineConfig({
  plugins: [react()],
  server: {
    port: webPort,
    strictPort: true,
    proxy: {
      '/api': `http://localhost:${apiPort}`,
      '/health': `http://localhost:${apiPort}`,
    },
  },
})
