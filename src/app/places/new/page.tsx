"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Map from "@/components/Map";

export default function NewPlace() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [category, setCategory] = useState("自然");
  const [notes, setNotes] = useState("");
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function onFiles(list: FileList | null) {
    const fs = Array.from(list ?? []);
    setFiles(fs);
    if (!pos) {
      const exifr = (await import("exifr")).default;
      for (const f of fs) {
        const gps = await exifr.gps(f).catch(() => null);
        if (gps) { setPos({ lat: gps.latitude, lng: gps.longitude }); setMsg("已從照片讀取到拍攝位置，可再點地圖微調"); return; }
      }
      if (fs.length) setMsg("照片沒有位置資訊，請在地圖上點選地點");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!pos) return setMsg("請先在地圖上點選地點，或上傳含位置的照片");
    setBusy(true);
    try {
      const r = await fetch("/api/places", { method: "POST", body: JSON.stringify({ name, category, notes, ...pos }) });
      if (!r.ok) throw new Error((await r.json()).error);
      const place = await r.json();
      if (files.length) {
        const fd = new FormData();
        files.forEach((f) => fd.append("files", f));
        const up = await fetch(`/api/places/${place.id}/photos`, { method: "POST", body: fd });
        if (!up.ok) throw new Error((await up.json()).error);
      }
      router.push(`/places/${place.id}`);
    } catch (err) { setMsg(err instanceof Error ? err.message : "失敗"); setBusy(false); }
  }

  return (
    <form onSubmit={submit}>
      <h2>新增地點</h2>
      <label>照片（可多張；有 GPS 會自動定位）</label>
      <input type="file" accept="image/*" multiple onChange={(e) => onFiles(e.target.files)} />
      <label>地圖（點一下選位置）</label>
      <Map picked={pos} onPick={setPos} />
      <label>名稱</label><input required value={name} onChange={(e) => setName(e.target.value)} placeholder="例：國立歷史博物館" />
      <label>類型</label>
      <select value={category} onChange={(e) => setCategory(e.target.value)}>
        {["自然", "步道", "博物館", "公園", "動物園", "其他"].map((c) => <option key={c}>{c}</option>)}
      </select>
      <label>備註（給 AI 的提示：看得到什麼、孩子狀況）</label>
      <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
      <p className={msg ? "err" : "muted"}>{msg}</p>
      <button disabled={busy}>{busy ? "儲存中…" : "儲存地點"}</button>
    </form>
  );
}
