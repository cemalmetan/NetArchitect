import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, import.meta.dirname, '')

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': path.resolve(import.meta.dirname, './src') },
    },
    // Derleme çıktısı Laravel'in public klasörüne gider; Apache/WAMP tek adresten
    // hem arayüzü hem /api'yi sunar. Geliştirme sunucusunda kök yol kullanılır.
    base: command === 'build' ? '/spa/' : '/',
    build: {
      outDir: '../backend/public/spa',
      emptyOutDir: true,
    },
    server: {
      proxy: {
        // Laravel API. WAMP sanal sunucusu için frontend/.env.local içinde
        // VITE_API_TARGET=http://net.localhost.com gibi bir değer verin.
        '/api': env.VITE_API_TARGET || 'http://localhost:8000',
      },
    },
  }
})
