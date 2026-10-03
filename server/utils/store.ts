import type { H3Event } from "h3";
import { serverSupabaseClient, serverSupabaseUser } from "#supabase/server";
import { fileStore } from "./fileStore";
import { createSupabaseStore } from "./supabaseStore";
import type { Store } from "./store.types";

/**
 * The Store for this request. Demo mode (no SUPABASE_URL) uses the local JSON file store.
 * Otherwise a per-user Supabase store; `anonymous: true` allows no session (public Share links).
 */
export async function getStore(event: H3Event, opts: { anonymous?: boolean } = {}): Promise<Store> {
  if (useRuntimeConfig(event).public.demo) return fileStore;
  const db = await serverSupabaseClient(event);
  const claims = await serverSupabaseUser(event).catch(() => null);
  const userId = (claims?.sub as string | undefined) ?? null;
  if (!userId && !opts.anonymous) throw createError({ statusCode: 401, statusMessage: "請先登入" });
  return createSupabaseStore(db, userId);
}
