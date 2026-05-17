import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import fs from 'node:fs'

const API_PORT = process.env.DENTA_API_PORT || '8787'
const API_TARGET = process.env.DENTA_API_URL || `http://localhost:${API_PORT}`
const envLocal = path.resolve(__dirname, '../../.env.local')

if (!process.env.SARVAM_API_KEY && fs.existsSync(envLocal)) {
  const line = fs.readFileSync(envLocal, 'utf8')
    .split('\n')
    .find(row => row.startsWith('SARVAM_API_KEY='))
  if (line) process.env.SARVAM_API_KEY = line.slice('SARVAM_API_KEY='.length).trim()
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    strictPort: false,
    proxy: {
      '/api': {
        target: API_TARGET,
        changeOrigin: true,
      },
      '/sarvam-api': {
        target: 'https://api.sarvam.ai',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/sarvam-api/, ''),
        configure(proxy) {
          proxy.on('proxyReq', proxyReq => {
            if (process.env.SARVAM_API_KEY) {
              proxyReq.setHeader('api-subscription-key', process.env.SARVAM_API_KEY)
            }
          })
        },
      },
    },
  },
})
