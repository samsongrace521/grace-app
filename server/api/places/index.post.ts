import { CreatePlaceInput } from "../../../shared/types";

export default defineEventHandler(async (event) => {
  const store = await getStore(event);
  const parsed = CreatePlaceInput.safeParse(await readBody(event));
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.message });
  setResponseStatus(event, 201);
  return store.createPlace(parsed.data);
});
