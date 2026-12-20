import { notFound } from "next/navigation";
import { RoomForm } from "@/components/room/RoomForm";
import { requireUser } from "@/server/auth";
import * as rooms from "@/server/rooms";
import { HttpError } from "@/server/http";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  let d;
  try { d = rooms.detail(user.id, id); } catch (e) { if (e instanceof HttpError) notFound(); throw e; }
  if (d.myRole !== "owner") notFound();
  const { room: r } = d;
  return <RoomForm roomId={id} initial={{
    title: r.title, description: r.description, category: r.category ?? "", attributes: r.attributes, capacity: r.capacity, urgency: r.urgency, mode: r.mode, location: r.location ?? "",
    creatorAbout: r.creatorAbout, whatsappLink: r.whatsappLink ?? "", bannerKey: r.bannerKey ?? undefined, audioUrl: r.audioUrl,
    accessType: r.accessType,
  }} />;
}
