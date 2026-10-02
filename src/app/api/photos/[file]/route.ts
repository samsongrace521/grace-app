import fs from "node:fs";
import path from "node:path";
import { UPLOADS } from "@/lib/store";

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (file !== path.basename(file)) return new Response("bad", { status: 400 });
  try {
    const ext = path.extname(file).slice(1);
    return new Response(fs.readFileSync(path.join(UPLOADS, file)), {
      headers: { "content-type": `image/${ext === "jpg" ? "jpeg" : ext}`, "cache-control": "public, max-age=31536000, immutable" },
    });
  } catch { return new Response("not found", { status: 404 }); }
}
