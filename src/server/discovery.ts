import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema as s } from "./db";
import { HttpError } from "./http";

/* ---------- Shared visibility rules (SQL fragments; alias `r` = rooms) ---------- */
const invited = (uid: string) => sql`exists (select 1 from invitations i where i.room_id = r.id and i.invitee_id = ${uid} and i.type = 'room_invite' and i.status = 'pending')`;
const isMember = (uid: string) => sql`exists (select 1 from room_members m where m.room_id = r.id and m.user_id = ${uid})`;
const isFull = sql`(select count(*) from room_members m where m.room_id = r.id) >= r.capacity`;

/** Who may see/discover a room: community rooms only to community members; hidden rooms / hidden-from users never — unless invited. */
export const visibleTo = (uid: string) => sql`(
  (r.access_type = 'public' or exists (select 1 from community_members cm where cm.community_id = r.community_id and cm.user_id = ${uid}))
  and ((r.is_hidden = 0 and not exists (select 1 from room_hidden_users h where h.room_id = r.id and h.user_id = ${uid})) or ${invited(uid)})
)`;

export function canViewRoom(uid: string, rid: string) {
  return db.all(sql`select 1 as x from rooms r where r.id = ${rid} and (${isMember(uid)} or ${visibleTo(uid)})`).length > 0;
}

/* ---------- Friends (table is populated in Phase 7; counts work now) ---------- */
const friendIds = (uid: string) => new Set(db.all<{ f: string }>(sql`
  select case when requester_id = ${uid} then addressee_id else requester_id end as f
  from friendships where status = 'accepted' and (requester_id = ${uid} or addressee_id = ${uid})`).map((x) => x.f));
export const friendCount = (uid: string) => friendIds(uid).size;

/* ---------- Cards ---------- */
function card(uid: string, rid: string, myFriends: Set<string>) {
  const r = db.select().from(s.rooms).where(eq(s.rooms.id, rid)).get();
  if (!r) return null;
  const owner = db.select({ id: s.users.id, username: s.users.username, displayName: s.profiles.displayName })
    .from(s.users).innerJoin(s.profiles, eq(s.profiles.userId, s.users.id)).where(eq(s.users.id, r.ownerId)).get()!;
  const members = db.select({ id: s.users.id, username: s.users.username, displayName: s.profiles.displayName })
    .from(s.roomMembers).innerJoin(s.users, eq(s.users.id, s.roomMembers.userId)).innerJoin(s.profiles, eq(s.profiles.userId, s.users.id))
    .where(eq(s.roomMembers.roomId, rid)).all();
  const comm = r.communityId ? db.select({ name: s.communities.name }).from(s.communities).where(eq(s.communities.id, r.communityId)).get() : null;
  const inv = db.all(sql`select 1 as x from rooms r where r.id = ${rid} and ${invited(uid)}`).length > 0;
  return {
    id: r.id, title: r.title, description: r.description, category: r.category, attributes: r.attributes, bannerKey: r.bannerKey,
    mode: r.mode, location: r.location, urgency: r.urgency, accessType: r.accessType, communityName: comm?.name ?? null,
    memberCount: members.length, capacity: r.capacity, hasAudio: !!r.audioUrl, invited: inv,
    creator: { username: owner.username, displayName: owner.displayName, about: r.creatorAbout, friendCount: friendIds(owner.id).size },
    // Member details only when the creator allows it; otherwise the client shows "Members hidden".
    membersVisible: r.showMembers,
    members: r.showMembers ? members.slice(0, 20).map((m) => ({ username: m.username, displayName: m.displayName, friendCount: friendIds(m.id).size })) : null,
    friendsInRoom: r.showMembers ? members.filter((m) => myFriends.has(m.id)).length : null,
  };
}

export function discover(uid: string, exclude: string[]) {
  const ex = exclude.slice(0, 200);
  const notIn = ex.length ? sql`and r.id not in (${sql.join(ex.map((i) => sql`${i}`), sql`, `)})` : sql``;
  const ids = db.all<{ id: string }>(sql`
    select r.id from rooms r
    where r.owner_id <> ${uid} and not ${isMember(uid)} and not ${isFull} and ${visibleTo(uid)}
      and (${invited(uid)} or not exists (select 1 from join_requests j where j.room_id = r.id and j.requester_id = ${uid}))
      ${notIn}
    order by ${invited(uid)} desc, r.priority desc, r.created_at desc limit 20`);
  const mine = friendIds(uid);
  return ids.map((x) => card(uid, x.id, mine)!);
}

/** Manual search by name. Full rooms are included. Exposes no members/links. */
export function search(uid: string, q: string) {
  const term = q.toLowerCase().replace(/[%_]/g, "").trim();
  if (!term) return [];
  const rows = db.all<{ id: string }>(sql`
    select r.id from rooms r
    where lower(r.title) like ${`%${term}%`} and (${isMember(uid)} or ${visibleTo(uid)})
    order by r.priority desc, r.created_at desc limit 20`);
  return rows.map(({ id }) => {
    const r = db.select().from(s.rooms).where(eq(s.rooms.id, id)).get()!;
    const n = db.select({ n: sql<number>`count(*)` }).from(s.roomMembers).where(eq(s.roomMembers.roomId, id)).get()!.n;
    const reqs = db.select({ status: s.joinRequests.status }).from(s.joinRequests).where(and(eq(s.joinRequests.roomId, id), eq(s.joinRequests.requesterId, uid))).all().map((x) => x.status);
    const inv = db.all(sql`select 1 as x from rooms r where r.id = ${id} and ${invited(uid)}`).length > 0;
    const status = r.ownerId === uid ? "owner" : db.select().from(s.roomMembers).where(and(eq(s.roomMembers.roomId, id), eq(s.roomMembers.userId, uid))).get() ? "member"
      : reqs.includes("pending") ? "pending" : reqs.includes("rejected") && !inv ? "declined" : "open";
    return { id, title: r.title, description: r.description.slice(0, 160), category: r.category, bannerKey: r.bannerKey, mode: r.mode, urgency: r.urgency,
      memberCount: n, capacity: r.capacity, full: n >= r.capacity, invited: inv, status };
  });
}

export function audioFor(uid: string, rid: string) {
  if (!canViewRoom(uid, rid)) throw new HttpError(404, "Not found");
  const r = db.select({ a: s.rooms.audioUrl }).from(s.rooms).where(eq(s.rooms.id, rid)).get();
  const m = r?.a?.match(/^data:(audio\/[\w.+-]+)(?:;[^,]*)?;base64,(.*)$/s);
  if (!m) throw new HttpError(404, "No audio");
  return { type: m[1], data: Buffer.from(m[2], "base64") };
}
