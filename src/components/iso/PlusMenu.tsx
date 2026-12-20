"use client";
import Link from "next/link";
import { Modal } from "@/components/ui/ConfirmDialog";

const GROUPS = [
  { title: "Community", links: [["Create Community", "/communities/new"], ["Join Community", "/communities/join"]] },
  { title: "Room", links: [["Create Room", "/rooms/new"], ["Join Room", "/rooms/join"]] },
];

export function PlusMenu({ onClose }: { onClose: () => void }) {
  return (
    <Modal onClose={onClose}>
      <h2 className="mb-3 text-lg font-bold">Add</h2>
      {GROUPS.map((g) => (
        <div key={g.title} className="mb-3">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-accent-2">{g.title}</div>
          <div className="flex flex-col gap-2">
            {g.links.map(([label, href]) => (
              <Link key={href} href={href} className="rounded-xl bg-panel-2 px-4 py-3 font-semibold hover:bg-line">{label}</Link>
            ))}
          </div>
        </div>
      ))}
    </Modal>
  );
}
