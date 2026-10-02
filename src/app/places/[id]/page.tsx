import Link from "next/link";
import { notFound } from "next/navigation";
import PlaceActions from "@/components/PlaceActions";
import { getPlace, listPhotos, listSheets } from "@/lib/store";
import { AGE_LABEL } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function PlacePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const place = await getPlace(id);
  if (!place) notFound();
  const [photos, sheets] = await Promise.all([listPhotos(id), listSheets(id)]);
  return (
    <>
      <h2>{place.name} <span className="tag">{place.category}</span></h2>
      {place.notes && <p>{place.notes}</p>}
      <div className="card">
        <b>照片（{photos.length}）</b>
        <div className="photos">{photos.map((p) => <img key={p.id} src={`/api/photos/${p.file}`} alt="" />)}</div>
        <PlaceActions placeId={id} />
      </div>
      <h3>活動單</h3>
      {sheets.length === 0 && <p className="muted">還沒有活動單，選一個年齡層來生成。</p>}
      {sheets.map((s) => (
        <Link key={s.id} href={`/sheets/${s.id}`} style={{ textDecoration: "none", color: "inherit" }}>
          <div className="card"><b>{s.title}</b> <span className="tag">{AGE_LABEL[s.ageBand]}</span>
            <div className="muted">{s.missions.length} 項任務 · {s.source === "ai" ? "AI 生成" : s.source === "inherited" ? "傳承自他人" : s.source === "template" ? "範本" : "手動"}</div></div>
        </Link>
      ))}
    </>
  );
}
