import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { seo } from './vite.seo'

export default defineConfig({
  plugins: [react(), tailwindcss(), seo()],
  build: {
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      input: ['index.html', '404.html'],
      output: {
        // The rest is split by the dynamic imports in App.tsx (loading screen / page / effects).
        // Libraries get their own files so an edit to the site doesn't make visitors download them
        // again. Not recursively: that would pull React into the 3D file, and the loading screen
        // would have to wait for it.
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: 'react', test: /node_modules\/(react|react-dom|scheduler)\// },
            { name: 'three', test: /node_modules\/three\// },
          ],
        },
      },
    },
  },
})
