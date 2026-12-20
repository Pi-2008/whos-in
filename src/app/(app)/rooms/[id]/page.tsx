import { RoomHub } from "@/components/room/RoomHub";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <RoomHub id={(await params).id} />;
}
