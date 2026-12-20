"use client";
import { useRouter } from "next/navigation";
import { IsoScene, layoutGrid } from "./IsoScene";
import { IsoSticker } from "./IsoSticker";

const ITEMS = [
  { label: "Profile", icon: "👤", hue: 265, href: "/profile" },
  { label: "Communities", icon: "🌐", hue: 190, href: "/communities" },
  { label: "Notifications", icon: "🔔", hue: 35, href: "/notifications" },
  { label: "Settings", icon: "⚙️", hue: 330, href: "/settings" },
];

export function HomeScene() {
  const router = useRouter();
  const pos = layoutGrid(ITEMS.length, 2);
  return (
    <IsoScene cells={ITEMS.map((it, i) => ({
      key: it.label, ...pos[i],
      node: <IsoSticker label={it.label} icon={it.icon} hue={it.hue} size={130} delay={i * 400} onActivate={() => router.push(it.href)} />,
    }))} />
  );
}
