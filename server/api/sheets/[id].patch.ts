import { z } from "zod";
import { getSheet, saveSheet } from "../../utils/store";
import { Mission } from "../../../shared/types";

const Patch = z.object({ title: z.string().optional(), intro: z.string().optional(), missions: z.array(Mission).optional() });
export default defineEventHandler(async (event) => {
  const cur = await getSheet(getRouterParam(event, "id")!);
  if (!cur) throw createError({ statusCode: 404, statusMessage: "not found" });
  const parsed = Patch.safeParse(await readBody(event));
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.message });
  return saveSheet({ ...cur, ...parsed.data });
});
