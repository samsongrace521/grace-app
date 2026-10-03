export default defineEventHandler(async (event) => {
  const s = await (await getStore(event)).shareSheet(getRouterParam(event, "id")!);
  if (!s) throw createError({ statusCode: 404, statusMessage: "not found" });
  return { token: s.shareToken };
});
