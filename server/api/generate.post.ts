import { randomUUID } from "node:crypto";
import { z } from "zod";
import { generateSheet } from "../utils/generate";
import { getPlace, listFeedback, listPhotos, listSheets, saveSheet } from "../utils/store";
import { AgeBand } from "../../shared/types";

const Input = z.object({ placeId: z.string(), ageBand: AgeBand });

export default defineEventHandler(async (event) => {
  const parsed = Input.safeParse(await readBody(event));
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.message });
  const { placeId, ageBand } = parsed.data;
  const place = await getPlace(placeId);
  if (!place) throw createError({ statusCode: 404, statusMessage: "place not found" });
  try {
    const { sheet, source } = await generateSheet({
      place, band: ageBand,
      photos: await listPhotos(placeId),
      feedback: await listFeedback(placeId, ageBand),
      previous: (await listSheets(placeId)).filter((s) => s.ageBand === ageBand),
    });
    const saved = await saveSheet({
      placeId, ageBand, title: sheet.title, intro: sheet.intro, source, parentId: null, shareToken: null,
      missions: sheet.missions.map((m) => ({ ...m, id: randomUUID() })),
    });
    setResponseStatus(event, 201);
    return saved;
  } catch (e) {
    throw createError({ statusCode: 502, statusMessage: e instanceof Error ? e.message : "generation failed" });
  }
});
