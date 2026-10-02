import Link from "next/link";
import Map from "@/components/Map";
import { listPlaces, listSheets } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [places, sheets] = await Promise.all([listPlaces(), listSheets()]);
  return (
    <>
      <Map places={places} />
      <h2>去過的地方（{places.length}）</h2>
      {places.length === 0 && <p className="muted">還沒有地點。<Link href="/places/new">新增第一個地點</Link>，或丟一張照片讓系統讀取位置。</p>}
      {places.map((p) => (
        <Link key={p.id} href={`/places/${p.id}`} style={{ textDecoration: "none", color: "inherit" }}>
          <div className="card">
            <b>{p.name}</b> <span className="tag">{p.category}</span>
            <div className="muted">{sheets.filter((s) => s.placeId === p.id).length} 張活動單</div>
          </div>
        </Link>
      ))}
    </>
  );
}
