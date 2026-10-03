export default defineEventHandler(async (event) => {
  const store = await getStore(event);
  const file = getRouterParam(event, "file") ?? "";
  if (file.split("/").includes("..")) throw createError({ statusCode: 400 });
  const photo = await store.readPhoto(file);
  if (!photo) throw createError({ statusCode: 404 });
  setHeader(event, "content-type", `image/${photo.ext === "jpg" ? "jpeg" : photo.ext}`);
  setHeader(event, "cache-control", "private, max-age=3600");
  return photo.data;
});
