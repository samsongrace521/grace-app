import { NextResponse } from "next/server";
import { addPhoto, getPlace } from "@/lib/store";

const MAX = 12 * 1024 * 1024;
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await getPlace(id))) return NextResponse.json({ error: "not found" }, { status: 404 });
  const form = await req.formData();
  const out = [];
  for (const f of form.getAll("files")) {
    if (!(f instanceof File) || !f.type.startsWith("image/")) continue;
    if (f.size > MAX) return NextResponse.json({ error: "photo too large (12MB max)" }, { status: 413 });
    out.push(await addPhoto(id, Buffer.from(await f.arrayBuffer()), f.name.split(".").pop() ?? "jpg"));
  }
  return NextResponse.json(out, { status: 201 });
}
