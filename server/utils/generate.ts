import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { UPLOADS } from "./store";
import { AGE_LABEL, GeneratedSheet, MISSION_KINDS, type AgeBand, type Feedback, type Photo, type Place, type Sheet } from "../../shared/types";

const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5";

const BAND_GUIDE: Record<AgeBand, string> = {
  preschool:
    "3-5歲。每則說明最多一句、用最簡單的詞；以顏色、形狀、摸/聞/聽等感官任務為主；家長會唸給孩子聽。5-6項任務。",
  lower:
    "6-8歲。一到兩句、可自己閱讀；找東西、數數量、簡單比較、畫一畫；可有一項扮演角色的任務。6-7項任務。",
  upper:
    "9-12歲。可含觀察紀錄、為什麼的提問、帶領/照顧弟妹的角色任務、守護環境與安全責任；7-8項任務。",
};

const SYSTEM = `你是親子出遊活動設計師，為家長設計「可列印的尋寶活動單」，語言為繁體中文（台灣用語）。
風格參考「森林小嚮導任命書」：孩子被賦予角色（嚮導/實習生），任務用口語、帶一句家長可以直接說的台詞，例如：
- 指出「變色魔法花」(鴛鴦茉莉)，請姊姊摸摸看葉子，問她：「是不是毛毛的？」
- 指出「巨大綠愛心」(姑婆芋)，提醒：「這只能看，不能摸喔！」
設計原則：
1. 任務必須能從照片或地點資訊「確實看得到」，不要憑空捏造展品或植物；不確定就用泛稱（如「一棵很高的樹」）。
2. 每項任務是一個可勾選的動作，不是長篇說明。
3. 混合任務類型（${MISSION_KINDS.join("、")}），至少一項 safety（安全/愛護環境）。
4. 若有「過去回饋」：模仿 fun 的任務型態，避免或改寫 bad 的任務，不要重複相同任務。
5. 不要要求孩子離開步道、觸摸危險或不明動植物、接近水邊或高處邊緣。`;

const jsonSchema = z.toJSONSchema(GeneratedSheet) as Record<string, unknown>;

function mediaType(file: string) {
  const ext = path.extname(file).slice(1).toLowerCase();
  return ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : ext === "gif" ? "image/gif" : "image/jpeg";
}

export function templateSheet(place: Place, band: AgeBand): GeneratedSheet {
  const kids = band === "preschool" ? "小小探險家" : band === "lower" ? "小嚮導" : "高年級實習生";
  return {
    title: `${place.name} ${kids}任務單`,
    intro: `今天你是「${kids}」！跟著爸爸媽媽一起探索${place.name}，完成每一項任務就打勾。`,
    missions: [
      { kind: "find", title: "找一個紅色的東西", instruction: "找到後指給大人看，說說它是什麼。" },
      { kind: "observe", title: "數一數", instruction: "數數看這裡有幾個你覺得最特別的東西。" },
      { kind: "command", title: "發號施令", instruction: "選一個你覺得最美的地方停下來，跟大家說：「你們看！這裡很美！」" },
      { kind: "draw", title: "畫下來", instruction: "把你最喜歡的東西畫在背面。" },
      { kind: "safety", title: "愛護環境", instruction: "只看不摸不認識的東西；看到垃圾請告訴大人。" },
    ],
  };
}

export async function generateSheet(args: {
  place: Place; band: AgeBand; photos: Photo[]; feedback: Feedback[]; previous: Sheet[];
}): Promise<{ sheet: GeneratedSheet; source: "ai" | "template" }> {
  const { place, band, photos, feedback, previous } = args;
  if (!process.env.ANTHROPIC_API_KEY) return { sheet: templateSheet(place, band), source: "template" };

  const images = photos.slice(-6).flatMap((p) => {
    try {
      const data = fs.readFileSync(path.join(UPLOADS, p.file)).toString("base64");
      return [{ type: "image" as const, source: { type: "base64" as const, media_type: mediaType(p.file) as "image/jpeg", data } }];
    } catch { return []; }
  });

  const past = feedback.map((f) => `- [${f.rating}] ${f.missionTitle}${f.note ? `：${f.note}` : ""}`).join("\n");
  const prev = previous.slice(-2).map((s) => `「${s.title}」: ${s.missions.map((m) => m.title).join("、")}`).join("\n");
  const text = [
    `地點：${place.name}（${place.category}）`,
    place.notes && `家長備註：${place.notes}`,
    `年齡層：${AGE_LABEL[band]}。${BAND_GUIDE[band]}`,
    images.length ? `附上 ${images.length} 張現場照片，請依照片內容設計任務。` : "沒有照片，請只依地點名稱與備註設計，避免具體到無法確認的事物。",
    past && `過去回饋：\n${past}`,
    prev && `先前產出過的活動單（避免重複）：\n${prev}`,
  ].filter(Boolean).join("\n\n");

  const client = new Anthropic();
  const res = await client.messages.create({
    model: MODEL, max_tokens: 4000, system: SYSTEM,
    tools: [{ name: "submit_sheet", description: "提交活動單", input_schema: jsonSchema as Anthropic.Tool.InputSchema }],
    tool_choice: { type: "tool", name: "submit_sheet" },
    messages: [{ role: "user", content: [...images, { type: "text", text }] }],
  });
  const block = res.content.find((b) => b.type === "tool_use");
  if (!block || block.type !== "tool_use") throw new Error("Model returned no sheet");
  return { sheet: GeneratedSheet.parse(block.input), source: "ai" };
}
