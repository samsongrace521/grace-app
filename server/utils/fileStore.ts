// Local single-user JSON-file Store, used when Supabase is not configured (demo / offline).
import fs from "node:fs";
import path from "node:path";
import { randomUUID, randomBytes } from "node:crypto";
import type { Feedback, Photo, Place, Sheet } from "../../shared/types";
import type { Store } from "./store.types";

const DIR = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
const DB = path.join(DIR, "db.json");
const UPLOADS = path.join(DIR, "uploads");

type Db = { places: Place[]; photos: Photo[]; sheets: Sheet[]; feedback: Feedback[] };

function read(): Db {
  try { return JSON.parse(fs.readFileSync(DB, "utf8")); }
  catch { return { places: [], photos: [], sheets: [], feedback: [] }; }
}
function write(db: Db) {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(DB, JSON.stringify(db, null, 2));
}
const now = () => new Date().toISOString();

export const listPlaces = async () => read().places;
export const getPlace = async (id: string) => read().places.find((p) => p.id === id) ?? null;
export async function createPlace(input: Omit<Place, "id" | "createdAt">) {
  const db = read();
  const place: Place = { ...input, id: randomUUID(), createdAt: now() };
  db.places.push(place); write(db); return place;
}

export const listPhotos = async (placeId: string) => read().photos.filter((p) => p.placeId === placeId);
export async function addPhoto(placeId: string, bytes: Buffer, ext: string, takenAt?: string) {
  const safeExt = /^[a-z0-9]{1,5}$/i.test(ext) ? ext.toLowerCase() : "jpg";
  const file = `${randomUUID()}.${safeExt}`;
  fs.mkdirSync(UPLOADS, { recursive: true });
  fs.writeFileSync(path.join(UPLOADS, file), bytes);
  const db = read();
  const photo: Photo = { id: randomUUID(), placeId, file, takenAt: takenAt ?? now(), caption: "" };
  db.photos.push(photo); write(db); return photo;
}

export const listSheets = async (placeId?: string) =>
  read().sheets.filter((s) => !placeId || s.placeId === placeId);
export const getSheet = async (id: string) => read().sheets.find((s) => s.id === id) ?? null;
export const getSheetByToken = async (token: string) =>
  read().sheets.find((s) => s.shareToken === token) ?? null;
export async function saveSheet(sheet: Omit<Sheet, "id" | "createdAt"> & { id?: string }) {
  const db = read();
  const i = sheet.id ? db.sheets.findIndex((s) => s.id === sheet.id) : -1;
  if (i >= 0) { db.sheets[i] = { ...db.sheets[i], ...sheet } as Sheet; write(db); return db.sheets[i]; }
  const created: Sheet = { ...sheet, id: randomUUID(), createdAt: now() } as Sheet;
  db.sheets.push(created); write(db); return created;
}
export async function shareSheet(id: string) {
  const db = read();
  const s = db.sheets.find((x) => x.id === id);
  if (!s) return null;
  s.shareToken ??= randomBytes(12).toString("base64url");
  write(db); return s;
}
/** 傳承: copy into the library as a new Sheet that remembers its parent. */
export async function inheritSheet(id: string, intoPlaceId?: string) {
  const src = await getSheet(id);
  if (!src) return null;
  return saveSheet({
    ...src, id: undefined, shareToken: null, parentId: src.id, source: "inherited",
    placeId: intoPlaceId ?? src.placeId,
    missions: src.missions.map((m) => ({ ...m, id: randomUUID() })),
  });
}

export const listFeedback = async (placeId: string, ageBand?: string) =>
  read().feedback.filter((f) => f.placeId === placeId && (!ageBand || f.ageBand === ageBand));
export async function setFeedback(fb: Omit<Feedback, "id" | "createdAt">) {
  const db = read();
  db.feedback = db.feedback.filter((f) => !(f.sheetId === fb.sheetId && f.missionTitle === fb.missionTitle));
  const created: Feedback = { ...fb, id: randomUUID(), createdAt: now() };
  db.feedback.push(created); write(db); return created;
}

export async function readPhoto(file: string) {
  if (file !== path.basename(file)) return null;
  try { return { data: fs.readFileSync(path.join(UPLOADS, file)), ext: path.extname(file).slice(1) }; }
  catch { return null; }
}
export const inheritShared = async (token: string) => {
  const src = await getSheetByToken(token);
  return src ? inheritSheet(src.id) : null;
};

export const fileStore: Store = {
  listPlaces, getPlace, createPlace, listPhotos, addPhoto, readPhoto, listSheets, getSheet,
  getSheetByToken, saveSheet, shareSheet, inheritSheet, inheritShared, listFeedback, setFeedback,
};
