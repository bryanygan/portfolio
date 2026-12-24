// astro.config.mjs
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwind from '@astrojs/tailwind';
import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';

// Changes when any picture or model in public/vinyl does. See src/components/vinyl/art.ts.
// The concert clips are not served from here.
const art = createHash('sha256');
for (const file of readdirSync('public/vinyl', { recursive: true, withFileTypes: true })
  .filter(f => f.isFile() && !f.name.endsWith('.mp4'))
  .map(f => `${f.parentPath}/${f.name}`.replaceAll('\\', '/')).sort()) art.update(file).update(readFileSync(file));

export default defineConfig({
  site: 'https://bryangan.com',
  vite: {
    define: { __ART__: JSON.stringify(art.digest('hex').slice(0, 10)) },
    // Builds and checks rewrite the cache, which breaks a dev server sharing it.
    cacheDir: process.argv.includes('dev') ? 'node_modules/.vite-dev' : 'node_modules/.vite',
    server: {
      host: true,
      allowedHosts: ['.ngrok-free.app', '.ngrok.io'],
    },
    resolve: {
      alias: import.meta.env.PROD
        ? {
            'react-dom/server': 'react-dom/server.edge',
          }
        : {},
    },
  },
  integrations: [
    react(),
    tailwind(),
    sitemap()
  ],
  // Pages are built ahead, so public/_headers covers them. Only the bot API runs on request.
  output: 'static',
  build: { format: 'file' },
  adapter: cloudflare(),
});