import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'firestore', test: /node_modules[\\/]@firebase[\\/]firestore[\\/]/, priority: 20 },
            { name: 'firebase', test: /node_modules[\\/]@firebase[\\/]/, priority: 10 },
            { name: 'transport', test: /node_modules[\\/]@firebase[\\/]webchannel-wrapper[\\/]/, priority: 30 },
          ],
        },
      },
    },
  },
})
