import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: env.VITE_API_URL
        ? undefined
        : {
            '/auth': 'http://127.0.0.1:5000',
            '/run': 'http://127.0.0.1:5000',
            '/save': 'http://127.0.0.1:5000',
            '/snippets': 'http://127.0.0.1:5000',
            '/api': 'http://127.0.0.1:5000',
            '/socket.io': {
              target: 'http://127.0.0.1:5000',
              ws: true,
            },
          },
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      chunkSizeWarningLimit: 600,
    },
    preview: {
      port: 4173,
      host: true,
    },
  }
})
