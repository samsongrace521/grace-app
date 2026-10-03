// Per-user Store on Supabase. Runs with the caller's own session, so Row Level Security
// (supabase/migrations/0001_init.sql) is what keeps one family's data from another's.
import { randomBytes, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Feedback, Photo, Place, Sheet } from "../../shared/types";
import type { NewSheet, Store } from "./store.types";

const place = (r: any): Place => ({ id: r.id, name: r.name, category: r.category, lat: r.lat, lng: r.lng, notes: r.notes, createdAt: r.created_at });
const photo = (r: any): Photo => ({ id: r.id, placeId: r.place_id, file: r.file, takenAt: r.taken_at, caption: r.caption });
const sheet = (r: any): Sheet => ({
  id: r.id, placeId: r.place_id, ageBand: r.age_band, title: r.title, intro: r.intro, missions: r.missions,
  parentId: r.parent_id, shareToken: r.share_token, source: r.source, createdAt: r.created_at,
});
const feedback = (r: any): Feedback => ({
  id: r.id, sheetId: r.sheet_id, placeId: r.place_id, ageBand: r.age_band, missionTitle: r.mission_title,
  rating: r.rating, note: r.note, createdAt: r.created_at,
});

function ok<T>(res: { data: T; error: { message: string; code?: string } | null }): T {
  if (res.error) {
    const status = res.error.code === "28000" ? 401 : res.error.code === "P0002" ? 404 : 500;
    throw createError({ statusCode: status, statusMessage: res.error.message });
  }
  return res.data;
}

export function createSupabaseStore(db: SupabaseClient, userId: string | null): Store {
  const needUser = () => {
    if (!userId) throw createError({ statusCode: 401, statusMessage: "請先登入" });
    return userId;
  };
  const store: Store = {
    async listPlaces() { return ok(await db.from("places").select("*").order("created_at")).map(place); },
    async getPlace(id) { const r = ok(await db.from("places").select("*").eq("id", id).maybeSingle()); return r ? place(r) : null; },
    async createPlace(i) { return place(ok(await db.from("places").insert(i).select().single())); },

    async listPhotos(placeId) { return ok(await db.from("photos").select("*").eq("place_id", placeId).order("taken_at")).map(photo); },
    async addPhoto(placeId, bytes, ext, takenAt) {
      const uid = needUser();
      const safeExt = /^[a-z0-9]{1,5}$/i.test(ext) ? ext.toLowerCase() : "jpg";
      const file = `${uid}/${randomUUID()}.${safeExt}`;
      const up = await db.storage.from("photos").upload(file, bytes, { contentType: `image/${safeExt === "jpg" ? "jpeg" : safeExt}` });
      if (up.error) throw createError({ statusCode: 500, statusMessage: up.error.message });
      return photo(ok(await db.from("photos").insert({ place_id: placeId, file, ...(takenAt && { taken_at: takenAt }) }).select().single()));
    },
    async readPhoto(file) {
      const res = await db.storage.from("photos").download(file);
      if (res.error || !res.data) return null;
      return { data: Buffer.from(await res.data.arrayBuffer()), ext: file.split(".").pop() ?? "jpg" };
    },

    async listSheets(placeId) {
      let q = db.from("sheets").select("*").order("created_at");
      if (placeId) q = q.eq("place_id", placeId);
      return ok(await q).map(sheet);
    },
    async getSheet(id) { const r = ok(await db.from("sheets").select("*").eq("id", id).maybeSingle()); return r ? sheet(r) : null; },
    async getSheetByToken(token) { const r = ok(await db.rpc("get_shared_sheet", { p_token: token })) as any[]; return r?.[0] ? sheet(r[0]) : null; },
    async saveSheet(s: NewSheet) {
      const row = {
        place_id: s.placeId, age_band: s.ageBand, title: s.title, intro: s.intro, missions: s.missions,
        parent_id: s.parentId, share_token: s.shareToken, source: s.source,
      };
      return sheet(s.id
        ? ok(await db.from("sheets").update(row).eq("id", s.id).select().single())
        : ok(await db.from("sheets").insert(row).select().single()));
    },
    async shareSheet(id) {
      const cur = await store.getSheet(id);
      if (!cur) return null;
      if (cur.shareToken) return cur;
      return sheet(ok(await db.from("sheets").update({ share_token: randomBytes(12).toString("base64url") }).eq("id", id).select().single()));
    },
    async inheritSheet(id) {
      const src = await store.getSheet(id);
      if (!src) return null;
      return store.saveSheet({
        ...src, id: undefined, shareToken: null, parentId: src.id, source: "inherited",
        missions: src.missions.map((m) => ({ ...m, id: randomUUID() })),
      });
    },
    async inheritShared(token) {
      needUser();
      const r = ok(await db.rpc("inherit_shared_sheet", { p_token: token }));
      return r ? sheet(r) : null;
    },

    async listFeedback(placeId, ageBand) {
      let q = db.from("feedback").select("*").eq("place_id", placeId);
      if (ageBand) q = q.eq("age_band", ageBand);
      return ok(await q).map(feedback);
    },
    async setFeedback(f) {
      return feedback(ok(await db.from("feedback").upsert(
        { sheet_id: f.sheetId, place_id: f.placeId, age_band: f.ageBand, mission_title: f.missionTitle, rating: f.rating, note: f.note },
        { onConflict: "sheet_id,mission_title" },
      ).select().single()));
    },
  };
  return store;
}
