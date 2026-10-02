# 0001 Next.js + Supabase + Claude + Leaflet

Next.js (App Router) on Vercel; Supabase for auth, Postgres (RLS) and photo storage; Claude (vision, structured output) for generating Sheets; Leaflet + OpenStreetMap for the map (no API key). Printing is browser print CSS ("Save as PDF"), not server-side PDF.

All persistence goes through `src/lib/store.ts`. When Supabase env vars are absent a single-user JSON-file store is used so the app runs locally without accounts. Likewise, without `ANTHROPIC_API_KEY` generation returns a deterministic template Sheet.
