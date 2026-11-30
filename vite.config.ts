import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: '/TelematicsShield-Fleet-Cyber-Physical-Anomaly-Engine-1/',
  server: {
    port: 5173,
    host: true
  }
})
