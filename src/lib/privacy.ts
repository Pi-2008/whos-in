export type Privacy = { contactVisibility: "friends" | "nobody"; allowFriendRequests: boolean; discoverable: boolean };
/** Normalises the free-form `profiles.privacy` JSON, defaulting to the most permissive-but-safe values. */
export const privacyOf = (raw: Record<string, unknown> | null | undefined): Privacy => ({
  contactVisibility: raw?.contactVisibility === "nobody" ? "nobody" : "friends",
  allowFriendRequests: raw?.allowFriendRequests !== false,
  discoverable: raw?.discoverable !== false,
});
