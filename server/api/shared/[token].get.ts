import { getSheetByToken } from "../../utils/store";
export default defineEventHandler(async (event) => {
  const s = await getSheetByToken(getRouterParam(event, "token")!);
  if (!s) throw createError({ statusCode: 404, statusMessage: "not found" });
  return s;
});
