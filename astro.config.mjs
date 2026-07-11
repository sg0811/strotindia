// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// The site is pure static output for now — no server-rendered routes, so
// the @astrojs/cloudflare adapter isn't needed yet. Adding it pulled in an
// unrequested Cloudflare KV session binding with no way to fully disable it
// (only rename), which isn't part of the approved Cloudflare services list
// (Pages, D1, R2, Turnstile, Web Analytics). Deployment is handled directly
// by wrangler.jsonc's static `assets` config instead. Revisit once Phase 4
// needs server-side logic (a plain Worker fetch handler for /api/*, per the
// architecture doc's API structure, rather than this adapter).
// https://astro.build/config
export default defineConfig({
  site: 'https://strotindia.org',
  integrations: [
    sitemap({
      // Exclude once /admin exists — protected, shouldn't be indexed.
      filter: (page) => !page.includes('/admin'),
    }),
  ],
});
