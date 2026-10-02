import { NextResponse } from "next/server";
import { z } from "zod";
import { getSheet, saveSheet } from "@/lib/store";
import { Mission } from "@/lib/types";

const Patch = z.object({ title: z.string().optional(), intro: z.string().optional(), missions: z.array(Mission).optional() });
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const cur = await getSheet(id);
  if (!cur) return NextResponse.json({ error: "not found" }, { status: 404 });
  const parsed = Patch.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  return NextResponse.json(await saveSheet({ ...cur, ...parsed.data }));
}
