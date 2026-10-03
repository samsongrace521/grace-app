export default defineEventHandler(async (event) => {
  const store = await getStore(event);
  const id = getRouterParam(event, "id")!;
  const place = await store.getPlace(id);
  if (!place) throw createError({ statusCode: 404, statusMessage: "not found" });
  return { place, photos: await store.listPhotos(id), sheets: await store.listSheets(id) };
});
