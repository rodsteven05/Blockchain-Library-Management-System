import { defineConfig } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used â€“ do not remove them
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '0.0.0.0',
    open: 'chrome',
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
    headers: {
      // Development-only CSP with unsafe-eval for Vite HMR
      // Production uses strict CSP from firebase.json / index.html meta tag
      'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-eval' 'unsafe-inline' 'wasm-unsafe-eval' https://www.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https: http://books.google.com https://books.google.com https://books.googleusercontent.com; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://*.googleapis.com wss://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://*.firebase.googleapis.com https://cdn.jsdelivr.net https://unpkg.com https://openlibrary.org https://covers.openlibrary.org https://www.google-analytics.com https://analytics.google.com https://www.google.com https://api.crossref.org https://securetoken.googleapis.com https://identitytoolkit.googleapis.com https://firestore.googleapis.com; worker-src blob:; object-src 'none'; frame-src 'self' https://*.firebaseapp.com;",
    },
  },

  // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
  assetsInclude: ['**/*.svg', '**/*.csv'],
})
