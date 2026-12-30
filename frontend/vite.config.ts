import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig(({ mode }) => ({
  base: './',
  server:
    mode === 'connected'
      ? { proxy: { '/api': { target: 'http://127.0.0.1:8000', changeOrigin: true } } }
      : undefined,
  plugins: [react(), ...(mode === 'standalone' ? [viteSingleFile()] : [])],
}))
