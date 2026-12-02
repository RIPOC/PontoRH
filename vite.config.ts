import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Caminhos relativos para os assets funcionarem quando o Electron carrega via file://
  base: './',
  server: { port: 5174, strictPort: true },
})
