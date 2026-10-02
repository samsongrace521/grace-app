import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { generateSheet } from "@/lib/generate";
import { getPlace, listFeedback, listPhotos, listSheets, saveSheet } from "@/lib/store";
import { AgeBand } from "@/lib/types";

export const maxDuration = 60;
const Input = z.object({ placeId: z.string(), ageBand: AgeBand });

export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  const { placeId, ageBand } = parsed.data;
  const place = await getPlace(placeId);
  if (!place) return NextResponse.json({ error: "place not found" }, { status: 404 });
  try {
    const { sheet, source } = await generateSheet({
      place, band: ageBand,
      photos: await listPhotos(placeId),
      feedback: await listFeedback(placeId, ageBand),
      previous: (await listSheets(placeId)).filter((s) => s.ageBand === ageBand),
    });
    const saved = await saveSheet({
      placeId, ageBand, title: sheet.title, intro: sheet.intro, source, parentId: null, shareToken: null,
      missions: sheet.missions.map((m) => ({ ...m, id: randomUUID() })),
    });
    return NextResponse.json(saved, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "generation failed" }, { status: 502 });
  }
}
