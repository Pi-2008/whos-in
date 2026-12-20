import { CommunityView } from "@/components/community/CommunityView";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <CommunityView id={(await params).id} />;
}
