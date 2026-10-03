import { z } from "zod";
import { Mission } from "../../../shared/types";

const Patch = z.object({ title: z.string().optional(), intro: z.string().optional(), missions: z.array(Mission).optional() });
export default defineEventHandler(async (event) => {
  const store = await getStore(event);
  const cur = await store.getSheet(getRouterParam(event, "id")!);
  if (!cur) throw createError({ statusCode: 404, statusMessage: "not found" });
  const parsed = Patch.safeParse(await readBody(event));
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.message });
  return store.saveSheet({ ...cur, ...parsed.data });
});
