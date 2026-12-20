import { z } from "zod";

export const registerSchema = z.object({
  username: z.string().trim().min(3).max(24).regex(/^[A-Za-z0-9_]+$/, "Letters, numbers and underscores only"),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, "At least 8 characters").max(128),
});
export const loginSchema = z.object({
  identifier: z.string().trim().min(1), // email or username
  password: z.string().min(1),
});

export const createCommunitySchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(40, "Name is too long"),
  description: z.string().trim().max(500, "Description is too long").default(""),
  passcode: z.string().min(4, "Passcode must be at least 4 characters").max(64),
  logoUrl: z.string().max(60000).startsWith("data:image/").optional(),
});
export const joinSchema = z.object({ passcode: z.string().min(1, "Enter the passcode") });
export const userIdSchema = z.object({ userId: z.string().min(1) });
export const leaveSchema = z.object({ newOwnerId: z.string().min(1).optional() });
export const decisionSchema = z.object({ action: z.enum(["approve", "reject"]) });
export const inviteResponseSchema = z.object({ action: z.enum(["accept", "decline"]) });
