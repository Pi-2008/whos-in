"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { IsoScene, layoutGrid, type IsoCell } from "./IsoScene";
import { IsoSticker } from "./IsoSticker";
import { PlusMenu } from "./PlusMenu";
import { LeaveCommunityDialog } from "@/components/community/LeaveCommunityDialog";
import { useJoinedCommunities } from "@/hooks/useJoinedCommunities";

export function CommunitiesScene() {
  const router = useRouter();
  const { communities, refresh } = useJoinedCommunities();
  const [binFor, setBinFor] = useState<string | null>(null);
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const [plusOpen, setPlusOpen] = useState(false);

  const items: { key: string; node: (delay: number) => React.ReactNode }[] = [
    { key: "mine", node: (d) => <IsoSticker label="My Communities" icon="👑" hue={45} delay={d} onActivate={() => router.push("/communities/mine")} /> },
    { key: "rooms", node: (d) => <IsoSticker label="My Rooms" icon="🚪" hue={150} delay={d} onActivate={() => router.push("/rooms/mine")} /> },
    ...communities.map((c) => ({
      key: c.id,
      node: (d: number) => (
        <IsoSticker label={c.name} imageUrl={c.logoUrl} delay={d}
          onActivate={() => router.push(`/communities/${c.id}`)}
          onLongPress={() => setBinFor(c.id)} showBin={binFor === c.id} onBin={() => setLeavingId(c.id)} />
      ),
    })),
    { key: "plus", node: (d) => <IsoSticker label="Add" icon="＋" hue={285} zoom={false} delay={d} onActivate={() => setPlusOpen(true)} /> },
  ];

  const pos = layoutGrid(items.length, 3);
  const cells: IsoCell[] = items.map((it, i) => ({ key: it.key, ...pos[i], node: it.node(i * 350) }));
  const target = communities.find((c) => c.id === leavingId);

  return (
    <>
      <IsoScene cells={cells} pannable onBackgroundClick={() => setBinFor(null)} />
      {plusOpen && <PlusMenu onClose={() => setPlusOpen(false)} />}
      {target && (
        <LeaveCommunityDialog community={target} onClose={() => setLeavingId(null)}
          onDone={() => { setLeavingId(null); setBinFor(null); refresh(); }} />
      )}
    </>
  );
}
