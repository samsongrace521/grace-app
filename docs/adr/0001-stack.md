# 0001 Nuxt (Vue) + Supabase + Claude + Leaflet

Nuxt 4 (Vue 3, Nitro server routes) deployable to Vercel/Node; Supabase for auth, Postgres (RLS) and photo storage via `@nuxtjs/supabase`; Claude (vision, forced tool call for structured output) for generating Sheets; Leaflet + OpenStreetMap for the map (no API key). Printing is browser print CSS ("Save as PDF"), not server-side PDF.

Originally scaffolded with Next.js; switched to Nuxt because the owner knows Vue. Domain logic (`shared/types.ts`, `server/utils/store.ts`, `server/utils/generate.ts`) was ported unchanged.

All persistence goes through the `Store` interface (`server/utils/store.types.ts`), obtained per request with `getStore(event)`. Two implementations:

- `fileStore` — single-user JSON file + local uploads, used when `SUPABASE_URL` is unset (demo / offline / tests).
- `supabaseStore` — runs with the *caller's own session* (publishable key, no service-role key on the server), so Row Level Security in `supabase/migrations/0001_init.sql` is the isolation boundary, not application code.

Sharing: a Sheet's `share_token` is read through the `get_shared_sheet` function (works anonymously, returns exactly one Sheet, never photos). Inheriting a shared Sheet goes through `inherit_shared_sheet` (login required): it copies the Sheet and a de-duplicated Place into the caller's library; Photos and Feedback are not copied.

Photos are downscaled in the browser (max 1600px JPEG) before upload, which keeps them under the model's 5MB image limit. Without `ANTHROPIC_API_KEY`, generation returns a deterministic template Sheet.
