import "server-only";
import { and, asc, eq, inArray, isNull, like, sql } from "drizzle-orm";
import { db, schema as s } from "./db";
import { HttpError } from "./http";
import { hashPassword, verifyPassword, type SessionUser } from "./auth";
import { notify } from "./notify";

type Role = "owner" | "co_owner" | "member";
const ADMIN: Role[] = ["owner", "co_owner"];
const ADMIN_RANK: Record<Role, number> = { owner: 0, co_owner: 1, member: 2 };

const membership = (cid: string, uid: string) =>
  db.select().from(s.communityMembers).where(and(eq(s.communityMembers.communityId, cid), eq(s.communityMembers.userId, uid))).get();

const count = (cid: string) =>
  db.select({ n: sql<number>`count(*)` }).from(s.communityMembers).where(eq(s.communityMembers.communityId, cid)).get()!.n;

const pendingCount = (cid: string) =>
  db.select({ n: sql<number>`count(*)` }).from(s.joinRequests)
    .where(and(eq(s.joinRequests.communityId, cid), eq(s.joinRequests.status, "pending"))).get()!.n;

function getCommunity(cid: string) {
  const c = db.select().from(s.communities).where(eq(s.communities.id, cid)).get();
  if (!c) throw new HttpError(404, "Community not found");
  return c;
}
function requireRole(cid: string, uid: string, allowed: Role[]) {
  const m = membership(cid, uid);
  if (!m) throw new HttpError(403, "You are not a member of this community");
  if (!allowed.includes(m.role)) throw new HttpError(403, "You don't have permission to do that");
  return m;
}
const adminIds = (cid: string) =>
  db.select({ id: s.communityMembers.userId }).from(s.communityMembers)
    .where(and(eq(s.communityMembers.communityId, cid), inArray(s.communityMembers.role, ADMIN))).all().map((r) => r.id);

// ---------- Lists ----------
export function listForUser(uid: string, scope: "joined" | "mine") {
  const rows = db.select({ id: s.communities.id, name: s.communities.name, logoUrl: s.communities.logoUrl, role: s.communityMembers.role })
    .from(s.communityMembers).innerJoin(s.communities, eq(s.communities.id, s.communityMembers.communityId))
    .where(eq(s.communityMembers.userId, uid)).orderBy(asc(s.communities.name)).all();
  const list = scope === "mine" ? rows.filter((r) => ADMIN.includes(r.role)) : rows;
  return list.map((r) => scope === "mine" ? { ...r, memberCount: count(r.id), pendingCount: pendingCount(r.id) } : r);
}

/** Search exposes only public facts — never members or passcodes. */
export function search(uid: string, q: string) {
  const term = q.toLowerCase().replace(/[%_]/g, "").trim();
  if (!term) return [];
  return db.select({ id: s.communities.id, name: s.communities.name, description: s.communities.description, logoUrl: s.communities.logoUrl })
    .from(s.communities).where(like(s.communities.nameLower, `%${term}%`)).orderBy(asc(s.communities.name)).limit(20).all()
    .map((c) => {
      const pending = db.select({ id: s.joinRequests.id }).from(s.joinRequests).where(and(
        eq(s.joinRequests.communityId, c.id), eq(s.joinRequests.requesterId, uid), eq(s.joinRequests.status, "pending"))).get();
      return { ...c, memberCount: count(c.id), status: membership(c.id, uid) ? "member" : pending ? "pending" : null };
    });
}

// ---------- Create / read ----------
export async function create(user: SessionUser, input: { name: string; description: string; passcode: string; logoUrl?: string }) {
  const nameLower = input.name.toLowerCase();
  if (db.select({ id: s.communities.id }).from(s.communities).where(eq(s.communities.nameLower, nameLower)).get())
    throw new HttpError(409, "A community with this name already exists");
  const id = crypto.randomUUID();
  const passcodeHash = await hashPassword(input.passcode);
  db.transaction((tx) => {
    tx.insert(s.communities).values({ id, name: input.name, nameLower, description: input.description, logoUrl: input.logoUrl ?? null, passcodeHash, ownerId: user.id }).run();
    tx.insert(s.communityMembers).values({ communityId: id, userId: user.id, role: "owner" }).run();
  });
  return { id };
}

export function detail(uid: string, cid: string) {
  const c = getCommunity(cid);
  const me = requireRole(cid, uid, ["owner", "co_owner", "member"]);
  const members = db.select({ id: s.users.id, username: s.users.username, displayName: s.profiles.displayName, role: s.communityMembers.role })
    .from(s.communityMembers).innerJoin(s.users, eq(s.users.id, s.communityMembers.userId))
    .innerJoin(s.profiles, eq(s.profiles.userId, s.users.id)).where(eq(s.communityMembers.communityId, cid)).all()
    .sort((a, b) => ADMIN_RANK[a.role] - ADMIN_RANK[b.role] || a.username.localeCompare(b.username));
  return {
    community: { id: c.id, name: c.name, description: c.description, logoUrl: c.logoUrl, memberCount: members.length, createdAt: c.createdAt },
    myRole: me.role, members, pendingCount: ADMIN.includes(me.role) ? pendingCount(cid) : 0,
  };
}

export function searchMembers(uid: string, cid: string, q: string, roles?: Role[]) {
  requireRole(cid, uid, ["owner", "co_owner", "member"]);
  const term = q.toLowerCase().replace(/[%_]/g, "").trim();
  const conds = [eq(s.communityMembers.communityId, cid), sql`${s.communityMembers.userId} <> ${uid}`];
  if (term) conds.push(like(s.users.usernameLower, `%${term}%`));
  if (roles?.length) conds.push(inArray(s.communityMembers.role, roles));
  return db.select({ id: s.users.id, username: s.users.username, displayName: s.profiles.displayName, role: s.communityMembers.role })
    .from(s.communityMembers).innerJoin(s.users, eq(s.users.id, s.communityMembers.userId))
    .innerJoin(s.profiles, eq(s.profiles.userId, s.users.id)).where(and(...conds)).orderBy(asc(s.users.usernameLower)).limit(20).all();
}

// ---------- Join requests ----------
export async function requestJoin(user: SessionUser, cid: string, passcode: string) {
  const c = getCommunity(cid);
  if (membership(cid, user.id)) throw new HttpError(409, "You are already a member");
  const existing = db.select({ id: s.joinRequests.id }).from(s.joinRequests).where(and(
    eq(s.joinRequests.communityId, cid), eq(s.joinRequests.requesterId, user.id), eq(s.joinRequests.status, "pending"))).get();
  if (existing) throw new HttpError(409, "You already have a pending request");
  if (!(await verifyPassword(passcode, c.passcodeHash))) throw new HttpError(403, "Incorrect passcode");
  const requestId = crypto.randomUUID();
  db.insert(s.joinRequests).values({ id: requestId, requesterId: user.id, communityId: cid }).run();
  for (const a of adminIds(cid))
    notify(a, "community_join_request", { requestId, communityId: cid, communityName: c.name, requesterId: user.id, requesterName: user.username });
}

export function listRequests(uid: string, cid: string) {
  requireRole(cid, uid, ADMIN);
  return db.select({ id: s.joinRequests.id, createdAt: s.joinRequests.createdAt, userId: s.users.id, username: s.users.username, displayName: s.profiles.displayName })
    .from(s.joinRequests).innerJoin(s.users, eq(s.users.id, s.joinRequests.requesterId))
    .innerJoin(s.profiles, eq(s.profiles.userId, s.users.id))
    .where(and(eq(s.joinRequests.communityId, cid), eq(s.joinRequests.status, "pending"))).orderBy(asc(s.joinRequests.createdAt)).all();
}

export function decideRequest(uid: string, rid: string, action: "approve" | "reject") {
  const r = db.select().from(s.joinRequests).where(eq(s.joinRequests.id, rid)).get();
  if (!r || !r.communityId) throw new HttpError(404, "Request not found");
  requireRole(r.communityId, uid, ADMIN);
  if (r.status !== "pending") throw new HttpError(409, "This request was already handled");
  const c = getCommunity(r.communityId);
  db.transaction((tx) => {
    tx.update(s.joinRequests).set({ status: action === "approve" ? "approved" : "rejected", decidedAt: new Date(), decidedBy: uid }).where(eq(s.joinRequests.id, rid)).run();
    if (action === "approve")
      tx.insert(s.communityMembers).values({ communityId: c.id, userId: r.requesterId, role: "member" }).onConflictDoNothing().run();
  });
  notify(r.requesterId, action === "approve" ? "community_join_accepted" : "community_join_rejected", { communityId: c.id, communityName: c.name });
}

// ---------- Roles & ownership ----------
function doTransfer(cid: string, fromId: string, toId: string, demoteTo: "member") {
  db.transaction((tx) => {
    tx.update(s.communities).set({ ownerId: toId }).where(eq(s.communities.id, cid)).run();
    tx.update(s.communityMembers).set({ role: "owner" }).where(and(eq(s.communityMembers.communityId, cid), eq(s.communityMembers.userId, toId))).run();
    tx.update(s.communityMembers).set({ role: demoteTo }).where(and(eq(s.communityMembers.communityId, cid), eq(s.communityMembers.userId, fromId))).run();
    tx.insert(s.ownershipTransfers).values({ entityType: "community", entityId: cid, fromUserId: fromId, toUserId: toId }).run();
  });
}

/** Instant transfer: target needs no acceptance and cannot refuse. */
export function transferOwnership(user: SessionUser, cid: string, toId: string) {
  const c = getCommunity(cid);
  requireRole(cid, user.id, ["owner"]);
  if (toId === user.id) throw new HttpError(400, "Pick another member");
  if (!membership(cid, toId)) throw new HttpError(400, "That user is not a member of this community");
  doTransfer(cid, user.id, toId, "member");
  notify(toId, "community_ownership_transferred", { communityId: cid, communityName: c.name, fromName: user.username });
}

export function leave(user: SessionUser, cid: string, newOwnerId?: string) {
  const c = getCommunity(cid);
  const m = requireRole(cid, user.id, ["owner", "co_owner", "member"]);
  if (m.role === "owner") {
    if (!newOwnerId) throw new HttpError(400, "Choose a new owner before leaving");
    transferOwnership(user, cid, newOwnerId);
  }
  db.delete(s.communityMembers).where(and(eq(s.communityMembers.communityId, cid), eq(s.communityMembers.userId, user.id))).run();
  void c;
}

export function stepDown(uid: string, cid: string) {
  const m = requireRole(cid, uid, ["owner", "co_owner"]);
  if (m.role === "owner") throw new HttpError(400, "The owner must transfer ownership instead");
  db.update(s.communityMembers).set({ role: "member" }).where(and(eq(s.communityMembers.communityId, cid), eq(s.communityMembers.userId, uid))).run();
}

export function inviteCoCreator(user: SessionUser, cid: string, targetId: string) {
  const c = getCommunity(cid);
  requireRole(cid, user.id, ADMIN);
  const t = membership(cid, targetId);
  if (!t) throw new HttpError(400, "That user is not a member of this community");
  if (t.role !== "member") throw new HttpError(409, "That member is already a creator");
  const dup = db.select({ id: s.invitations.id }).from(s.invitations).where(and(
    eq(s.invitations.communityId, cid), eq(s.invitations.inviteeId, targetId), eq(s.invitations.type, "co_creator"), eq(s.invitations.status, "pending"))).get();
  if (dup) throw new HttpError(409, "An invitation is already pending");
  const id = crypto.randomUUID();
  db.insert(s.invitations).values({ id, type: "co_creator", inviterId: user.id, inviteeId: targetId, communityId: cid }).run();
  notify(targetId, "co_creator_invite", { invitationId: id, communityId: cid, communityName: c.name, inviterName: user.username });
}

export function listInvitations(uid: string) {
  return db.select({ id: s.invitations.id, communityId: s.communities.id, communityName: s.communities.name, inviter: s.users.username, createdAt: s.invitations.createdAt })
    .from(s.invitations).innerJoin(s.communities, eq(s.communities.id, s.invitations.communityId))
    .innerJoin(s.users, eq(s.users.id, s.invitations.inviterId))
    .where(and(eq(s.invitations.inviteeId, uid), eq(s.invitations.type, "co_creator"), eq(s.invitations.status, "pending"))).all();
}

export function respondInvitation(uid: string, iid: string, action: "accept" | "decline") {
  const inv = db.select().from(s.invitations).where(eq(s.invitations.id, iid)).get();
  if (!inv || inv.inviteeId !== uid || !inv.communityId) throw new HttpError(404, "Invitation not found");
  if (inv.status !== "pending") throw new HttpError(409, "This invitation was already handled");
  const m = membership(inv.communityId, uid);
  if (action === "accept" && (!m || m.role !== "member")) {
    db.update(s.invitations).set({ status: "expired" }).where(eq(s.invitations.id, iid)).run();
    throw new HttpError(409, "This invitation is no longer valid");
  }
  db.transaction((tx) => {
    tx.update(s.invitations).set({ status: action === "accept" ? "accepted" : "declined" }).where(eq(s.invitations.id, iid)).run();
    if (action === "accept")
      tx.update(s.communityMembers).set({ role: "co_owner" }).where(and(eq(s.communityMembers.communityId, inv.communityId!), eq(s.communityMembers.userId, uid))).run();
  });
}

// ---------- Delete ----------
export function remove(user: SessionUser, cid: string) {
  const c = getCommunity(cid);
  requireRole(cid, user.id, ["owner"]);
  const others = db.select({ id: s.communityMembers.userId }).from(s.communityMembers).where(eq(s.communityMembers.communityId, cid)).all()
    .map((r) => r.id).filter((id) => id !== user.id);
  // Rooms die with the community: close their history and tell their members (Phase 4).
  const rooms = db.select({ id: s.rooms.id, title: s.rooms.title }).from(s.rooms).where(eq(s.rooms.communityId, cid)).all();
  const roomIds = rooms.map((r) => r.id);
  const roomAudience = roomIds.length
    ? db.select({ roomId: s.roomMembers.roomId, userId: s.roomMembers.userId }).from(s.roomMembers).where(inArray(s.roomMembers.roomId, roomIds)).all()
    : [];
  db.transaction((tx) => {
    if (roomIds.length)
      tx.update(s.collaborationHistory).set({ leftAt: new Date() })
        .where(and(inArray(s.collaborationHistory.roomId, roomIds), isNull(s.collaborationHistory.leftAt))).run();
    // FK cascades remove members, requests, invitations and ALL rooms of this community.
    tx.delete(s.communities).where(eq(s.communities.id, cid)).run();
    for (const id of others) tx.insert(s.notifications).values({ userId: id, type: "community_deleted", payload: { communityName: c.name } }).run();
    for (const m of roomAudience) {
      if (m.userId === user.id) continue;
      tx.insert(s.notifications).values({ userId: m.userId, type: "room_deleted", payload: { roomTitle: rooms.find((r) => r.id === m.roomId)!.title } }).run();
    }
  });
}
