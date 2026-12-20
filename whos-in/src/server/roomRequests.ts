import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema as s } from "./db";
import { HttpError } from "./http";
import type { SessionUser } from "./auth";
import { notify } from "./notify";
import { requireOwner } from "./rooms";
import { visibleTo } from "./discovery";

const count = (rid: string) => db.select({ n: sql<number>`count(*)` }).from(s.roomMembers).where(eq(s.roomMembers.roomId, rid)).get()!.n;
const pendingInvite = (rid: string, uid: string) =>
  db.select().from(s.invitations).where(and(eq(s.invitations.roomId, rid), eq(s.invitations.inviteeId, uid), eq(s.invitations.type, "room_invite"), eq(s.invitations.status, "pending"))).get();
const reqsOf = (rid: string, uid: string) =>
  db.select().from(s.joinRequests).where(and(eq(s.joinRequests.roomId, rid), eq(s.joinRequests.requesterId, uid))).all();

/** Swipe-right / "Request to join". Never grants membership. Full rooms accept (and store) requests. */
export function requestJoin(user: SessionUser, rid: string) {
  const r = db.select().from(s.rooms).where(eq(s.rooms.id, rid)).get();
  if (!r) throw new HttpError(404, "Room not found");
  if (db.select().from(s.roomMembers).where(and(eq(s.roomMembers.roomId, rid), eq(s.roomMembers.userId, user.id))).get()) throw new HttpError(409, "You're already in this room");
  // Same rules as discovery: hidden / restricted rooms look like they don't exist.
  if (!db.all(sql`select 1 as x from rooms r where r.id = ${rid} and ${visibleTo(user.id)}`).length) throw new HttpError(404, "Room not found");
  const prior = reqsOf(rid, user.id);
  const inv = pendingInvite(rid, user.id);
  if (prior.some((x) => x.status === "pending")) throw new HttpError(409, "You already have a pending request for this room");
  if (prior.some((x) => x.status === "rejected") && !inv) throw new HttpError(409, "The creator declined your earlier request");
  const requestId = crypto.randomUUID();
  db.transaction((tx) => {
    tx.insert(s.joinRequests).values({ id: requestId, requesterId: user.id, roomId: rid }).run();
    if (inv) tx.update(s.invitations).set({ status: "accepted" }).where(eq(s.invitations.id, inv.id)).run();
  });
  notify(r.ownerId, "room_join_request", { requestId, roomId: rid, roomTitle: r.title, requesterId: user.id, requesterName: user.username });
  return { requestId, full: count(rid) >= r.capacity };
}

/** Creator approves/rejects. Capacity is enforced inside the transaction. Oldest-first ordering is the UI's job; any applicant may be chosen. */
export function decide(uid: string, requestId: string, action: "approve" | "reject") {
  const q = db.select().from(s.joinRequests).where(eq(s.joinRequests.id, requestId)).get();
  if (!q || !q.roomId) throw new HttpError(404, "Request not found");
  const room = requireOwner(q.roomId, uid);
  if (q.status !== "pending") throw new HttpError(409, "This request was already handled");
  const expired: string[] = [];
  db.transaction((tx) => {
    if (action === "reject") {
      tx.update(s.joinRequests).set({ status: "rejected", decidedAt: new Date(), decidedBy: uid }).where(eq(s.joinRequests.id, requestId)).run();
      return;
    }
    const n = tx.select({ n: sql<number>`count(*)` }).from(s.roomMembers).where(eq(s.roomMembers.roomId, room.id)).get()!.n;
    if (n >= room.capacity) throw new HttpError(409, "The room is full. You can approve requests once a spot opens up.");
    tx.update(s.joinRequests).set({ status: "approved", decidedAt: new Date(), decidedBy: uid }).where(eq(s.joinRequests.id, requestId)).run();
    tx.insert(s.roomMembers).values({ roomId: room.id, userId: q.requesterId, role: "member" }).onConflictDoNothing().run();
    tx.insert(s.collaborationHistory).values({ userId: q.requesterId, roomId: room.id, roomTitle: room.title, joinedAt: new Date() }).run();
    if (n + 1 >= room.capacity) {
      // Room just filled: every other pending request expires, stays in history, and applicants are told.
      const others = tx.select({ id: s.joinRequests.id, userId: s.joinRequests.requesterId }).from(s.joinRequests)
        .where(and(eq(s.joinRequests.roomId, room.id), eq(s.joinRequests.status, "pending"))).all();
      if (others.length) {
        tx.update(s.joinRequests).set({ status: "expired", decidedAt: new Date() }).where(inArray(s.joinRequests.id, others.map((o) => o.id))).run();
        for (const o of others) { tx.insert(s.notifications).values({ userId: o.userId, type: "room_request_expired", payload: { roomId: room.id, roomTitle: room.title } }).run(); expired.push(o.userId); }
      }
      tx.update(s.invitations).set({ status: "expired" }).where(and(eq(s.invitations.roomId, room.id), eq(s.invitations.type, "room_invite"), eq(s.invitations.status, "pending"))).run();
    }
  });
  notify(q.requesterId, action === "approve" ? "room_join_accepted" : "room_join_rejected", { roomId: room.id, roomTitle: room.title });
}

/** Creator invites specific accounts back into a room that has a vacancy. */
export function invite(user: SessionUser, rid: string, targetId: string) {
  const r = requireOwner(rid, user.id);
  if (targetId === user.id) throw new HttpError(400, "You can't invite yourself");
  const t = db.select({ id: s.users.id, status: s.users.status }).from(s.users).where(eq(s.users.id, targetId)).get();
  if (!t || t.status === "deleted") throw new HttpError(404, "User not found");
  if (db.select().from(s.roomMembers).where(and(eq(s.roomMembers.roomId, rid), eq(s.roomMembers.userId, targetId))).get()) throw new HttpError(409, "That user is already in this room");
  if (count(rid) >= r.capacity) throw new HttpError(409, "The room is full. Free up a spot before inviting someone.");
  if (r.communityId && !db.select().from(s.communityMembers).where(and(eq(s.communityMembers.communityId, r.communityId), eq(s.communityMembers.userId, targetId))).get())
    throw new HttpError(400, "That user isn't a member of this room's community");
  const prior = reqsOf(rid, targetId);
  if (prior.some((x) => x.status === "pending")) throw new HttpError(409, "That user already has a pending request. You can approve it instead.");
  if (pendingInvite(rid, targetId)) throw new HttpError(409, "An invitation is already pending");
  const id = crypto.randomUUID();
  db.insert(s.invitations).values({ id, type: "room_invite", inviterId: user.id, inviteeId: targetId, roomId: rid }).run();
  notify(targetId, prior.length ? "room_reopened" : "room_invite", { invitationId: id, roomId: rid, roomTitle: r.title, inviterName: user.username });
}

/** Search users to invite. With no query, shows people who previously requested this room. */
export function inviteCandidates(uid: string, rid: string, q: string) {
  const r = requireOwner(rid, uid);
  const term = q.toLowerCase().replace(/[%_]/g, "").trim();
  const prev = sql`exists (select 1 from join_requests j where j.room_id = ${rid} and j.requester_id = u.id)`;
  const cond = term ? sql`u.username_lower like ${`%${term}%`}` : prev;
  const comm = r.communityId ? sql`and exists (select 1 from community_members cm where cm.community_id = ${r.communityId} and cm.user_id = u.id)` : sql``;
  return db.all<{ id: string; username: string; displayName: string }>(sql`
    select u.id as id, u.username as username, p.display_name as displayName from users u join profiles p on p.user_id = u.id
    where u.status = 'active' and u.id <> ${uid} and ${cond} ${comm}
      and not exists (select 1 from room_members m where m.room_id = ${rid} and m.user_id = u.id)
    order by ${prev} desc, u.username_lower asc limit 20`);
}

/** Minimal notification feed (full Notifications experience is Phase 7). */
export function listNotifications(uid: string) {
  const rows = db.select().from(s.notifications).where(eq(s.notifications.userId, uid)).orderBy(sql`${s.notifications.createdAt} desc`).limit(50).all();
  const reqIds = rows.filter((n) => n.type === "room_join_request").map((n) => String(n.payload.requestId));
  const statuses = new Map(reqIds.length ? db.select({ id: s.joinRequests.id, status: s.joinRequests.status }).from(s.joinRequests).where(inArray(s.joinRequests.id, reqIds)).all().map((x) => [x.id, x.status]) : []);
  return rows.map((n) => {
    if (n.type !== "room_join_request") return n;
    const room = db.select({ capacity: s.rooms.capacity }).from(s.rooms).where(eq(s.rooms.id, String(n.payload.roomId))).get();
    return { ...n, requestStatus: statuses.get(String(n.payload.requestId)) ?? "gone", full: room ? count(String(n.payload.roomId)) >= room.capacity : false };
  });
}
