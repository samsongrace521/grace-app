const MAX = 12 * 1024 * 1024;
export default defineEventHandler(async (event) => {
  const store = await getStore(event);
  const id = getRouterParam(event, "id")!;
  if (!(await store.getPlace(id))) throw createError({ statusCode: 404, statusMessage: "not found" });
  const parts = (await readMultipartFormData(event)) ?? [];
  const out = [];
  for (const f of parts) {
    if (f.name !== "files" || !f.type?.startsWith("image/")) continue;
    if (f.data.length > MAX) throw createError({ statusCode: 413, statusMessage: "photo too large (12MB max)" });
    out.push(await store.addPhoto(id, f.data, (f.filename ?? "").split(".").pop() ?? "jpg"));
  }
  setResponseStatus(event, 201);
  return out;
});
