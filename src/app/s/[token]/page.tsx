import { notFound } from "next/navigation";
import SheetView from "@/components/SheetView";
import { getSheetByToken } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function SharedSheet({ params }: { params: Promise<{ token: string }> }) {
  const sheet = await getSheetByToken((await params).token);
  if (!sheet) notFound();
  return <SheetView sheet={sheet} readOnly />;
}
