# 0001 Nuxt (Vue) + Supabase + Claude + Leaflet

Nuxt 4 (Vue 3, Nitro server routes) deployable to Vercel/Node; Supabase for auth, Postgres (RLS) and photo storage (not wired yet); Claude (vision, forced tool call for structured output) for generating Sheets; Leaflet + OpenStreetMap for the map (no API key). Printing is browser print CSS ("Save as PDF"), not server-side PDF.

Originally scaffolded with Next.js; switched to Nuxt because the owner knows Vue. Domain logic (`shared/types.ts`, `server/utils/store.ts`, `server/utils/generate.ts`) was ported unchanged.

All persistence goes through `server/utils/store.ts`. When Supabase env vars are absent a single-user JSON-file store is used (`DATA_DIR`, default `./data`). Without `ANTHROPIC_API_KEY`, generation returns a deterministic template Sheet.
