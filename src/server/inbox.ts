import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema as s } from "./db";
import { HttpError } from "./http";
import { notify } from "./notify";
import type { SessionUser } from "./auth";
import { listJoined } from "./roomHub";

const jr = s.joinRequests;
const str = (v: unknown) => (typeof v === "string" && v ? v : null);

/* ---------- Turning stored notification rows into display text ---------- */
// Pending requests/invites are shown live in "Needs your action", so their stored rows are left out of the feed.
const ACTIONABLE = /join_?request|request_received|wants_to_join|co_?creator|^friend_request$/;
const RESOLVED = /expired|approv|accept|reject|declin/;
const isActionableRow = (t: string) => ACTIONABLE.test(t) && !RESOLVED.test(t);

export function describe(type: string, p: Record<string, unknown>): { icon: string; text: string; href: string | null } {
  const title = str(p.roomTitle) ?? str(p.communityName) ?? str(p.title) ?? str(p.name) ?? "a room";
  const who = str(p.fromName) ?? str(p.username) ?? str(p.requesterName) ?? "Someone";
  const roomHref = str(p.roomId) ? `/rooms/${p.roomId}` : null;
  const q = `“${title}”`;
  switch (type) {
    case "friend_accepted": return { icon: "🤝", text: `@${who} accepted your friend request`, href: `/people/${who}` };
    case "co_creator_accepted": return { icon: "👑", text: `@${who} is now a co-creator of ${q}`, href: null };
    case "co_creator_declined": return { icon: "👑", text: `@${who} declined to be a co-creator of ${q}`, href: null };
  }
  if (/expired|filled/.test(type)) return { icon: "⌛", text: `${q} filled up before your request was approved`, href: "/rooms/join" };
  if (/owner|transfer/.test(type)) return { icon: "👑", text: `@${who} made you the owner of ${q}`, href: roomHref };
  if (/remov/.test(type)) return { icon: "🚪", text: `You were removed from ${q}`, href: null };
  if (/delet/.test(type)) return { icon: "🗑", text: `${q} was deleted`, href: null };
  if (/reject|declin|not_in/.test(type)) return { icon: "❌", text: `You're not in ${q}`, href: null };
  if (/approv|accept|joined|you_?re_in/.test(type)) return { icon: "🎉", text: `You're in ${q}`, href: roomHref };
  if (/invit|reopen|opened/.test(type)) return { icon: "✉️", text: `${q} has opened up again — a room you asked to join. You can request to join again.`, href: "/rooms/join" };
  if (/message/.test(type)) return { icon: "💬", text: `New messages in ${q}`, href: roomHref };
  if (/activity|meeting/.test(type)) return { icon: "✨", text: `New activity in ${q}`, href: roomHref };
  if (/report/.test(type)) return { icon: "🚩", text: "A new report was received", href: null };
  return { icon: "🔔", text: `${type.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())} · ${title}`, href: roomHref };
}

/* ---------- Feed ---------- */
export function inbox(uid: string) {
  const role = db.select({ role: s.users.role }).from(s.users).where(eq(s.users.id, uid)).get()?.role;

  // Join requests for rooms I own (oldest first; controls are disabled while the room is full).
  const roomRows = db.select({
    id: jr.id, createdAt: jr.createdAt, roomId: s.rooms.id, roomTitle: s.rooms.title, capacity: s.rooms.capacity,
    userId: s.users.id, username: s.users.username, displayName: s.profiles.displayName,
  }).from(jr).innerJoin(s.rooms, eq(s.rooms.id, jr.roomId)).innerJoin(s.users, eq(s.users.id, jr.requesterId))
    .innerJoin(s.profiles, eq(s.profiles.userId, s.users.id))
    .where(and(eq(s.rooms.ownerId, uid), eq(jr.status, "pending"))).orderBy(asc(jr.createdAt)).limit(100).all();
  const roomIds = [...new Set(roomRows.map((r) => r.roomId))];
  const sizes = new Map<string, number>();
  if (roomIds.length) {
    for (const r of db.select({ id: s.roomMembers.roomId, n: sql<number>`count(*)` }).from(s.roomMembers).where(inArray(s.roomMembers.roomId, roomIds)).groupBy(s.roomMembers.roomId).all()) sizes.set(r.id, r.n);
  }
  const roomRequests = roomRows.map((r) => ({ ...r, full: (sizes.get(r.roomId) ?? 0) >= r.capacity }));

  // Communities I can administer (creator or co-creator).
  const adminOf = db.select({ id: s.communityMembers.communityId }).from(s.communityMembers)
    .where(and(eq(s.communityMembers.userId, uid), inArray(s.communityMembers.role, ["owner", "co_owner"]))).all().map((x) => x.id);
  const communityRequests = adminOf.length
    ? db.select({ id: jr.id, createdAt: jr.createdAt, communityId: s.communities.id, communityName: s.communities.name, userId: s.users.id, username: s.users.username, displayName: s.profiles.displayName })
        .from(jr).innerJoin(s.communities, eq(s.communities.id, jr.communityId)).innerJoin(s.users, eq(s.users.id, jr.requesterId))
        .innerJoin(s.profiles, eq(s.profiles.userId, s.users.id))
        .where(and(inArray(jr.communityId, adminOf), eq(jr.status, "pending"))).orderBy(asc(jr.createdAt)).limit(100).all()
    : [];

  const coCreatorInvites = db.select({ id: s.invitations.id, createdAt: s.invitations.createdAt, communityId: s.communities.id, communityName: s.communities.name, fromName: s.users.username })
    .from(s.invitations).innerJoin(s.communities, eq(s.communities.id, s.invitations.communityId)).innerJoin(s.users, eq(s.users.id, s.invitations.inviterId))
    .where(and(eq(s.invitations.inviteeId, uid), eq(s.invitations.type, "co_creator"), eq(s.invitations.status, "pending"))).orderBy(desc(s.invitations.createdAt)).all();

  const friendRequests = db.select({ id: s.friendships.id, createdAt: s.friendships.createdAt, userId: s.users.id, username: s.users.username, displayName: s.profiles.displayName })
    .from(s.friendships).innerJoin(s.users, eq(s.users.id, s.friendships.requesterId)).innerJoin(s.profiles, eq(s.profiles.userId, s.users.id))
    .where(and(eq(s.friendships.addresseeId, uid), eq(s.friendships.status, "pending"))).orderBy(desc(s.friendships.createdAt)).all();

  // Reports: platform admins see platform-routed ones, community admins see those routed to their communities. (Filing reports is Phase 8.)
  const repRows = [
    ...(role === "admin" ? db.select().from(s.reports).where(and(eq(s.reports.routedTo, "platform"), eq(s.reports.status, "open"))).orderBy(desc(s.reports.createdAt)).limit(50).all() : []),
    ...(adminOf.length ? db.select().from(s.reports).where(and(eq(s.reports.routedTo, "community_admin"), eq(s.reports.status, "open"), inArray(s.reports.communityId, adminOf))).orderBy(desc(s.reports.createdAt)).limit(50).all() : []),
  ];
  const uids = [...new Set(repRows.flatMap((r) => [r.reporterId, r.reportedUserId]))];
  const names = new Map(uids.length ? db.select({ id: s.users.id, username: s.users.username }).from(s.users).where(inArray(s.users.id, uids)).all().map((u) => [u.id, u.username]) : []);
  const reports = repRows.map((r) => ({ id: r.id, createdAt: r.createdAt, reason: r.reason, routedTo: r.routedTo, reporter: names.get(r.reporterId) ?? "?", reported: names.get(r.reportedUserId) ?? "?" }));

  // New room messages / activities, derived from the Phase 6 unread counters (no per-message rows).
  const activity = listJoined(uid).filter((r) => r.unread.total > 0)
    .map((r) => ({ roomId: r.id, title: r.title, ...r.unread, lastMessage: r.lastMessage ? { username: r.lastMessage.username, body: r.lastMessage.body } : null }));

  const items = db.select().from(s.notifications).where(eq(s.notifications.userId, uid)).orderBy(desc(s.notifications.createdAt)).limit(80).all()
    .filter((r) => !isActionableRow(r.type)).slice(0, 50)
    .map((r) => ({ id: r.id, type: r.type, unread: !r.readAt, createdAt: r.createdAt, ...describe(r.type, r.payload) }));

  const actionCount = roomRequests.length + communityRequests.length + coCreatorInvites.length + friendRequests.length + reports.length;
  return {
    actions: { roomRequests, communityRequests, coCreatorInvites, friendRequests, reports },
    activity, items,
    unreadCount: actionCount + activity.length + items.filter((i) => i.unread).length,
  };
}

export function markRead(uid: string, o: { all?: boolean; ids?: string[] }) {
  const own = eq(s.notifications.userId, uid);
  const where = o.all ? and(own, sql`${s.notifications.readAt} is null`)
    : o.ids?.length ? and(own, inArray(s.notifications.id, o.ids), sql`${s.notifications.readAt} is null`) : null;
  if (where) db.update(s.notifications).set({ readAt: new Date() }).where(where).run();
  return { ok: true };
}

/* ---------- Actions straight from notifications ---------- */
/** Community creators / co-creators approve or reject a membership request. 404 for anyone else. */
export function decideCommunityRequest(user: SessionUser, rid: string, action: "approve" | "reject") {
  const r = db.select().from(jr).where(and(eq(jr.id, rid), eq(jr.status, "pending"))).get();
  if (!r?.communityId) throw new HttpError(404, "Request not found");
  const mine = db.select({ role: s.communityMembers.role }).from(s.communityMembers)
    .where(and(eq(s.communityMembers.communityId, r.communityId), eq(s.communityMembers.userId, user.id))).get();
  if (!mine || mine.role === "member") throw new HttpError(404, "Request not found");
  const c = db.select({ name: s.communities.name }).from(s.communities).where(eq(s.communities.id, r.communityId)).get();
  db.transaction((tx) => {
    tx.update(jr).set({ status: action === "approve" ? "approved" : "rejected", decidedAt: new Date(), decidedBy: user.id }).where(eq(jr.id, rid)).run();
    if (action === "approve") tx.insert(s.communityMembers).values({ communityId: r.communityId!, userId: r.requesterId }).onConflictDoNothing().run();
  });
  notify(r.requesterId, action === "approve" ? "community_request_approved" : "community_request_rejected", { communityId: r.communityId, communityName: c?.name ?? "a community" });
  return { ok: true };
}

/** Accept or decline "wants you to be co-creator". */
export function respondCoCreator(user: SessionUser, iid: string, action: "accept" | "decline") {
  const inv = db.select().from(s.invitations)
    .where(and(eq(s.invitations.id, iid), eq(s.invitations.inviteeId, user.id), eq(s.invitations.type, "co_creator"), eq(s.invitations.status, "pending"))).get();
  if (!inv?.communityId) throw new HttpError(404, "Invitation not found");
  const c = db.select({ name: s.communities.name }).from(s.communities).where(eq(s.communities.id, inv.communityId)).get();
  if (!c) throw new HttpError(404, "Community no longer exists");
  db.transaction((tx) => {
    tx.update(s.invitations).set({ status: action === "accept" ? "accepted" : "declined" }).where(eq(s.invitations.id, iid)).run();
    if (action === "accept") {
      const m = tx.select().from(s.communityMembers).where(and(eq(s.communityMembers.communityId, inv.communityId!), eq(s.communityMembers.userId, user.id))).get();
      if (!m) tx.insert(s.communityMembers).values({ communityId: inv.communityId!, userId: user.id, role: "co_owner" }).run();
      else if (m.role === "member") tx.update(s.communityMembers).set({ role: "co_owner" }).where(and(eq(s.communityMembers.communityId, inv.communityId!), eq(s.communityMembers.userId, user.id))).run();
    }
  });
  notify(inv.inviterId, action === "accept" ? "co_creator_accepted" : "co_creator_declined", { communityId: inv.communityId, communityName: c.name, fromName: user.username });
  return { ok: true };
}
