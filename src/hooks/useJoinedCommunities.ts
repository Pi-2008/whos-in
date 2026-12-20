"use client";
import { useCallback, useEffect, useState } from "react";
import { call } from "@/lib/api";

export type CommunitySticker = { id: string; name: string; logoUrl?: string | null; role: "owner" | "co_owner" | "member" };

/** Real joined-communities data (Phase 3). `refresh` re-fetches after leave/delete. */
export function useJoinedCommunities() {
  const [communities, setCommunities] = useState<CommunitySticker[]>([]);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    const r = await call<{ communities: CommunitySticker[] }>("/api/communities?scope=joined");
    if (r.ok) setCommunities(r.data.communities);
    setLoading(false);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  return { communities, loading, refresh };
}
