import { NextResponse } from "next/server";
import { createPlace, listPlaces } from "@/lib/store";
import { CreatePlaceInput } from "@/lib/types";

export async function GET() { return NextResponse.json(await listPlaces()); }
export async function POST(req: Request) {
  const parsed = CreatePlaceInput.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  return NextResponse.json(await createPlace(parsed.data), { status: 201 });
}
