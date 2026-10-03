export default defineEventHandler(async (event) => {
  const s = await (await getStore(event)).inheritShared(getRouterParam(event, "token")!);
  if (!s) throw createError({ statusCode: 404, statusMessage: "not found" });
  setResponseStatus(event, 201);
  return s;
});
