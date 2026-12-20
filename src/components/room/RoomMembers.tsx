import { Card } from "@/components/ui/Card";
import { Avatar } from "./Avatar";

export type Member = { id: string; username: string; displayName: string; contactInfo?: string; friendCount?: number; role: "owner" | "member" };

export function RoomMembers({ members, capacity, myId }: { members: Member[]; capacity: number; myId: string }) {
  return (
    <Card>
      <h2 className="mb-1 font-bold">Members ({members.length}/{capacity})</h2>
      <p className="mb-3 text-xs text-slate-400">Contact details are only visible to people in this room.</p>
      <ul className="space-y-2">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-3 rounded-xl bg-panel-2 p-3">
            <Avatar id={m.id} name={m.displayName} />
            <div className="min-w-0 flex-1">
              <div className="truncate">
                <span className="font-semibold">{m.displayName}</span> <span className="text-sm text-slate-400">@{m.username}</span>
                {m.id === myId && <span className="ml-2 text-xs text-slate-400">(you)</span>}
                {m.friendCount !== undefined && <span className="ml-2 text-xs text-slate-400">👥 {m.friendCount}</span>}
              </div>
              <div className="truncate text-sm text-slate-300">{m.contactInfo ? `📇 ${m.contactInfo}` : <span className="text-slate-500">No contact info shared</span>}</div>
            </div>
            {m.role === "owner" && <span className="shrink-0 rounded-full bg-accent/30 px-2.5 py-1 text-xs text-accent-2">👑 Creator</span>}
          </li>
        ))}
      </ul>
    </Card>
  );
}
