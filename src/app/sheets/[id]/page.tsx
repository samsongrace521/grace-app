import Link from "next/link";
import { notFound } from "next/navigation";
import SheetView from "@/components/SheetView";
import { getPlace, getSheet } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function SheetPage({ params }: { params: Promise<{ id: string }> }) {
  const sheet = await getSheet((await params).id);
  if (!sheet) notFound();
  const place = await getPlace(sheet.placeId);
  return (
    <>
      {place && <p className="noprint"><Link href={`/places/${place.id}`}>← {place.name}</Link></p>}
      <SheetView sheet={sheet} />
    </>
  );
}
