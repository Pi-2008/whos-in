import "server-only";
import { and, asc, eq, like, ne, sql } from "drizzle-orm";
import { db, schema as s } from "./db";
import { HttpError } from "./http";
import { notify } from "./notify";
import type { SessionUser } from "./auth";
import { isPlatformAdmin } from "./reports";
import { privacyOf } from "@/lib/privacy";

/* ---------- Settings ---------- */
export function getSettings(uid: string) {
  const u = db.select({ username: s.users.username, email: s.users.email, isPremium: s.users.isPremium, status: s.users.status, deletionRequestedAt: s.users.deletionRequestedAt, createdAt: s.users.createdAt, privacy: s.profiles.privacy })
    .from(s.users).innerJoin(s.profiles, eq(s.profiles.userId, s.users.id)).where(eq(s.users.id, uid)).get();
  if (!u) throw new HttpError(404, "User not found");
  const { privacy, ...account } = u;
  return { account: { ...account, isAdmin: isPlatformAdmin(uid) }, privacy: privacyOf(privacy) };
}

export function updatePrivacy(uid: string, patch: Record<string, unknown>) {
  const row = db.select({ p: s.profiles.privacy }).from(s.profiles).where(eq(s.profiles.userId, uid)).get();
  db.update(s.profiles).set({ privacy: { ...(row?.p ?? {}), ...patch }, updatedAt: new Date() }).where(eq(s.profiles.userId, uid)).run();
  return { privacy: privacyOf({ ...(row?.p ?? {}), ...patch }) };
}

/* ---------- Account deletion: users request, platform admins carry it out ---------- */
export function requestDeletion(uid: string) {
  db.update(s.users).set({ status: "deletion_requested", deletionRequestedAt: new Date() }).where(and(eq(s.users.id, uid), eq(s.users.status, "active"))).run();
  return { ok: true };
}
export function cancelDeletion(uid: string) {
  db.update(s.users).set({ status: "active", deletionRequestedAt: null }).where(and(eq(s.users.id, uid), eq(s.users.status, "deletion_requested"))).run();
  return { ok: true };
}

function requireAdmin(uid: string) { if (!isPlatformAdmin(uid)) throw new HttpError(403, "Administrators only"); }

export function deletionRequests(adminId: string) {
  requireAdmin(adminId);
  return db.select({ id: s.users.id, username: s.users.username, email: s.users.email, requestedAt: s.users.deletionRequestedAt })
    .from(s.users).where(eq(s.users.status, "deletion_requested")).orderBy(asc(s.users.deletionRequestedAt)).all();
}

/** Permanently deletes an account that asked to be deleted. Rooms/communities they own go to the longest-standing member (or are deleted if nobody is left). */
export function deleteAccount(admin: SessionUser, targetId: string) {
  requireAdmin(admin.id);
  if (targetId === admin.id) throw new HttpError(400, "Another administrator must delete your account");
  const t = db.select({ id: s.users.id, status: s.users.status }).from(s.users).where(eq(s.users.id, targetId)).get();
  if (!t) throw new HttpError(404, "User not found");
  if (t.status !== "deletion_requested") throw new HttpError(409, "This user has not requested deletion");
  const notes: [string, string, Record<string, unknown>][] = [];
  db.transaction((tx) => {
    for (const r of tx.select().from(s.rooms).where(eq(s.rooms.ownerId, targetId)).all()) {
      const next = tx.select({ uid: s.roomMembers.userId }).from(s.roomMembers).where(and(eq(s.roomMembers.roomId, r.id), ne(s.roomMembers.userId, targetId))).orderBy(asc(s.roomMembers.joinedAt)).get();
      if (next) {
        tx.update(s.rooms).set({ ownerId: next.uid }).where(eq(s.rooms.id, r.id)).run();
        tx.update(s.roomMembers).set({ role: "owner" }).where(and(eq(s.roomMembers.roomId, r.id), eq(s.roomMembers.userId, next.uid))).run();
        tx.insert(s.ownershipTransfers).values({ entityType: "room", entityId: r.id, fromUserId: targetId, toUserId: next.uid }).run();
        notes.push([next.uid, "room_ownership_transferred", { roomId: r.id, roomTitle: r.title, fromName: "a deleted account" }]);
      } else tx.delete(s.rooms).where(eq(s.rooms.id, r.id)).run();
    }
    for (const c of tx.select().from(s.communities).where(eq(s.communities.ownerId, targetId)).all()) {
      const next = tx.select({ uid: s.communityMembers.userId }).from(s.communityMembers).where(and(eq(s.communityMembers.communityId, c.id), ne(s.communityMembers.userId, targetId)))
        .orderBy(sql`case when ${s.communityMembers.role} = 'co_owner' then 0 else 1 end`, asc(s.communityMembers.joinedAt)).get();
      if (next) {
        tx.update(s.communities).set({ ownerId: next.uid }).where(eq(s.communities.id, c.id)).run();
        tx.update(s.communityMembers).set({ role: "owner" }).where(and(eq(s.communityMembers.communityId, c.id), eq(s.communityMembers.userId, next.uid))).run();
        tx.insert(s.ownershipTransfers).values({ entityType: "community", entityId: c.id, fromUserId: targetId, toUserId: next.uid }).run();
        notes.push([next.uid, "community_ownership_transferred", { communityId: c.id, communityName: c.name, fromName: "a deleted account" }]);
      } else tx.delete(s.communities).where(eq(s.communities.id, c.id)).run(); // its rooms cascade
    }
    tx.update(s.joinRequests).set({ decidedBy: null }).where(eq(s.joinRequests.decidedBy, targetId)).run();
    tx.update(s.reports).set({ handledBy: null }).where(eq(s.reports.handledBy, targetId)).run();
    tx.delete(s.users).where(eq(s.users.id, targetId)).run(); // profile, memberships, friendships, messages, notifications… cascade
  });
  for (const [uid, type, payload] of notes) notify(uid, type, payload);
  return { ok: true };
}

/* ---------- Premium (no payments yet — administrators grant it) ---------- */
export function setPremium(admin: SessionUser, targetId: string, premium: boolean) {
  requireAdmin(admin.id);
  const r = db.update(s.users).set({ isPremium: premium }).where(eq(s.users.id, targetId)).run();
  if (!r.changes) throw new HttpError(404, "User not found");
  db.update(s.rooms).set({ priority: premium ? 1 : 0 }).where(eq(s.rooms.ownerId, targetId)).run(); // discovery priority follows the owner's plan
  return { ok: true };
}

export function adminSearchUsers(adminId: string, q: string) {
  requireAdmin(adminId);
  const term = q.toLowerCase().replace(/[%_]/g, "").trim();
  if (term.length < 2) return [];
  return db.select({ id: s.users.id, username: s.users.username, isPremium: s.users.isPremium, status: s.users.status })
    .from(s.users).where(like(s.users.usernameLower, `%${term}%`)).orderBy(asc(s.users.usernameLower)).limit(15).all();
}
