"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AGE_BANDS, AGE_LABEL, type AgeBand } from "@/lib/types";

export default function PlaceActions({ placeId }: { placeId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy("upload"); setErr("");
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append("files", f));
    const r = await fetch(`/api/places/${placeId}/photos`, { method: "POST", body: fd });
    if (!r.ok) setErr((await r.json()).error);
    setBusy(""); router.refresh();
  }
  async function generate(band: AgeBand) {
    setBusy(band); setErr("");
    const r = await fetch("/api/generate", { method: "POST", body: JSON.stringify({ placeId, ageBand: band }) });
    const j = await r.json();
    if (!r.ok) { setErr(j.error); setBusy(""); return; }
    router.push(`/sheets/${j.id}`);
  }
  return (
    <>
      <div className="row" style={{ marginTop: 12 }}>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
        <button className="alt" disabled={!!busy} onClick={() => input.current?.click()}>{busy === "upload" ? "上傳中…" : "＋ 加照片"}</button>
      </div>
      <p><b>生成活動單：</b></p>
      <div className="row">
        {AGE_BANDS.map((b) => <button key={b} disabled={!!busy} onClick={() => generate(b)}>{busy === b ? "生成中…" : AGE_LABEL[b]}</button>)}
      </div>
      {err && <p className="err">{err}</p>}
    </>
  );
}
