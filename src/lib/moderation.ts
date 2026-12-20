import { BLOCKED_WORDS, RESERVED_USERNAMES } from "./blocklist";

const CLASS: Record<string, string> = { a: "a@4", e: "e3", i: "i1!|", l: "l1|", o: "o0", s: "s$5", t: "t7", g: "g9", b: "b8" };
const esc = (c: string) => c.replace(/[\\\]^-]/g, "\\$&");
const SEP = "[^A-Za-z0-9\\s]*"; // punctuation allowed between letters (f.u.c.k) — not spaces, to avoid false positives
const pattern = (w: string) => [...w].map((c) => `[${esc(CLASS[c] ?? c)}*]+`).join(SEP) // "*" stands in for any letter (f**k);
// Not preceded/followed by another letter or digit; common suffixes tolerated (fucking, shits, …).
const SUFFIXES = ["ing", "ed", "er", "ers", "s", "y", "in"].map((x) => [...x].join(SEP)).join("|");
const RE = new RegExp(`(?<![A-Za-z0-9])(?:${BLOCKED_WORDS.map(pattern).join("|")})(?:${SEP}(?:${SUFFIXES}))?(?![A-Za-z0-9])`, "gi");

export const hasBlocked = (text: string) => { RE.lastIndex = 0; return RE.test(text); };
/** Replaces blocked words with asterisks, keeping the rest of the text as written. */
export const censor = (text: string) => text.replace(RE, (m) => "*".repeat(m.length));
export const isReservedUsername = (u: string) => RESERVED_USERNAMES.includes(u.toLowerCase());
export const CLEAN_MSG = "Please avoid inappropriate language";
