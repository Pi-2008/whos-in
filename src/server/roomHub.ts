import "server-only";
import { and, asc, desc, eq, gt, lt, ne, sql } from "drizzle-orm";
import { db, schema as s } from "./db";
import { HttpError } from "./http";
import type { SessionUser } from "./auth";
import { getRoomFor, requireOwner } from "./rooms";
import { DEFAULT_ITEMS, DEFAULT_THEME } from "@/lib/space";

const MEETING_LENGTH_MS = 2 * 3600_000; // a meeting counts as "upcoming/ongoing" for 2 h after it starts
const count = (q: { get: () => { n: number } | undefined }) => q.get()?.n ?? 0;
const N = sql<number>`count(*)`;

/* ---------- Chat ---------- */
const msgSelect = {
  id: s.roomMessages.id, body: s.roomMessages.body, createdAt: s.roomMessages.createdAt,
  userId: s.users.id, username: s.users.username, displayName: s.profiles.displayName,
};
const msgQuery = () => db.select(msgSelect).from(s.roomMessages)
  .innerJoin(s.users, eq(s.users.id, s.roomMessages.userId)).innerJoin(s.profiles, eq(s.profiles.userId, s.users.id));

/** `after` → newer messages (polling). Otherwise the latest page, or the page before `before` (scroll-back). */
export function messages(uid: string, rid: string, o: { after?: number; before?: number }) {
  getRoomFor(rid, uid);
  const inRoom = eq(s.roomMessages.roomId, rid);
  if (o.after !== undefined) return { messages: msgQuery().where(and(inRoom, gt(s.roomMessages.id, o.after))).orderBy(asc(s.roomMessages.id)).limit(100).all(), hasMore: false };
  const page = 50;
  const rows = msgQuery().where(and(inRoom, o.before !== undefined ? lt(s.roomMessages.id, o.before) : undefined)).orderBy(desc(s.roomMessages.id)).limit(page + 1).all();
  return { messages: rows.slice(0, page).reverse(), hasMore: rows.length > page };
}

export function sendMessage(user: SessionUser, rid: string, body: string) {
  getRoomFor(rid, user.id);
  const recent = count(db.select({ n: N }).from(s.roomMessages).where(and(eq(s.roomMessages.userId, user.id), gt(s.roomMessages.createdAt, new Date(Date.now() - 60_000)))));
  if (recent >= 30) throw new HttpError(429, "You're sending messages too fast. Wait a moment.");
  const row = db.insert(s.roomMessages).values({ roomId: rid, userId: user.id, body }).returning({ id: s.roomMessages.id }).get();
  return { id: row.id };
}

/* ---------- Unread / new-activity counters ---------- */
type Scope = "chat" | "meetings" | "members";
const readRow = (rid: string, uid: string) => db.select().from(s.roomReads).where(and(eq(s.roomReads.roomId, rid), eq(s.roomReads.userId, uid))).get();
const later = (a: Date | null | undefined, b: Date) => (a && +a > +b ? a : b);

/** Unread chat messages, new meetings and new members since the user last looked (never before they joined). */
function counters(uid: string, rid: string, joinedAt: Date) {
  const rr = readRow(rid, uid);
  const messages = count(db.select({ n: N }).from(s.roomMessages).where(and(
    eq(s.roomMessages.roomId, rid), gt(s.roomMessages.id, rr?.lastMessageId ?? 0), ne(s.roomMessages.userId, uid), gt(s.roomMessages.createdAt, new Date(+joinedAt - 1)))));
  const meetings = count(db.select({ n: N }).from(s.roomMeetings).where(and(
    eq(s.roomMeetings.roomId, rid), ne(s.roomMeetings.createdBy, uid), gt(s.roomMeetings.createdAt, later(rr?.meetingsSeenAt, joinedAt)), gt(s.roomMeetings.startsAt, new Date(Date.now() - MEETING_LENGTH_MS)))));
  const members = count(db.select({ n: N }).from(s.roomMembers).where(and(
    eq(s.roomMembers.roomId, rid), ne(s.roomMembers.userId, uid), gt(s.roomMembers.joinedAt, later(rr?.membersSeenAt, joinedAt)))));
  return { messages, meetings, members, total: messages + meetings + members };
}

export function activity(uid: string, rid: string) {
  getRoomFor(rid, uid);
  const m = db.select({ j: s.roomMembers.joinedAt }).from(s.roomMembers).where(and(eq(s.roomMembers.roomId, rid), eq(s.roomMembers.userId, uid))).get()!;
  return counters(uid, rid, m.j);
}

export function markRead(uid: string, rid: string, scope: Scope) {
  getRoomFor(rid, uid);
  const now = new Date();
  const lastMessageId = scope === "chat" ? (db.select({ m: sql<number>`coalesce(max(${s.roomMessages.id}), 0)` }).from(s.roomMessages).where(eq(s.roomMessages.roomId, rid)).get()?.m ?? 0) : 0;
  const set = scope === "chat" ? { lastMessageId } : scope === "meetings" ? { meetingsSeenAt: now } : { membersSeenAt: now };
  db.insert(s.roomReads).values({ roomId: rid, userId: uid, ...set }).onConflictDoUpdate({ target: [s.roomReads.roomId, s.roomReads.userId], set }).run();
}

/* ---------- Meetings ---------- */
export function meetings(uid: string, rid: string) {
  const r = getRoomFor(rid, uid);
  const cutoff = Date.now() - MEETING_LENGTH_MS;
  const rows = db.select({
    id: s.roomMeetings.id, kind: s.roomMeetings.kind, title: s.roomMeetings.title, description: s.roomMeetings.description,
    link: s.roomMeetings.link, location: s.roomMeetings.location, startsAt: s.roomMeetings.startsAt,
  }).from(s.roomMeetings).where(eq(s.roomMeetings.roomId, rid)).orderBy(asc(s.roomMeetings.startsAt)).limit(200).all();
  return { canManage: r.ownerId === uid, meetings: rows.map((m) => ({ ...m, past: +m.startsAt < cutoff })) };
}

export function createMeeting(user: SessionUser, rid: string, i: { kind: "zoom" | "meet" | "physical"; title: string; description: string; startsAt: string; link?: string; location?: string }) {
  requireOwner(rid, user.id);
  const upcoming = count(db.select({ n: N }).from(s.roomMeetings).where(and(eq(s.roomMeetings.roomId, rid), gt(s.roomMeetings.startsAt, new Date()))));
  if (upcoming >= 50) throw new HttpError(400, "Too many upcoming meetings. Delete some first.");
  const id = crypto.randomUUID();
  db.insert(s.roomMeetings).values({
    id, roomId: rid, createdBy: user.id, kind: i.kind, title: i.title, description: i.description, startsAt: new Date(i.startsAt),
    link: i.kind === "physical" ? null : i.link!, location: i.kind === "physical" ? i.location!.trim() : null,
  }).run();
  return { id };
}

export function deleteMeeting(user: SessionUser, rid: string, mid: string) {
  requireOwner(rid, user.id);
  const r = db.delete(s.roomMeetings).where(and(eq(s.roomMeetings.id, mid), eq(s.roomMeetings.roomId, rid))).run();
  if (!r.changes) throw new HttpError(404, "Meeting not found");
}

/* ---------- Digital environment ---------- */
export function getSpace(uid: string, rid: string) {
  getRoomFor(rid, uid);
  const e = db.select().from(s.roomEnvironments).where(eq(s.roomEnvironments.roomId, rid)).get();
  return { theme: e?.theme ?? DEFAULT_THEME, items: e?.items ?? DEFAULT_ITEMS };
}

export function updateSpace(user: SessionUser, rid: string, p: { theme?: string; items?: string[] }) {
  requireOwner(rid, user.id);
  const cur = getSpace(user.id, rid);
  const v = { theme: p.theme ?? cur.theme, items: p.items ?? cur.items, updatedAt: new Date() };
  db.insert(s.roomEnvironments).values({ roomId: rid, ...v }).onConflictDoUpdate({ target: s.roomEnvironments.roomId, set: v }).run();
  return { theme: v.theme, items: v.items };
}

/* ---------- Joined rooms (every room the user is in, incl. ones they own) ---------- */
export function listJoined(uid: string) {
  const rows = db.select({
    id: s.rooms.id, title: s.rooms.title, capacity: s.rooms.capacity, urgency: s.rooms.urgency, mode: s.rooms.mode, location: s.rooms.location,
    bannerKey: s.rooms.bannerKey, accessType: s.rooms.accessType, whatsappLink: s.rooms.whatsappLink, communityName: s.communities.name,
    role: s.roomMembers.role, joinedAt: s.roomMembers.joinedAt,
  }).from(s.roomMembers).innerJoin(s.rooms, eq(s.rooms.id, s.roomMembers.roomId)).leftJoin(s.communities, eq(s.communities.id, s.rooms.communityId))
    .where(eq(s.roomMembers.userId, uid)).orderBy(desc(s.roomMembers.joinedAt)).limit(100).all();
  const cutoff = new Date(Date.now() - MEETING_LENGTH_MS);
  return rows.map((r) => {
    const last = msgQuery().where(eq(s.roomMessages.roomId, r.id)).orderBy(desc(s.roomMessages.id)).limit(1).get();
    const next = db.select({ title: s.roomMeetings.title, startsAt: s.roomMeetings.startsAt, kind: s.roomMeetings.kind }).from(s.roomMeetings)
      .where(and(eq(s.roomMeetings.roomId, r.id), gt(s.roomMeetings.startsAt, cutoff))).orderBy(asc(s.roomMeetings.startsAt)).limit(1).get();
    return {
      ...r, memberCount: count(db.select({ n: N }).from(s.roomMembers).where(eq(s.roomMembers.roomId, r.id))),
      unread: counters(uid, r.id, r.joinedAt),
      lastMessage: last ? { body: last.body.slice(0, 120), username: last.username, createdAt: last.createdAt } : null,
      nextMeeting: next ?? null,
    };
  });
}
