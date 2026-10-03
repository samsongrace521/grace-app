import { randomUUID } from "node:crypto";
import { z } from "zod";
import { generateSheet, type PhotoInput } from "../utils/generate";
import { AgeBand } from "../../shared/types";

const Input = z.object({ placeId: z.string(), ageBand: AgeBand });

export default defineEventHandler(async (event) => {
  const store = await getStore(event);
  const parsed = Input.safeParse(await readBody(event));
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.message });
  const { placeId, ageBand } = parsed.data;
  const place = await store.getPlace(placeId);
  if (!place) throw createError({ statusCode: 404, statusMessage: "place not found" });
  try {
    const photos: PhotoInput[] = [];
    for (const p of (await store.listPhotos(placeId)).slice(-6)) {
      const blob = await store.readPhoto(p.file);
      if (blob) photos.push({ ext: blob.ext, base64: blob.data.toString("base64") });
    }
    const { sheet, source } = await generateSheet({
      place, band: ageBand, photos,
      feedback: await store.listFeedback(placeId, ageBand),
      previous: (await store.listSheets(placeId)).filter((s) => s.ageBand === ageBand),
    });
    const saved = await store.saveSheet({
      placeId, ageBand, title: sheet.title, intro: sheet.intro, source, parentId: null, shareToken: null,
      missions: sheet.missions.map((m) => ({ ...m, id: randomUUID() })),
    });
    setResponseStatus(event, 201);
    return saved;
  } catch (e) {
    if (typeof e === "object" && e && "statusCode" in e) throw e;
    throw createError({ statusCode: 502, statusMessage: e instanceof Error ? e.message : "generation failed" });
  }
});
