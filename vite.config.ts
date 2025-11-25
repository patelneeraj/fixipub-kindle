import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

// https://vite.dev/config/
export default defineConfig({
  plugins: [svelte(), VitePWA({ registerType: 'autoUpdate' })]
})
