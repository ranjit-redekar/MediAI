import { defineConfig, loadEnv } from 'vite'
import { elevenLabsDemo, demoEnabled } from './server/elevenLabsDemo'
import react from '@vitejs/plugin-react'
import { copyFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * GitHub Pages serves project sites from https://<user>.github.io/<repo>/, so
 * assets need that prefix. Override with BASE_PATH when deploying elsewhere
 * (a custom domain or user site would use '/').
 */
const base = process.env.BASE_PATH ?? '/MediAI/'

/**
 * GitHub Pages has no server-side rewrite, so a deep link like /MediAI/patients
 * 404s on first load or refresh. Serving the same SPA shell as 404.html lets the
 * app boot and hand the URL to the router. `.nojekyll` stops Pages from dropping
 * Vite's `_`-prefixed asset files.
 */
function githubPagesSpaFallback() {
  return {
    name: 'github-pages-spa-fallback',
    closeBundle() {
      const outDir = resolve(__dirname, 'dist')
      copyFileSync(resolve(outDir, 'index.html'), resolve(outDir, '404.html'))
      writeFileSync(resolve(outDir, '.nojekyll'), '')
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ command, isPreview, mode }) => {
  if (mode === 'desktop') {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY) {
      const site = URL.parse(env.VITE_PUBLIC_APP_URL || '')
      if (!site || site.protocol !== 'https:' || site.username || site.password || site.hash || site.search) {
        throw new Error('Set VITE_PUBLIC_APP_URL to the public HTTPS site for invitations and account recovery.')
      }
    }
    return { base: '/', build: { outDir: 'desktop/app/renderer' }, plugins: [react()] }
  }
  const env = loadEnv(mode, process.cwd(), ['ELEVENLABS_', 'VITE_SUPABASE_'])
  const ready = command === 'serve' && !isPreview && mode === 'development' &&
    demoEnabled(env)
  return {
    define: { 'import.meta.env.ELEVENLABS_DEMO_READY': JSON.stringify(ready) },
    base: command === 'build' || isPreview ? base : '/',
    plugins: [react(), githubPagesSpaFallback(), ...(ready ? [elevenLabsDemo(env)] : [])],
  }
})
