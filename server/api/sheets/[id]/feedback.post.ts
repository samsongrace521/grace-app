import { z } from "zod";
import { getSheet, setFeedback } from "../../../utils/store";

const Input = z.object({ missionTitle: z.string(), rating: z.enum(["fun", "ok", "bad"]), note: z.string().default("") });
export default defineEventHandler(async (event) => {
  const sheet = await getSheet(getRouterParam(event, "id")!);
  if (!sheet) throw createError({ statusCode: 404, statusMessage: "not found" });
  const parsed = Input.safeParse(await readBody(event));
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.message });
  return setFeedback({ ...parsed.data, sheetId: sheet.id, placeId: sheet.placeId, ageBand: sheet.ageBand });
});
