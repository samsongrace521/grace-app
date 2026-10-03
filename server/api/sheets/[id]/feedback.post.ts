import { z } from "zod";

const Input = z.object({ missionTitle: z.string(), rating: z.enum(["fun", "ok", "bad"]), note: z.string().default("") });
export default defineEventHandler(async (event) => {
  const store = await getStore(event);
  const sheet = await store.getSheet(getRouterParam(event, "id")!);
  if (!sheet) throw createError({ statusCode: 404, statusMessage: "not found" });
  const parsed = Input.safeParse(await readBody(event));
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.message });
  return store.setFeedback({ ...parsed.data, sheetId: sheet.id, placeId: sheet.placeId, ageBand: sheet.ageBand });
});
