import "server-only";
import { and, asc, desc, eq, inArray, isNull, like, ne, or, sql } from "drizzle-orm";
import { db, schema as s } from "./db";
import { HttpError } from "./http";
import { notify } from "./notify";
import type { SessionUser } from "./auth";
import { levelFor } from "@/lib/level";
import { privacyOf } from "@/lib/privacy";

const ch = s.collaborationHistory;
export type Relation = "self" | "friends" | "outgoing" | "incoming" | "declined" | "none";
const nn = <T>(x: T | null): x is T => x !== null;

/** Accepted friendships per user (= experience). */
export function friendCounts(ids: string[]): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(ids.map((i) => [i, 0]));
  if (!ids.length) return out;
  const rows = db.select({ a: s.friendships.requesterId, b: s.friendships.addresseeId }).from(s.friendships)
    .where(and(eq(s.friendships.status, "accepted"), or(inArray(s.friendships.requesterId, ids), inArray(s.friendships.addresseeId, ids)))).all();
  for (const r of rows) { if (r.a in out) out[r.a]++; if (r.b in out) out[r.b]++; }
  return out;
}

const between = (a: string, b: string) => db.select().from(s.friendships).where(or(
  and(eq(s.friendships.requesterId, a), eq(s.friendships.addresseeId, b)),
  and(eq(s.friendships.requesterId, b), eq(s.friendships.addresseeId, a)))).all();

export function relationOf(me: string, other: string): { relation: Relation; friendshipId: string | null } {
  if (me === other) return { relation: "self", friendshipId: null };
  const rows = between(me, other);
  const acc = rows.find((r) => r.status === "accepted");
  if (acc) return { relation: "friends", friendshipId: acc.id };
  const out = rows.find((r) => r.status === "pending" && r.requesterId === me);
  if (out) return { relation: "outgoing", friendshipId: out.id };
  const inc = rows.find((r) => r.status === "pending" && r.requesterId === other);
  if (inc) return { relation: "incoming", friendshipId: inc.id };
  if (rows.some((r) => r.status === "declined" && r.requesterId === me)) return { relation: "declined", friendshipId: null };
  return { relation: "none", friendshipId: null };
}

/* ---------- Collaboration history ---------- */
/** Every room the user has been in, plus who they overlapped with there. Survives room deletion (history rows have no FK). */
function history(uid: string) {
  // Self-heal: a current membership without an open history row gets one (memberships created before history tracking).
  const mem = db.select({ roomId: s.roomMembers.roomId, title: s.rooms.title, joinedAt: s.roomMembers.joinedAt })
    .from(s.roomMembers).innerJoin(s.rooms, eq(s.rooms.id, s.roomMembers.roomId)).where(eq(s.roomMembers.userId, uid)).all();
  const open = new Set(db.select({ r: ch.roomId }).from(ch).where(and(eq(ch.userId, uid), isNull(ch.leftAt))).all().map((x) => x.r));
  const missing = mem.filter((m) => !open.has(m.roomId));
  if (missing.length) db.insert(ch).values(missing.map((m) => ({ userId: uid, roomId: m.roomId, roomTitle: m.title, joinedAt: m.joinedAt }))).run();

  const mine = db.select().from(ch).where(eq(ch.userId, uid)).orderBy(desc(ch.joinedAt)).limit(100).all();
  const roomIds = [...new Set(mine.map((m) => m.roomId).filter((x): x is string => !!x))];
  if (!roomIds.length) return [];
  const others = db.select({ roomId: ch.roomId, joinedAt: ch.joinedAt, leftAt: ch.leftAt, id: s.users.id, username: s.users.username, displayName: s.profiles.displayName })
    .from(ch).innerJoin(s.users, eq(s.users.id, ch.userId)).innerJoin(s.profiles, eq(s.profiles.userId, s.users.id))
    .where(and(inArray(ch.roomId, roomIds), ne(ch.userId, uid))).all();
  const live = new Set(db.select({ id: s.rooms.id }).from(s.rooms).where(inArray(s.rooms.id, roomIds)).all().map((r) => r.id));
  const INF = Infinity;
  return mine.map((m) => {
    const a0 = +m.joinedAt, a1 = m.leftAt ? +m.leftAt : INF;
    const seen = new Map<string, { id: string; username: string; displayName: string }>();
    for (const o of others) {
      if (o.roomId !== m.roomId) continue;
      if (a0 < (o.leftAt ? +o.leftAt : INF) && +o.joinedAt < a1) seen.set(o.id, { id: o.id, username: o.username, displayName: o.displayName });
    }
    return { id: m.id, roomId: m.roomId, title: m.roomTitle, joinedAt: m.joinedAt, leftAt: m.leftAt, roomExists: !!m.roomId && live.has(m.roomId), partners: [...seen.values()] };
  });
}

/* ---------- Profile ---------- */
export function me(uid: string) {
  const u = db.select({
    id: s.users.id, username: s.users.username, email: s.users.email, isPremium: s.users.isPremium, createdAt: s.users.createdAt,
    displayName: s.profiles.displayName, bio: s.profiles.bio, contactInfo: s.profiles.contactInfo,
  }).from(s.users).innerJoin(s.profiles, eq(s.profiles.userId, s.users.id)).where(eq(s.users.id, uid)).get();
  if (!u) throw new HttpError(404, "User not found");
  const fc = friendCounts([uid])[uid];
  const rooms = db.select({ id: s.rooms.id, title: s.rooms.title, role: s.roomMembers.role, accessType: s.rooms.accessType, communityName: s.communities.name })
    .from(s.roomMembers).innerJoin(s.rooms, eq(s.rooms.id, s.roomMembers.roomId)).leftJoin(s.communities, eq(s.communities.id, s.rooms.communityId))
    .where(eq(s.roomMembers.userId, uid)).orderBy(desc(s.roomMembers.joinedAt)).all();
  const communities = db.select({ id: s.communities.id, name: s.communities.name, role: s.communityMembers.role })
    .from(s.communityMembers).innerJoin(s.communities, eq(s.communities.id, s.communityMembers.communityId))
    .where(eq(s.communityMembers.userId, uid)).orderBy(asc(s.communities.nameLower)).all();
  return { user: u, friendCount: fc, level: levelFor(fc), rooms, communities, history: history(uid) };
}

export function updateProfile(uid: string, patch: { displayName?: string; bio?: string; contactInfo?: string }) {
  db.update(s.profiles).set({ ...patch, updatedAt: new Date() }).where(eq(s.profiles.userId, uid)).run();
  return { ok: true };
}

export function publicProfile(viewerId: string, username: string) {
  const u = db.select({ id: s.users.id, username: s.users.username, createdAt: s.users.createdAt, displayName: s.profiles.displayName, bio: s.profiles.bio, contactInfo: s.profiles.contactInfo, privacy: s.profiles.privacy })
    .from(s.users).innerJoin(s.profiles, eq(s.profiles.userId, s.users.id))
    .where(and(eq(s.users.usernameLower, username.toLowerCase()), eq(s.users.status, "active"))).get();
  if (!u) throw new HttpError(404, "User not found");
  const rel = relationOf(viewerId, u.id);
  const fc = friendCounts([u.id])[u.id];
  const { contactInfo, privacy, ...rest } = u;
  const showContact = rel.relation === "self" || (rel.relation === "friends" && privacyOf(privacy).contactVisibility === "friends");
  // Communities both of you belong to — the context a report can be filed under.
  const mineIds = db.select({ id: s.communityMembers.communityId }).from(s.communityMembers).where(eq(s.communityMembers.userId, viewerId)).all().map((x) => x.id);
  const sharedCommunities = viewerId !== u.id && mineIds.length
    ? db.select({ id: s.communities.id, name: s.communities.name, visibility: s.communities.visibility }).from(s.communityMembers)
        .innerJoin(s.communities, eq(s.communities.id, s.communityMembers.communityId)).where(and(eq(s.communityMembers.userId, u.id), inArray(s.communityMembers.communityId, mineIds))).all()
    : [];
  return { ...rest, friendCount: fc, level: levelFor(fc), ...rel, contactInfo: showContact ? contactInfo : null, sharedCommunities };
}

export function searchUsers(uid: string, q: string) {
  const term = q.toLowerCase().replace(/[%_]/g, "").trim();
  if (term.length < 2) return [];
  return db.select({ id: s.users.id, username: s.users.username, displayName: s.profiles.displayName })
    .from(s.users).innerJoin(s.profiles, eq(s.profiles.userId, s.users.id))
    .where(and(like(s.users.usernameLower, `%${term}%`), ne(s.users.id, uid), eq(s.users.status, "active"), sql`coalesce(json_extract(${s.profiles.privacy}, '$.discoverable'), 1) <> 0`))
    .orderBy(asc(s.users.usernameLower)).limit(10).all().map((u) => ({ ...u, ...relationOf(uid, u.id) }));
}

/* ---------- Friends ---------- */
export function listFriends(uid: string) {
  const rows = db.select().from(s.friendships)
    .where(and(or(eq(s.friendships.requesterId, uid), eq(s.friendships.addresseeId, uid)), inArray(s.friendships.status, ["accepted", "pending"])))
    .orderBy(desc(s.friendships.createdAt)).all();
  type Row = (typeof rows)[number];
  const otherOf = (r: Row) => (r.requesterId === uid ? r.addresseeId : r.requesterId);
  const ids = [...new Set(rows.map(otherOf))];
  const info = ids.length
    ? db.select({ id: s.users.id, username: s.users.username, displayName: s.profiles.displayName }).from(s.users)
        .innerJoin(s.profiles, eq(s.profiles.userId, s.users.id)).where(inArray(s.users.id, ids)).all()
    : [];
  const byId = new Map(info.map((i) => [i.id, i]));
  const counts = friendCounts(ids);
  const shape = (r: Row) => {
    const o = byId.get(otherOf(r));
    return o ? { friendshipId: r.id, ...o, friendCount: counts[o.id] ?? 0, level: levelFor(counts[o.id] ?? 0).level, createdAt: r.createdAt } : null;
  };
  const pick = (f: (r: Row) => boolean) => rows.filter(f).map(shape).filter(nn);
  return {
    friends: pick((r) => r.status === "accepted"),
    incoming: pick((r) => r.status === "pending" && r.addresseeId === uid),
    outgoing: pick((r) => r.status === "pending" && r.requesterId === uid),
  };
}

export function sendFriendRequest(user: SessionUser, targetId: string) {
  if (targetId === user.id) throw new HttpError(400, "You can't add yourself");
  const t = db.select({ id: s.users.id, status: s.users.status }).from(s.users).where(eq(s.users.id, targetId)).get();
  if (!t || t.status !== "active") throw new HttpError(404, "User not found");
  const rows = between(user.id, targetId);
  if (rows.some((r) => r.status === "accepted")) throw new HttpError(409, "You're already friends");
  const incoming = rows.find((r) => r.status === "pending" && r.requesterId === targetId);
  if (incoming) { acceptRow(user, incoming.id, targetId); return { status: "accepted" as const }; } // they asked first → mutual
  const tp = db.select({ p: s.profiles.privacy }).from(s.profiles).where(eq(s.profiles.userId, targetId)).get();
  if (!privacyOf(tp?.p).allowFriendRequests) throw new HttpError(403, "This user isn't accepting friend requests");
  const mine = rows.find((r) => r.requesterId === user.id);
  if (mine?.status === "pending") throw new HttpError(409, "Request already sent");
  if (mine?.status === "declined") throw new HttpError(409, "This user declined your friend request");
  const id = crypto.randomUUID();
  db.insert(s.friendships).values({ id, requesterId: user.id, addresseeId: targetId }).run();
  notify(targetId, "friend_request", { friendshipId: id, fromId: user.id, fromName: user.username });
  return { status: "pending" as const };
}

function acceptRow(user: SessionUser, fid: string, requesterId: string) {
  db.update(s.friendships).set({ status: "accepted" }).where(eq(s.friendships.id, fid)).run();
  notify(requesterId, "friend_accepted", { fromId: user.id, fromName: user.username });
}

export function respondFriendRequest(user: SessionUser, fid: string, action: "accept" | "decline") {
  const r = db.select().from(s.friendships)
    .where(and(eq(s.friendships.id, fid), eq(s.friendships.addresseeId, user.id), eq(s.friendships.status, "pending"))).get();
  if (!r) throw new HttpError(404, "Request not found");
  if (action === "accept") acceptRow(user, fid, r.requesterId);
  else db.update(s.friendships).set({ status: "declined" }).where(eq(s.friendships.id, fid)).run();
  return { ok: true };
}

/** Unfriend, or cancel a request you sent. Declined rows stay (they stop repeat requests). */
export function removeFriendship(uid: string, fid: string) {
  const r = db.select().from(s.friendships).where(and(eq(s.friendships.id, fid), or(eq(s.friendships.requesterId, uid), eq(s.friendships.addresseeId, uid)), ne(s.friendships.status, "declined"))).get();
  if (!r) throw new HttpError(404, "Not found");
  db.delete(s.friendships).where(eq(s.friendships.id, fid)).run();
  return { ok: true };
}
