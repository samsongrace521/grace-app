"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AGE_LABEL, MISSION_LABEL, type Mission, type Sheet } from "@/lib/types";

type Rating = "fun" | "ok" | "bad";

export default function SheetView({ sheet, readOnly = false }: { sheet: Sheet; readOnly?: boolean }) {
  const router = useRouter();
  const [s, setS] = useState(sheet);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [rated, setRated] = useState<Record<string, Rating>>({});
  const [editing, setEditing] = useState(false);
  const [link, setLink] = useState("");

  async function save(patch: Partial<Sheet>) {
    const r = await fetch(`/api/sheets/${s.id}`, { method: "PATCH", body: JSON.stringify(patch) });
    if (r.ok) setS(await r.json());
  }
  const editMission = (id: string, p: Partial<Mission>) => setS({ ...s, missions: s.missions.map((m) => (m.id === id ? { ...m, ...p } : m)) });
  async function rate(m: Mission, rating: Rating) {
    setRated({ ...rated, [m.id]: rating });
    await fetch(`/api/sheets/${s.id}/feedback`, { method: "POST", body: JSON.stringify({ missionTitle: m.title, rating }) });
  }
  async function share() {
    const r = await fetch(`/api/sheets/${s.id}/share`, { method: "POST" });
    const { token } = await r.json();
    setLink(`${location.origin}/s/${token}`);
  }
  async function inherit() {
    const r = await fetch(`/api/sheets/${s.id}/inherit`, { method: "POST" });
    if (r.ok) router.push(`/sheets/${(await r.json()).id}`);
  }

  return (
    <div className="sheet">
      <div className="noprint row" style={{ justifyContent: "flex-end" }}>
        <button className="alt" onClick={() => window.print()}>🖨 列印 / 存成 PDF</button>
        {!readOnly && <button className="alt" onClick={() => (editing ? (save({ title: s.title, intro: s.intro, missions: s.missions }), setEditing(false)) : setEditing(true))}>{editing ? "完成編輯" : "✏️ 編輯"}</button>}
        {!readOnly && <button className="alt" onClick={share}>🔗 分享連結</button>}
        <button className="alt" onClick={inherit}>📋 傳承（複製到我的）</button>
      </div>
      {link && <p className="noprint">唯讀連結：<input readOnly value={link} onFocus={(e) => e.target.select()} /></p>}
      <div><span className="tag">{AGE_LABEL[s.ageBand]}</span></div>
      {editing ? <input value={s.title} onChange={(e) => setS({ ...s, title: e.target.value })} /> : <h1>{s.title}</h1>}
      {editing ? <textarea rows={2} value={s.intro} onChange={(e) => setS({ ...s, intro: e.target.value })} /> : <p>{s.intro}</p>}
      {s.missions.map((m, i) => (
        <div className="mission" key={m.id}>
          <input type="checkbox" checked={!!checked[m.id]} onChange={(e) => setChecked({ ...checked, [m.id]: e.target.checked })} aria-label={`完成 ${m.title}`} />
          <div style={{ flex: 1 }}>
            {editing ? (
              <>
                <input value={m.title} onChange={(e) => editMission(m.id, { title: e.target.value })} />
                <textarea rows={2} value={m.instruction} onChange={(e) => editMission(m.id, { instruction: e.target.value })} />
                <button className="alt" onClick={() => setS({ ...s, missions: s.missions.filter((x) => x.id !== m.id) })}>刪除</button>
              </>
            ) : (
              <>
                <b>任務{i + 1}：{m.title}</b> <span className="tag">{MISSION_LABEL[m.kind]}</span>
                <div>{m.instruction}</div>
              </>
            )}
            {!readOnly && !editing && (
              <div className="noprint row muted">玩後回饋：
                {(["fun", "ok", "bad"] as const).map((r) => (
                  <button key={r} className={rated[m.id] === r ? "" : "alt"} onClick={() => rate(m, r)}>{r === "fun" ? "😄 好玩" : r === "ok" ? "😐 普通" : "😕 不行"}</button>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
      {s.parentId && <p className="muted noprint">這張活動單傳承自另一張活動單。</p>}
    </div>
  );
}
