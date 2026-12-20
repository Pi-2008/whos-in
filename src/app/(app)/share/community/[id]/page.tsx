import { ShareLanding } from "@/components/share/ShareLanding";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ShareLanding kind="community" id={(await params).id} />;
}
