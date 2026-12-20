import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema as s } from "./db";
import { HttpError } from "./http";
import type { SessionUser } from "./auth";

const N = sql<number>`count(*)`;

/** What a link-holder may see about a room. Same rules as discovery: hidden rooms and rooms hidden from you are 404; community rooms only open to community members. */
export function roomPreview(uid: string, rid: string) {
  const r = db.select().from(s.rooms).where(eq(s.rooms.id, rid)).get();
  if (!r) throw new HttpError(404, "This link is no longer valid");
  if (db.select().from(s.roomMembers).where(and(eq(s.roomMembers.roomId, rid), eq(s.roomMembers.userId, uid))).get()) return { state: "member" as const, roomId: rid, title: r.title, isHidden: r.isHidden };
  const invited = !!db.select().from(s.invitations).where(and(eq(s.invitations.roomId, rid), eq(s.invitations.inviteeId, uid), eq(s.invitations.type, "room_invite"), eq(s.invitations.status, "pending"))).get();
  if (!invited && (r.isHidden || db.select().from(s.roomHiddenUsers).where(and(eq(s.roomHiddenUsers.roomId, rid), eq(s.roomHiddenUsers.userId, uid))).get())) throw new HttpError(404, "This link is no longer valid");
  if (r.accessType === "community" && r.communityId) {
    const inC = db.select().from(s.communityMembers).where(and(eq(s.communityMembers.communityId, r.communityId), eq(s.communityMembers.userId, uid))).get();
    if (!inC) {
      const c = db.select({ name: s.communities.name }).from(s.communities).where(eq(s.communities.id, r.communityId)).get();
      return { state: "community_only" as const, communityId: r.communityId, communityName: c?.name ?? "a community" };
    }
  }
  const count = db.select({ n: N }).from(s.roomMembers).where(eq(s.roomMembers.roomId, rid)).get()!.n;
  const owner = db.select({ username: s.users.username, displayName: s.profiles.displayName }).from(s.users).innerJoin(s.profiles, eq(s.profiles.userId, s.users.id)).where(eq(s.users.id, r.ownerId)).get();
  const pending = !!db.select().from(s.joinRequests).where(and(eq(s.joinRequests.roomId, rid), eq(s.joinRequests.requesterId, uid), eq(s.joinRequests.status, "pending"))).get();
  return {
    state: "open" as const, pending, full: count >= r.capacity,
    room: { id: r.id, title: r.title, description: r.description, category: r.category, mode: r.mode, location: r.location, urgency: r.urgency, capacity: r.capacity, memberCount: count, bannerKey: r.bannerKey, creator: owner ?? null },
  };
}

export function communityPreview(uid: string, cid: string) {
  const c = db.select().from(s.communities).where(eq(s.communities.id, cid)).get();
  if (!c) throw new HttpError(404, "This link is no longer valid");
  const mine = db.select({ role: s.communityMembers.role }).from(s.communityMembers).where(and(eq(s.communityMembers.communityId, cid), eq(s.communityMembers.userId, uid))).get();
  const members = db.select({ n: N }).from(s.communityMembers).where(eq(s.communityMembers.communityId, cid)).get()!.n;
  const community = { id: c.id, name: c.name, description: c.description, logoUrl: c.logoUrl, memberCount: members };
  if (mine) return { state: "member" as const, role: mine.role, community };
  const pending = !!db.select().from(s.joinRequests).where(and(eq(s.joinRequests.communityId, cid), eq(s.joinRequests.requesterId, uid), eq(s.joinRequests.status, "pending"))).get();
  return { state: "open" as const, pending, community };
}

/** Link-based membership request. The passcode is bypassed on purpose — the creator still has to approve. */
export function requestCommunity(user: SessionUser, cid: string) {
  const p = communityPreview(user.id, cid);
  if (p.state === "member") throw new HttpError(409, "You're already a member");
  if (p.pending) throw new HttpError(409, "Your request is already waiting for approval");
  const open = db.select({ n: N }).from(s.joinRequests).where(and(eq(s.joinRequests.requesterId, user.id), eq(s.joinRequests.status, "pending"))).get()!.n;
  if (open >= 20) throw new HttpError(429, "You have too many pending requests — wait for some to be decided");
  db.insert(s.joinRequests).values({ requesterId: user.id, communityId: cid }).run();
  return { ok: true };
}
