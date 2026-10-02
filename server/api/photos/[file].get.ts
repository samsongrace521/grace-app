import fs from "node:fs";
import path from "node:path";
import { UPLOADS } from "../../utils/store";

export default defineEventHandler((event) => {
  const file = getRouterParam(event, "file")!;
  if (file !== path.basename(file)) throw createError({ statusCode: 400 });
  try {
    const data = fs.readFileSync(path.join(UPLOADS, file));
    const ext = path.extname(file).slice(1);
    setHeader(event, "content-type", `image/${ext === "jpg" ? "jpeg" : ext}`);
    setHeader(event, "cache-control", "public, max-age=31536000, immutable");
    return data;
  } catch { throw createError({ statusCode: 404 }); }
});
