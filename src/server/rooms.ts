import "server-only";
import { and, asc, desc, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import { db, schema as s } from "./db";
import { HttpError } from "./http";
import type { SessionUser } from "./auth";
import { notify } from "./notify";
import { friendCounts } from "./social";
import { privacyOf } from "@/lib/privacy";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Patch = Partial<{
  title: string; description: string; category: string; attributes: string[]; capacity: number; urgency: "slow" | "immediate"; mode: "online" | "offline"; location: string;
  creatorAbout: string; whatsappLink: string; bannerKey: string; audioUrl: string | null; isHidden: boolean; showMembers: boolean;
}>;

const membership = (rid: string, uid: string) =>
  db.select().from(s.roomMembers).where(and(eq(s.roomMembers.roomId, rid), eq(s.roomMembers.userId, uid))).get();
const memberCount = (rid: string) =>
  db.select({ n: sql<number>`count(*)` }).from(s.roomMembers).where(eq(s.roomMembers.roomId, rid)).get()!.n;
const pendingCount = (rid: string) =>
  db.select({ n: sql<number>`count(*)` }).from(s.joinRequests).where(and(eq(s.joinRequests.roomId, rid), eq(s.joinRequests.status, "pending"))).get()!.n;

/** Rooms are invisible to non-members: a non-member gets 404, never a hint the room exists. */
export function getRoomFor(rid: string, uid: string) {
  const r = db.select().from(s.rooms).where(eq(s.rooms.id, rid)).get();
  if (!r || !membership(rid, uid)) throw new HttpError(404, "Room not found");
  return r;
}
export function requireOwner(rid: string, uid: string) {
  const r = getRoomFor(rid, uid);
  if (r.ownerId !== uid) throw new HttpError(403, "Only the room creator can do that");
  return r;
}
const endHistory = (tx: Tx, rid: string, uids?: string[]) =>
  tx.update(s.collaborationHistory).set({ leftAt: new Date() })
    .where(and(eq(s.collaborationHistory.roomId, rid), isNull(s.collaborationHistory.leftAt), uids ? inArray(s.collaborationHistory.userId, uids) : undefined)).run();
const people = (rid: string) =>
  db.select({ id: s.users.id, username: s.users.username, displayName: s.profiles.displayName, contactInfo: s.profiles.contactInfo, privacy: s.profiles.privacy, role: s.roomMembers.role })
    .from(s.roomMembers).innerJoin(s.users, eq(s.users.id, s.roomMembers.userId))
    .innerJoin(s.profiles, eq(s.profiles.userId, s.users.id)).where(eq(s.roomMembers.roomId, rid)).all()
    .map(({ privacy, ...p }) => (privacyOf(privacy).contactVisibility === "nobody" ? { ...p, contactInfo: "" } : p)); // members who hide contact info

// ---------- Create / list / read ----------
export function create(user: SessionUser, i: {
  title: string; description?: string; category: string; attributes?: string[]; capacity: number; urgency: "slow" | "immediate"; mode: "online" | "offline"; location?: string;
  creatorAbout?: string; whatsappLink?: string; bannerKey: string; audioUrl?: string | null; accessType: "public" | "community"; communityId?: string;
}) {
  let communityId: string | null = null;
  if (i.accessType === "community") {
    const c = db.select({ id: s.communities.id }).from(s.communities).where(eq(s.communities.id, i.communityId!)).get();
    if (!c) throw new HttpError(404, "Community not found");
    const m = db.select().from(s.communityMembers).where(and(eq(s.communityMembers.communityId, c.id), eq(s.communityMembers.userId, user.id))).get();
    if (!m) throw new HttpError(403, "You can only create rooms in communities you belong to");
    communityId = c.id;
  }
  const id = crypto.randomUUID();
  db.transaction((tx) => {
    tx.insert(s.rooms).values({
      id, title: i.title, description: i.description ?? "", category: i.category as typeof s.rooms.$inferInsert.category, attributes: i.attributes ?? [], capacity: i.capacity, urgency: i.urgency, mode: i.mode,
      location: i.mode === "offline" ? i.location!.trim() : null, creatorAbout: i.creatorAbout ?? "",
      whatsappLink: i.whatsappLink || null, bannerKey: i.bannerKey, audioUrl: i.audioUrl ?? null,
      accessType: i.accessType, communityId, ownerId: user.id, priority: user.isPremium ? 1 : 0,
    }).run();
    tx.insert(s.roomMembers).values({ roomId: id, userId: user.id, role: "owner" }).run();
    tx.insert(s.collaborationHistory).values({ userId: user.id, roomId: id, roomTitle: i.title, joinedAt: new Date() }).run();
  });
  return { id };
}

export function listMine(uid: string) {
  return db.select({
    id: s.rooms.id, title: s.rooms.title, capacity: s.rooms.capacity, urgency: s.rooms.urgency, mode: s.rooms.mode, bannerKey: s.rooms.bannerKey,
    accessType: s.rooms.accessType, isHidden: s.rooms.isHidden, communityName: s.communities.name,
  }).from(s.rooms).leftJoin(s.communities, eq(s.communities.id, s.rooms.communityId))
    .where(eq(s.rooms.ownerId, uid)).orderBy(desc(s.rooms.createdAt)).all()
    .map((r) => ({ ...r, memberCount: memberCount(r.id), pendingCount: pendingCount(r.id) }));
}

export function detail(uid: string, rid: string) {
  const r = getRoomFor(rid, uid);
  const isOwner = r.ownerId === uid;
  const sorted = people(rid).sort((a, b) => (a.role === "owner" ? -1 : b.role === "owner" ? 1 : a.username.localeCompare(b.username)));
  const fc = r.showMembers ? friendCounts(sorted.map((m) => m.id)) : null; // friend count shown only when member visibility is on
  const members = fc ? sorted.map((m) => ({ ...m, friendCount: fc[m.id] ?? 0 })) : sorted;
  const comm = r.communityId ? db.select({ name: s.communities.name }).from(s.communities).where(eq(s.communities.id, r.communityId)).get() : null;
  const hiddenUsers = isOwner
    ? db.select({ id: s.users.id, username: s.users.username }).from(s.roomHiddenUsers).innerJoin(s.users, eq(s.users.id, s.roomHiddenUsers.userId))
        .where(eq(s.roomHiddenUsers.roomId, rid)).orderBy(asc(s.users.usernameLower)).all()
    : [];
  return {
    room: {
      id: r.id, title: r.title, description: r.description, category: r.category, attributes: r.attributes, capacity: r.capacity, urgency: r.urgency, mode: r.mode, location: r.location,
      creatorAbout: r.creatorAbout, whatsappLink: r.whatsappLink, bannerKey: r.bannerKey, audioUrl: r.audioUrl, accessType: r.accessType,
      communityId: r.communityId, communityName: comm?.name ?? null, isHidden: r.isHidden, showMembers: r.showMembers, memberCount: members.length, createdAt: r.createdAt,
    },
    myId: uid, myRole: isOwner ? "owner" as const : "member" as const,
    members, hiddenUsers, pendingCount: isOwner ? pendingCount(rid) : 0,
  };
}

export function searchMembers(uid: string, rid: string, q: string) {
  getRoomFor(rid, uid);
  const term = q.toLowerCase().replace(/[%_]/g, "").trim();
  const conds = [eq(s.roomMembers.roomId, rid), sql`${s.roomMembers.userId} <> ${uid}`];
  if (term) conds.push(like(s.users.usernameLower, `%${term}%`));
  return db.select({ id: s.users.id, username: s.users.username, displayName: s.profiles.displayName, role: s.roomMembers.role })
    .from(s.roomMembers).innerJoin(s.users, eq(s.users.id, s.roomMembers.userId))
    .innerJoin(s.profiles, eq(s.profiles.userId, s.users.id)).where(and(...conds)).orderBy(asc(s.users.usernameLower)).limit(20).all();
}

/** Pending (oldest first) and history (newest first). Approve/reject workflow arrives in Phase 5. */
export function listRequests(uid: string, rid: string) {
  const r = requireOwner(rid, uid);
  const rows = db.select({
    id: s.joinRequests.id, status: s.joinRequests.status, createdAt: s.joinRequests.createdAt, decidedAt: s.joinRequests.decidedAt,
    userId: s.users.id, username: s.users.username, displayName: s.profiles.displayName,
  }).from(s.joinRequests).innerJoin(s.users, eq(s.users.id, s.joinRequests.requesterId))
    .innerJoin(s.profiles, eq(s.profiles.userId, s.users.id)).where(eq(s.joinRequests.roomId, rid)).all();
  return {
    full: memberCount(rid) >= r.capacity,
    pending: rows.filter((x) => x.status === "pending").sort((a, b) => +a.createdAt - +b.createdAt),
    history: rows.filter((x) => x.status !== "pending").sort((a, b) => +b.createdAt - +a.createdAt),
  };
}

// ---------- Update / visibility ----------
export function update(uid: string, rid: string, p: Patch) {
  const r = requireOwner(rid, uid);
  const mode = p.mode ?? r.mode;
  const location = p.location !== undefined ? p.location.trim() : r.location ?? "";
  if (mode === "offline" && !location) throw new HttpError(400, "Enter a location for an offline room");
  if (p.capacity !== undefined && p.capacity < memberCount(rid)) throw new HttpError(400, `Capacity can't be lower than the current ${memberCount(rid)} members`);
  const set: Partial<typeof s.rooms.$inferInsert> = {};
  if (p.title !== undefined) set.title = p.title;
  if (p.description !== undefined) set.description = p.description;
  if (p.category !== undefined) set.category = p.category as typeof s.rooms.$inferInsert.category;
  if (p.attributes !== undefined) set.attributes = p.attributes;
  if (p.capacity !== undefined) set.capacity = p.capacity;
  if (p.urgency !== undefined) set.urgency = p.urgency;
  if (p.creatorAbout !== undefined) set.creatorAbout = p.creatorAbout;
  if (p.whatsappLink !== undefined) set.whatsappLink = p.whatsappLink || null;
  if (p.bannerKey !== undefined) set.bannerKey = p.bannerKey;
  if (p.audioUrl !== undefined) set.audioUrl = p.audioUrl;
  if (p.isHidden !== undefined) set.isHidden = p.isHidden;
  if (p.showMembers !== undefined) set.showMembers = p.showMembers;
  if (p.mode !== undefined || p.location !== undefined) { set.mode = mode; set.location = mode === "offline" ? location : null; }
  if (!Object.keys(set).length) return;
  db.update(s.rooms).set(set).where(eq(s.rooms.id, rid)).run();
}

/** Accepts a username or a raw user ID. */
export function hideFromUser(uid: string, rid: string, identifier: string) {
  requireOwner(rid, uid);
  const key = identifier.replace(/^@/, "").toLowerCase();
  const target = db.select({ id: s.users.id }).from(s.users).where(or(eq(s.users.usernameLower, key), eq(s.users.id, identifier.replace(/^@/, "")))).get();
  if (!target) throw new HttpError(404, "No user found with that username or ID");
  if (target.id === uid) throw new HttpError(400, "You can't hide a room from yourself");
  db.insert(s.roomHiddenUsers).values({ roomId: rid, userId: target.id }).onConflictDoNothing().run();
}
export function unhideFromUser(uid: string, rid: string, userId: string) {
  requireOwner(rid, uid);
  db.delete(s.roomHiddenUsers).where(and(eq(s.roomHiddenUsers.roomId, rid), eq(s.roomHiddenUsers.userId, userId))).run();
}

// ---------- Members ----------
export function removeMember(user: SessionUser, rid: string, targetId: string) {
  const r = requireOwner(rid, user.id);
  if (targetId === user.id) throw new HttpError(400, "Use Leave Room to leave your own room");
  if (!membership(rid, targetId)) throw new HttpError(404, "That user is not in this room");
  db.transaction((tx) => {
    tx.delete(s.roomMembers).where(and(eq(s.roomMembers.roomId, rid), eq(s.roomMembers.userId, targetId))).run();
    endHistory(tx, rid, [targetId]);
  });
  notify(targetId, "room_removed", { roomId: rid, roomTitle: r.title });
}

// ---------- Ownership ----------
function doTransfer(tx: Tx, r: { id: string; title: string }, fromId: string, toId: string) {
  tx.update(s.rooms).set({ ownerId: toId }).where(eq(s.rooms.id, r.id)).run();
  tx.update(s.roomMembers).set({ role: "owner" }).where(and(eq(s.roomMembers.roomId, r.id), eq(s.roomMembers.userId, toId))).run();
  tx.update(s.roomMembers).set({ role: "member" }).where(and(eq(s.roomMembers.roomId, r.id), eq(s.roomMembers.userId, fromId))).run();
  tx.delete(s.roomHiddenUsers).where(and(eq(s.roomHiddenUsers.roomId, r.id), eq(s.roomHiddenUsers.userId, toId))).run(); // owner can't be hidden-from
  tx.insert(s.ownershipTransfers).values({ entityType: "room", entityId: r.id, fromUserId: fromId, toUserId: toId }).run();
}
function checkTarget(rid: string, fromId: string, toId: string) {
  if (toId === fromId) throw new HttpError(400, "Pick another member");
  if (!membership(rid, toId)) throw new HttpError(400, "That user is not a member of this room");
}

/** Instant transfer: the new owner needs no acceptance and cannot refuse. */
export function transferOwnership(user: SessionUser, rid: string, toId: string) {
  const r = requireOwner(rid, user.id);
  checkTarget(rid, user.id, toId);
  db.transaction((tx) => doTransfer(tx, r, user.id, toId));
  notify(toId, "room_ownership_transferred", { roomId: rid, roomTitle: r.title, fromName: user.username });
}

export function leave(user: SessionUser, rid: string, newOwnerId?: string) {
  const r = getRoomFor(rid, user.id);
  const isOwner = r.ownerId === user.id;
  if (isOwner) {
    if (!newOwnerId) throw new HttpError(400, "Choose a new owner before leaving");
    checkTarget(rid, user.id, newOwnerId);
  }
  db.transaction((tx) => {
    if (isOwner) doTransfer(tx, r, user.id, newOwnerId!);
    tx.delete(s.roomMembers).where(and(eq(s.roomMembers.roomId, rid), eq(s.roomMembers.userId, user.id))).run();
    endHistory(tx, rid, [user.id]);
  });
  if (isOwner) notify(newOwnerId!, "room_ownership_transferred", { roomId: rid, roomTitle: r.title, fromName: user.username });
}

// ---------- Delete ----------
export function remove(user: SessionUser, rid: string) {
  const r = requireOwner(rid, user.id);
  const audience = new Set([
    ...db.select({ id: s.roomMembers.userId }).from(s.roomMembers).where(eq(s.roomMembers.roomId, rid)).all().map((x) => x.id),
    ...db.select({ id: s.joinRequests.requesterId }).from(s.joinRequests).where(and(eq(s.joinRequests.roomId, rid), eq(s.joinRequests.status, "pending"))).all().map((x) => x.id),
  ]);
  audience.delete(user.id);
  db.transaction((tx) => {
    endHistory(tx, rid); // history outlives the room (title snapshot)
    tx.delete(s.rooms).where(eq(s.rooms.id, rid)).run(); // cascades members, requests, hidden users, invitations
    for (const id of audience) tx.insert(s.notifications).values({ userId: id, type: "room_deleted", payload: { roomTitle: r.title } }).run();
  });
}
