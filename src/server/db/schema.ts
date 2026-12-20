import { sql } from "drizzle-orm";
import { sqliteTable, text, integer, primaryKey, unique, index, check } from "drizzle-orm/sqlite-core";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const createdAt = () => integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date());
const uid = (name: string) => text(name).notNull().references(() => users.id, { onDelete: "cascade" });

// ---------- Users & profiles ----------
export const users = sqliteTable("users", {
  id: id(),
  username: text("username").notNull(),
  usernameLower: text("username_lower").notNull().unique(), // duplicate-name prevention
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["user", "admin"] }).notNull().default("user"), // platform admin
  isPremium: integer("is_premium", { mode: "boolean" }).notNull().default(false),
  status: text("status", { enum: ["active", "deletion_requested", "deleted"] }).notNull().default("active"),
  deletionRequestedAt: integer("deletion_requested_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

export const profiles = sqliteTable("profiles", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull(),
  bio: text("bio").notNull().default(""),
  avatarUrl: text("avatar_url"),
  contactInfo: text("contact_info").notNull().default(""),
  privacy: text("privacy", { mode: "json" }).$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Friend count (accepted rows) = experience/level.
export const friendships = sqliteTable("friendships", {
  id: id(),
  requesterId: uid("requester_id"),
  addresseeId: uid("addressee_id"),
  status: text("status", { enum: ["pending", "accepted", "declined"] }).notNull().default("pending"),
  createdAt: createdAt(),
}, (t) => [unique().on(t.requesterId, t.addresseeId), index("friendships_addressee_idx").on(t.addresseeId)]);

// ---------- Communities ----------
export const communities = sqliteTable("communities", {
  id: id(),
  name: text("name").notNull(),
  nameLower: text("name_lower").notNull().unique(),
  description: text("description").notNull().default(""),
  logoUrl: text("logo_url"),
  passcodeHash: text("passcode_hash").notNull(),
  visibility: text("visibility", { enum: ["public", "private"] }).notNull().default("private"),
  ownerId: text("owner_id").notNull().references(() => users.id), // current primary creator
  createdAt: createdAt(),
});

export const communityMembers = sqliteTable("community_members", {
  communityId: text("community_id").notNull().references(() => communities.id, { onDelete: "cascade" }),
  userId: uid("user_id"),
  role: text("role", { enum: ["owner", "co_owner", "member"] }).notNull().default("member"),
  // Personal-map removal (Phase 2): hides sticker without leaving the community.
  hiddenFromMap: integer("hidden_from_map", { mode: "boolean" }).notNull().default(false),
  joinedAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.communityId, t.userId] }), index("cm_user_idx").on(t.userId)]);

// ---------- Rooms ----------
export const rooms = sqliteTable("rooms", {
  id: id(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  category: text("category", {
    enum: ["academic_workplace", "projects_challenges", "learning_development", "social_activities"],
  }),
  attributes: text("attributes", { mode: "json" }).$type<string[]>().notNull().default([]),
  capacity: integer("capacity").notNull(), // required number of members
  urgency: text("urgency", { enum: ["slow", "immediate"] }).notNull().default("slow"),
  audioUrl: text("audio_url"), // 30s audio tag
  bannerKey: text("banner_key"),
  mode: text("mode", { enum: ["online", "offline"] }).notNull().default("online"),
  location: text("location"),
  creatorAbout: text("creator_about").notNull().default(""),
  whatsappLink: text("whatsapp_link"),
  accessType: text("access_type", { enum: ["public", "community"] }).notNull().default("public"),
  communityId: text("community_id").references(() => communities.id, { onDelete: "cascade" }), // deleting community deletes rooms
  ownerId: text("owner_id").notNull().references(() => users.id),
  isHidden: integer("is_hidden", { mode: "boolean" }).notNull().default(false), // hide from discovery
  showMembers: integer("show_members", { mode: "boolean" }).notNull().default(true), // member visibility
  priority: integer("priority").notNull().default(0), // premium discovery priority
  // Relax-period (cooldown) — reserved, NOT active in any phase yet.
  relaxPeriodEndsAt: integer("relax_period_ends_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
}, (t) => [
  index("rooms_community_idx").on(t.communityId),
  index("rooms_owner_idx").on(t.ownerId),
  check("rooms_access_chk", sql`(${t.accessType} = 'community') = (${t.communityId} IS NOT NULL)`),
]);

export const roomMembers = sqliteTable("room_members", {
  roomId: text("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
  userId: uid("user_id"),
  role: text("role", { enum: ["owner", "member"] }).notNull().default("member"),
  joinedAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.roomId, t.userId] }), index("rm_user_idx").on(t.userId)]);

// "Hide from specific users" list.
export const roomHiddenUsers = sqliteTable("room_hidden_users", {
  roomId: text("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
  userId: uid("user_id"),
}, (t) => [primaryKey({ columns: [t.roomId, t.userId] })]);

// ---------- Requests & invitations ----------
// A request targets exactly one of a room or a community.
export const joinRequests = sqliteTable("join_requests", {
  id: id(),
  requesterId: uid("requester_id"),
  roomId: text("room_id").references(() => rooms.id, { onDelete: "cascade" }),
  communityId: text("community_id").references(() => communities.id, { onDelete: "cascade" }),
  status: text("status", { enum: ["pending", "approved", "rejected", "expired", "cancelled"] }).notNull().default("pending"),
  createdAt: createdAt(), // chronological order, oldest first
  decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
  decidedBy: text("decided_by").references(() => users.id),
}, (t) => [
  index("jr_room_idx").on(t.roomId, t.status),
  index("jr_community_idx").on(t.communityId, t.status),
  check("jr_target_chk", sql`(${t.roomId} IS NULL) <> (${t.communityId} IS NULL)`),
]);

// Room re-invites and co-creator invitations.
export const invitations = sqliteTable("invitations", {
  id: id(),
  type: text("type", { enum: ["room_invite", "co_creator"] }).notNull(),
  inviterId: uid("inviter_id"),
  inviteeId: uid("invitee_id"),
  roomId: text("room_id").references(() => rooms.id, { onDelete: "cascade" }),
  communityId: text("community_id").references(() => communities.id, { onDelete: "cascade" }),
  status: text("status", { enum: ["pending", "accepted", "declined", "expired"] }).notNull().default("pending"),
  createdAt: createdAt(),
}, (t) => [index("inv_invitee_idx").on(t.inviteeId, t.status)]);

// Audit trail of ownership changes (rooms and communities).
export const ownershipTransfers = sqliteTable("ownership_transfers", {
  id: id(),
  entityType: text("entity_type", { enum: ["room", "community"] }).notNull(),
  entityId: text("entity_id").notNull(),
  fromUserId: text("from_user_id").notNull(),
  toUserId: text("to_user_id").notNull(),
  createdAt: createdAt(),
});

// ---------- Notifications, reports, history ----------
export const notifications = sqliteTable("notifications", {
  id: id(),
  userId: uid("user_id"),
  type: text("type").notNull(), // e.g. join_request, accepted, rejected, removed, deleted, co_creator_invite...
  payload: text("payload", { mode: "json" }).$type<Record<string, unknown>>().notNull().default({}),
  readAt: integer("read_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
}, (t) => [index("notif_user_idx").on(t.userId, t.readAt)]);

export const reports = sqliteTable("reports", {
  id: id(),
  reporterId: uid("reporter_id"),
  reportedUserId: uid("reported_user_id"),
  communityId: text("community_id").references(() => communities.id, { onDelete: "set null" }),
  routedTo: text("routed_to", { enum: ["community_admin", "platform"] }).notNull(), // set by community visibility
  reason: text("reason").notNull(),
  details: text("details").notNull().default(""),
  status: text("status", { enum: ["open", "reviewed", "dismissed", "actioned"] }).notNull().default("open"),
  handledBy: text("handled_by").references(() => users.id),
  createdAt: createdAt(),
});

// One row per user per room they have participated in (survives room deletion via title snapshot).
export const collaborationHistory = sqliteTable("collaboration_history", {
  id: id(),
  userId: uid("user_id"),
  roomId: text("room_id"), // intentionally no FK: history outlives the room
  roomTitle: text("room_title").notNull(),
  joinedAt: integer("joined_at", { mode: "timestamp_ms" }).notNull(),
  leftAt: integer("left_at", { mode: "timestamp_ms" }),
}, (t) => [index("ch_user_idx").on(t.userId)]);

export const collaborationPartners = sqliteTable("collaboration_partners", {
  historyId: text("history_id").notNull().references(() => collaborationHistory.id, { onDelete: "cascade" }),
  partnerId: text("partner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.historyId, t.partnerId] })]);

// Reserved for the relax-period feature (not exposed or enforced yet).
export const cooldowns = sqliteTable("cooldowns", {
  id: id(),
  userId: uid("user_id"),
  scope: text("scope").notNull(),
  endsAt: integer("ends_at", { mode: "timestamp_ms" }).notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
});

// ---------- Room interface (Phase 6) ----------
// Integer autoincrement id gives a gap-free cursor for chat polling.
export const roomMessages = sqliteTable("room_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  roomId: text("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
  userId: uid("user_id"),
  body: text("body").notNull(),
  createdAt: createdAt(),
}, (t) => [index("rmsg_room_idx").on(t.roomId, t.id)]);

export const roomMeetings = sqliteTable("room_meetings", {
  id: id(),
  roomId: text("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
  createdBy: uid("created_by"),
  kind: text("kind", { enum: ["zoom", "meet", "physical"] }).notNull(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  link: text("link"), // zoom / meet
  location: text("location"), // physical
  startsAt: integer("starts_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: createdAt(),
}, (t) => [index("rmeet_room_idx").on(t.roomId, t.startsAt)]);

// Per-member "last seen" pointers; unread counts are derived from them. Missing row = nothing seen since joining.
export const roomReads = sqliteTable("room_reads", {
  roomId: text("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
  userId: uid("user_id"),
  lastMessageId: integer("last_message_id").notNull().default(0),
  meetingsSeenAt: integer("meetings_seen_at", { mode: "timestamp_ms" }),
  membersSeenAt: integer("members_seen_at", { mode: "timestamp_ms" }),
}, (t) => [primaryKey({ columns: [t.roomId, t.userId] })]);

// Creator-customisable miniature digital space. No row = defaults.
export const roomEnvironments = sqliteTable("room_environments", {
  roomId: text("room_id").primaryKey().references(() => rooms.id, { onDelete: "cascade" }),
  theme: text("theme").notNull().default("cafe"),
  items: text("items", { mode: "json" }).$type<string[]>().notNull().default([]),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
