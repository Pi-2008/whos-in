import { ShareLanding } from "@/components/share/ShareLanding";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ShareLanding kind="room" id={(await params).id} />;
}
