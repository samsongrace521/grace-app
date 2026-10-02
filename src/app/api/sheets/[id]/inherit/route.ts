import { NextResponse } from "next/server";
import { inheritSheet } from "@/lib/store";

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await inheritSheet((await params).id);
  return s ? NextResponse.json(s, { status: 201 }) : NextResponse.json({ error: "not found" }, { status: 404 });
}
