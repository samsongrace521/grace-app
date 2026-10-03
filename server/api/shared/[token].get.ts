export default defineEventHandler(async (event) => {
  const s = await (await getStore(event, { anonymous: true })).getSheetByToken(getRouterParam(event, "token")!);
  if (!s) throw createError({ statusCode: 404, statusMessage: "not found" });
  // Public view: never expose the owner's place id or share token.
  return { ...s, placeId: "", shareToken: null };
});
