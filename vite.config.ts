import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  appType: 'mpa',
  plugins: [react()],
  server: { port: 5173 },
  // The homepage, and one page for each realm.
  build: { rolldownOptions: { input: ['index.html', 'adrift/index.html'] } },
})
