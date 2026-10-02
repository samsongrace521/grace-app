import { NextResponse } from "next/server";
import { shareSheet } from "@/lib/store";

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await shareSheet((await params).id);
  return s ? NextResponse.json({ token: s.shareToken }) : NextResponse.json({ error: "not found" }, { status: 404 });
}
