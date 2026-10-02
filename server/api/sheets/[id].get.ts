import { getSheet } from "../../utils/store";
export default defineEventHandler(async (event) => {
  const s = await getSheet(getRouterParam(event, "id")!);
  if (!s) throw createError({ statusCode: 404, statusMessage: "not found" });
  return s;
});
