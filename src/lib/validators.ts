import { z } from "zod";
import { BANNER_KEYS } from "./banners";
import { CATEGORY_KEYS } from "./categories";
import { THEME_KEYS, ITEM_KEYS } from "./space";
import { censor, hasBlocked, isReservedUsername, CLEAN_MSG } from "./moderation";

// Moderation: names/titles are rejected, free text is censored (Phase 8).
const clean = (v: string) => !hasBlocked(v);

export const registerSchema = z.object({
  username: z.string().trim().min(3).max(24).regex(/^[A-Za-z0-9_]+$/, "Letters, numbers and underscores only")
    .refine((v) => !isReservedUsername(v), "That username is reserved").refine(clean, CLEAN_MSG),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, "At least 8 characters").max(128),
});
export const loginSchema = z.object({
  identifier: z.string().trim().min(1), // email or username
  password: z.string().min(1),
});

export const createCommunitySchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(40, "Name is too long").refine(clean, CLEAN_MSG),
  description: z.string().trim().max(500, "Description is too long").transform(censor).default(""),
  passcode: z.string().min(4, "Passcode must be at least 4 characters").max(64),
  logoUrl: z.string().max(60000).startsWith("data:image/").optional(),
});
export const joinSchema = z.object({ passcode: z.string().min(1, "Enter the passcode") });
export const userIdSchema = z.object({ userId: z.string().min(1) });
export const leaveSchema = z.object({ newOwnerId: z.string().min(1).optional() });
export const decisionSchema = z.object({ action: z.enum(["approve", "reject"]) });
export const inviteResponseSchema = z.object({ action: z.enum(["accept", "decline"]) });

// ---------- Rooms (Phase 4) ----------

const whatsappOk = (v: string) => {
  if (v === "") return true; // empty clears the link
  try {
    const u = new URL(v);
    return u.protocol === "https:" && ["chat.whatsapp.com", "wa.me", "www.whatsapp.com", "whatsapp.com"].includes(u.hostname);
  } catch { return false; }
};
export const MAX_AUDIO_CHARS = 1_400_000; // ~1 MB of audio once base64-encoded; plenty for 30 s

const roomFields = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(60, "Title is too long").refine(clean, CLEAN_MSG),
  description: z.string().trim().max(1000, "Description is too long").transform(censor),
  capacity: z.number({ error: "Enter the number of members" }).int().min(2, "A room needs at least 2 members").max(500, "Maximum is 500 members"),
  urgency: z.enum(["slow", "immediate"]),
  mode: z.enum(["online", "offline"]),
  location: z.string().trim().max(120, "Location is too long"),
  creatorAbout: z.string().trim().max(500, "About is too long").transform(censor),
  whatsappLink: z.string().trim().max(200).refine(whatsappOk, "Enter a valid WhatsApp group link (https://chat.whatsapp.com/…)"),
  bannerKey: z.enum(BANNER_KEYS, "Choose a banner"),
  category: z.enum(CATEGORY_KEYS, "Choose a category"),
  attributes: z.array(z.string().trim().min(1).max(20, "Tags are max 20 characters").refine(clean, CLEAN_MSG)).max(6, "Up to 6 tags"),
  audioUrl: z.string().max(MAX_AUDIO_CHARS, "Audio file is too large").startsWith("data:audio/", "Invalid audio file").nullable(),
});

export const createRoomSchema = roomFields.partial({ attributes: true, audioUrl: true, location: true, whatsappLink: true, creatorAbout: true, description: true })
  .extend({ accessType: z.enum(["public", "community"]), communityId: z.string().min(1).optional() })
  .superRefine((v, ctx) => {
    if (v.mode === "offline" && !v.location?.trim()) ctx.addIssue({ code: "custom", path: ["location"], message: "Enter a location for an offline room" });
    if (v.accessType === "community" && !v.communityId) ctx.addIssue({ code: "custom", path: ["communityId"], message: "Select a community" });
  });

// Partial patch + visibility toggles. Access type / community are fixed after creation.
export const updateRoomSchema = roomFields.partial().extend({ isHidden: z.boolean().optional(), showMembers: z.boolean().optional() });
export const hiddenUserSchema = z.object({ identifier: z.string().trim().min(1, "Enter a username or user ID").max(80) });

// ---------- Discovery & requests (Phase 5) ----------
export const decideRoomRequestSchema = decisionSchema;

// ---------- Room interface (Phase 6) ----------
export const sendMessageSchema = z.object({ body: z.string().trim().min(1, "Type a message").max(1000, "Message is too long (max 1000 characters)").transform(censor) });
export const readScopeSchema = z.object({ scope: z.enum(["chat", "meetings", "members"]) });

const host = (v: string, ok: (h: string) => boolean) => { try { const u = new URL(v); return u.protocol === "https:" && ok(u.hostname.toLowerCase()); } catch { return false; } };
export const createMeetingSchema = z.object({
  kind: z.enum(["zoom", "meet", "physical"]),
  title: z.string().trim().min(2, "Give the meeting a title").max(80, "Title is too long").refine(clean, CLEAN_MSG),
  description: z.string().trim().max(500, "Description is too long").transform(censor).default(""),
  startsAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Choose a valid date and time"),
  link: z.string().trim().max(300).optional(),
  location: z.string().trim().max(160, "Location is too long").optional(),
}).superRefine((v, ctx) => {
  if (v.kind === "zoom" && !(v.link && host(v.link, (h) => h === "zoom.us" || h.endsWith(".zoom.us"))))
    ctx.addIssue({ code: "custom", path: ["link"], message: "Enter a valid Zoom link (https://zoom.us/j/…)" });
  if (v.kind === "meet" && !(v.link && host(v.link, (h) => h === "meet.google.com")))
    ctx.addIssue({ code: "custom", path: ["link"], message: "Enter a valid Google Meet link (https://meet.google.com/…)" });
  if (v.kind === "physical" && !v.location?.trim())
    ctx.addIssue({ code: "custom", path: ["location"], message: "Enter where the meeting will be held" });
});

export const updateSpaceSchema = z.object({
  theme: z.enum(THEME_KEYS).optional(),
  items: z.array(z.enum(ITEM_KEYS)).max(ITEM_KEYS.length).refine((a) => new Set(a).size === a.length, "Duplicate items").optional(),
});

// ---------- Profile, friends, notifications (Phase 7) ----------
export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1, "Display name is required").max(40, "Display name is too long").refine(clean, CLEAN_MSG).optional(),
  bio: z.string().trim().max(300, "Bio is too long (300 max)").transform(censor).optional(),
  contactInfo: z.string().trim().max(120, "Contact info is too long").optional(),
}).refine((v) => Object.keys(v).length > 0, "Nothing to update");
export const inboxReadSchema = z.object({ all: z.boolean().optional(), ids: z.array(z.string()).max(100).optional() });

// ---------- Moderation, sharing, settings (Phase 8) ----------
export const REPORT_REASONS = ["harassment", "spam", "inappropriate_content", "impersonation", "unsafe_behavior", "other"] as const;
export const createReportSchema = z.object({
  reportedUserId: z.string().min(1),
  reason: z.enum(REPORT_REASONS, "Choose a reason"),
  details: z.string().trim().max(500, "Details are too long (500 max)").default(""),
  communityId: z.string().min(1).optional(),
});
export const reportStatusSchema = z.object({ status: z.enum(["reviewed", "dismissed", "actioned"]) });
export const updatePrivacySchema = z.object({
  contactVisibility: z.enum(["friends", "nobody"]).optional(),
  allowFriendRequests: z.boolean().optional(),
  discoverable: z.boolean().optional(),
}).refine((v) => Object.keys(v).length > 0, "Nothing to update");
export const premiumSchema = z.object({ premium: z.boolean() });
