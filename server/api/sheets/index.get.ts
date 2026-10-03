export default defineEventHandler(async (event) => (await getStore(event)).listSheets());
