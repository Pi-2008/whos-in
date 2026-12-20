import { PublicProfile } from "@/components/profile/PublicProfile";

export default async function Page({ params }: { params: Promise<{ username: string }> }) {
  return <PublicProfile username={(await params).username} />;
}
