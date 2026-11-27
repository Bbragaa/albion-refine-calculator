import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: './',   // works on GitHub Pages under /<repo>/ and anywhere else
  plugins: [svelte()],
})
