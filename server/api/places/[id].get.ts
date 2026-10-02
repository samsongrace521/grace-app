import { getPlace, listPhotos, listSheets } from "../../utils/store";
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id")!;
  const place = await getPlace(id);
  if (!place) throw createError({ statusCode: 404, statusMessage: "not found" });
  return { place, photos: await listPhotos(id), sheets: await listSheets(id) };
});
