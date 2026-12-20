import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema as s } from "./db";
import { HttpError } from "./http";
import type { SessionUser } from "./auth";

/** Private community + reported person is an ordinary member → that community's admins. Everything else → platform admins. Reports never ban anyone. */
export function createReport(user: SessionUser, i: { reportedUserId: string; reason: string; details: string; communityId?: string }) {
  if (i.reportedUserId === user.id) throw new HttpError(400, "You can't report yourself");
  const t = db.select({ id: s.users.id, status: s.users.status }).from(s.users).where(eq(s.users.id, i.reportedUserId)).get();
  if (!t || t.status === "deleted") throw new HttpError(404, "User not found");
  let routedTo: "platform" | "community_admin" = "platform", communityId: string | null = null;
  if (i.communityId) {
    const c = db.select({ id: s.communities.id, visibility: s.communities.visibility }).from(s.communities).where(eq(s.communities.id, i.communityId)).get();
    if (!c) throw new HttpError(404, "Community not found");
    const roles = db.select({ uid: s.communityMembers.userId, role: s.communityMembers.role }).from(s.communityMembers)
      .where(and(eq(s.communityMembers.communityId, c.id), inArray(s.communityMembers.userId, [user.id, t.id]))).all();
    if (roles.length < 2) throw new HttpError(400, "You can only report members of a community you both belong to");
    communityId = c.id;
    if (c.visibility === "private" && roles.find((r) => r.uid === t.id)!.role === "member") routedTo = "community_admin";
  }
  const dup = db.select({ id: s.reports.id }).from(s.reports).where(and(eq(s.reports.reporterId, user.id), eq(s.reports.reportedUserId, t.id), eq(s.reports.status, "open"), eq(s.reports.routedTo, routedTo))).get();
  if (dup) throw new HttpError(409, "You've already reported this account — it's awaiting review");
  db.insert(s.reports).values({ reporterId: user.id, reportedUserId: t.id, communityId, routedTo, reason: i.reason, details: i.details }).run();
  return { ok: true, routedTo };
}

export const isPlatformAdmin = (uid: string) => db.select({ r: s.users.role }).from(s.users).where(eq(s.users.id, uid)).get()?.r === "admin";
const adminCommunities = (uid: string) => db.select({ id: s.communityMembers.communityId }).from(s.communityMembers)
  .where(and(eq(s.communityMembers.userId, uid), inArray(s.communityMembers.role, ["owner", "co_owner"]))).all().map((x) => x.id);

/** Reports this person is responsible for: platform admins → platform-routed, community admins → their communities' reports. */
export function handleable(uid: string) {
  const platform = isPlatformAdmin(uid), comms = adminCommunities(uid);
  if (!platform && !comms.length) return null;
  const rows = [
    ...(platform ? db.select().from(s.reports).where(eq(s.reports.routedTo, "platform")).orderBy(desc(s.reports.createdAt)).limit(100).all() : []),
    ...(comms.length ? db.select().from(s.reports).where(and(eq(s.reports.routedTo, "community_admin"), inArray(s.reports.communityId, comms))).orderBy(desc(s.reports.createdAt)).limit(100).all() : []),
  ];
  const uids = [...new Set(rows.flatMap((r) => [r.reporterId, r.reportedUserId]))];
  const names = new Map(uids.length ? db.select({ id: s.users.id, username: s.users.username }).from(s.users).where(inArray(s.users.id, uids)).all().map((u) => [u.id, u.username]) : []);
  const cids = [...new Set(rows.map((r) => r.communityId).filter((x): x is string => !!x))];
  const cn = new Map(cids.length ? db.select({ id: s.communities.id, name: s.communities.name }).from(s.communities).where(inArray(s.communities.id, cids)).all().map((c) => [c.id, c.name]) : []);
  return {
    platform,
    reports: rows.map((r) => ({ id: r.id, reason: r.reason, details: r.details, status: r.status, routedTo: r.routedTo, createdAt: r.createdAt,
      reporter: names.get(r.reporterId) ?? "?", reported: names.get(r.reportedUserId) ?? "?", communityName: r.communityId ? cn.get(r.communityId) ?? null : null })),
  };
}

export function setReportStatus(user: SessionUser, rid: string, status: "reviewed" | "dismissed" | "actioned") {
  const r = db.select().from(s.reports).where(eq(s.reports.id, rid)).get();
  const allowed = r && (r.routedTo === "platform" ? isPlatformAdmin(user.id) : !!r.communityId && adminCommunities(user.id).includes(r.communityId));
  if (!r || !allowed) throw new HttpError(404, "Report not found");
  db.update(s.reports).set({ status, handledBy: user.id }).where(eq(s.reports.id, rid)).run(); // no automatic account action
  return { ok: true };
}
