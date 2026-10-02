import { NextResponse } from "next/server";
import { z } from "zod";
import { getSheet, setFeedback } from "@/lib/store";

const Input = z.object({ missionTitle: z.string(), rating: z.enum(["fun", "ok", "bad"]), note: z.string().default("") });
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sheet = await getSheet((await params).id);
  if (!sheet) return NextResponse.json({ error: "not found" }, { status: 404 });
  const parsed = Input.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  return NextResponse.json(await setFeedback({ ...parsed.data, sheetId: sheet.id, placeId: sheet.placeId, ageBand: sheet.ageBand }));
}
