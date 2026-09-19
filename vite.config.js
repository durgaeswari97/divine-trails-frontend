import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // Self-signed HTTPS cert for local dev. This is what makes the
    // Geolocation API work when testing on a phone over the LAN — browsers
    // only allow navigator.geolocation on "secure contexts" (HTTPS or
    // localhost), and a plain http://192.168.x.x URL doesn't qualify.
    basicSsl(),
  ],
  server: {
    host: true, // same as `--host`, listens on the LAN IP too
  },
})