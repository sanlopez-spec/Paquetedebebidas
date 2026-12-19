import { defineConfig } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'


function figmaAssetResolver() {
  return {
    name: 'figma-asset-resolver',
    resolveId(id) {
      if (id.startsWith('figma:asset/')) {
        const filename = id.replace('figma:asset/', '')
        return path.resolve(__dirname, 'src/assets', filename)
      }
    },
  }
}

export default defineConfig({
  plugins: [
    figmaAssetResolver(),
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
    },
  },

  // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
  assetsInclude: ['**/*.svg', '**/*.csv'],

  // cuatro páginas: el sitio (index.html), el club (club.html: la misma app, con la vista previa del club al compartir el link)
  // y la de "Voy / No voy" de los mails (respuesta.html, sin scripts de medición)
  // y la hoja de ruta del Admin (avances.html, también sin scripts de medición)
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        club: path.resolve(__dirname, 'club.html'),
        respuesta: path.resolve(__dirname, 'respuesta.html'),
        avances: path.resolve(__dirname, 'avances.html'),
      },
    },
  },

  server: {
    allowedHosts: ['.trycloudflare.com'],
  },
})
