import { z } from "zod";

export const AGE_BANDS = ["preschool", "lower", "upper"] as const;
export const AgeBand = z.enum(AGE_BANDS);
export type AgeBand = z.infer<typeof AgeBand>;
export const AGE_LABEL: Record<AgeBand, string> = {
  preschool: "學齡前 3-5 歲",
  lower: "低年級 6-8 歲",
  upper: "高年級 9-12 歲",
};

export const MISSION_KINDS = ["find", "observe", "command", "safety", "draw", "question"] as const;
export const MISSION_LABEL: Record<(typeof MISSION_KINDS)[number], string> = {
  find: "尋找", observe: "觀察", command: "指揮", safety: "安全", draw: "繪畫", question: "提問",
};

export const Mission = z.object({
  id: z.string(),
  kind: z.enum(MISSION_KINDS),
  title: z.string(),
  instruction: z.string(),
});
export type Mission = z.infer<typeof Mission>;

export const Place = z.object({
  id: z.string(), name: z.string(), category: z.string(),
  lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180),
  notes: z.string().default(""), createdAt: z.string(),
});
export type Place = z.infer<typeof Place>;

export const Photo = z.object({
  id: z.string(), placeId: z.string(), file: z.string(), takenAt: z.string(), caption: z.string().default(""),
});
export type Photo = z.infer<typeof Photo>;

export const Sheet = z.object({
  id: z.string(), placeId: z.string(), ageBand: AgeBand, title: z.string(), intro: z.string(),
  missions: z.array(Mission), parentId: z.string().nullable().default(null),
  shareToken: z.string().nullable().default(null),
  source: z.enum(["ai", "template", "manual", "inherited"]), createdAt: z.string(),
});
export type Sheet = z.infer<typeof Sheet>;

export const Feedback = z.object({
  id: z.string(), sheetId: z.string(), placeId: z.string(), ageBand: AgeBand,
  missionTitle: z.string(), rating: z.enum(["fun", "ok", "bad"]), note: z.string().default(""), createdAt: z.string(),
});
export type Feedback = z.infer<typeof Feedback>;

export const GeneratedSheet = z.object({
  title: z.string(),
  intro: z.string(),
  missions: z.array(Mission.omit({ id: true })).min(3).max(10),
});
export type GeneratedSheet = z.infer<typeof GeneratedSheet>;

export const CreatePlaceInput = z.object({
  name: z.string().min(1), category: z.string().default("自然"),
  lat: z.number(), lng: z.number(), notes: z.string().default(""),
});
