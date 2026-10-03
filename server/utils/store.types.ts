import type { Feedback, Photo, Place, Sheet } from "../../shared/types";

export type NewSheet = Omit<Sheet, "id" | "createdAt"> & { id?: string };

/** The one persistence seam. Implemented by fileStore (local demo) and supabaseStore (per-user, RLS). */
export interface Store {
  listPlaces(): Promise<Place[]>;
  getPlace(id: string): Promise<Place | null>;
  createPlace(input: Omit<Place, "id" | "createdAt">): Promise<Place>;
  listPhotos(placeId: string): Promise<Photo[]>;
  addPhoto(placeId: string, bytes: Buffer, ext: string, takenAt?: string): Promise<Photo>;
  readPhoto(file: string): Promise<{ data: Buffer; ext: string } | null>;
  listSheets(placeId?: string): Promise<Sheet[]>;
  getSheet(id: string): Promise<Sheet | null>;
  /** Works without a logged-in user: this is how a Share link is opened. */
  getSheetByToken(token: string): Promise<Sheet | null>;
  saveSheet(sheet: NewSheet): Promise<Sheet>;
  shareSheet(id: string): Promise<Sheet | null>;
  /** 傳承 of one of my own sheets. */
  inheritSheet(id: string): Promise<Sheet | null>;
  /** 傳承 of a sheet someone shared with me (needs a logged-in user). */
  inheritShared(token: string): Promise<Sheet | null>;
  listFeedback(placeId: string, ageBand?: string): Promise<Feedback[]>;
  setFeedback(fb: Omit<Feedback, "id" | "createdAt">): Promise<Feedback>;
}
