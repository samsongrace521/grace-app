import { inheritSheet } from "../../../utils/store";
export default defineEventHandler(async (event) => {
  const s = await inheritSheet(getRouterParam(event, "id")!);
  if (!s) throw createError({ statusCode: 404, statusMessage: "not found" });
  setResponseStatus(event, 201);
  return s;
});
