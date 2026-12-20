# WHO'S IN

Next.js (App Router, TS) + Tailwind + SQLite (Drizzle) + JWT-cookie auth.

## Run
    npm install
    cp .env.example .env.local   # set AUTH_SECRET (32+ chars)
    npm run dev                  # http://localhost:3000 (DB auto-migrates on first start)

Scripts: `db:generate` (after schema edits), `db:migrate`, `db:reset`, `typecheck`, `build`.

## Layout
- `src/server/db/schema.ts` – all tables (users, profiles, friendships, communities, rooms, requests, invitations, notifications, reports, history, cooldowns)
- `src/server/auth.ts` – sessions, `requireUser()` (pages), `requireApiUser()` (routes)
- `src/app/(auth)` login/register · `src/app/(app)` guarded pages · `src/app/api` route handlers
- `src/components/ui` reusable primitives · `src/components/layout` shell/nav · `src/lib/nav.ts` nav config

## Phase 4 — Rooms (create / manage / ownership)
- `src/server/rooms.ts` – room service (create, list mine, detail, update, visibility, hidden users, remove member, transfer/leave, delete). No schema migration was needed.
- `src/app/api/rooms/**` – `GET/POST /api/rooms`, `GET/PATCH/DELETE /api/rooms/:id`, `members` (search), `members/:uid` (remove), `requests` (pending + history), `transfer`, `leave`, `hidden-users`.
- UI: `/rooms/new`, `/rooms/mine`, `/rooms/:id` (manage), `/rooms/:id/edit`; components in `src/components/room/`; banner presets in `src/lib/banners.ts`.
- Rules: capacity includes the creator (min 2); non-members get 404 for any room; only the creator can manage; community rooms require community membership; audio tag ≤ 30 s / ~1 MB (stored as data URL).

## Phase 5 — Discovery & join requests
- `src/server/discovery.ts` – shared visibility rules (SQL), swipe feed, name search, audio access, friend counts. `src/server/roomRequests.ts` – request / approve / reject, capacity enforcement + expiry, invitations, minimal notification feed.
- API: `GET /api/discover?exclude=`, `GET /api/rooms?q=`, `GET /api/rooms/:id/audio` (Range-capable), `POST /api/rooms/:id/join-requests`, `POST /api/room-requests/:rid`, `POST /api/rooms/:id/invitations`, `GET /api/rooms/:id/invite-candidates`, `GET /api/notifications`.
- UI: `/rooms/join` (Discover swipe deck + Search), `/notifications` (join requests with Accept/Reject), room page request controls + "Invite users". Create/Edit Room now has category + tags.
- Rules: public rooms → everyone; community rooms → community members only; hidden / hidden-from-user rooms never appear (search, request and audio included) unless the user is invited; full rooms are excluded from swipe but searchable; requests to full rooms stay pending (Accept/Reject disabled until a spot opens; creator may pick any applicant, oldest listed first); when a room fills, all other pending requests expire and applicants are notified; a declined user can only re-request after being invited.

## Phase 6 — Room interface, chat & digital environment
- Schema (migration `0001`): `room_messages`, `room_meetings`, `room_reads` (per-member last-seen pointers; unread counts are derived), `room_environments` (creator's theme + items).
- `src/server/roomHub.ts` – chat (cursor paging, 30 msgs/min/user), meetings, unread counters, space config, joined-rooms list. Every function goes through `getRoomFor`, so non-members (and removed members) get 404s.
- API: `GET/POST /api/rooms/:id/messages` (`?after=` polling, `?before=` scroll-back), `GET/POST /api/rooms/:id/meetings`, `DELETE …/meetings/:mid`, `GET/POST /api/rooms/:id/activity` (unread counts / mark read; scopes `chat|meetings|members`), `GET/PATCH /api/rooms/:id/space`, `GET /api/rooms/joined`.
- UI: `/rooms/:id` is now `RoomHub` (tabs: Space · Chat · Meetings · Members · Manage/Details). The Phase 4/5 `RoomView` is reused unchanged as the Manage (owner) / Details (member) tab. `/rooms/joined` lists joined rooms; `RoomsTabs` switches between Created and Joined.
- Digital space (`RoomSpace`): members wander as avatars, walk to points of interest (coffee bar, sofa, …), idle-bob, show chat messages as speech bubbles; creator picks a theme and which items exist (`src/lib/space.ts`).
- Rules: only the creator plans/deletes meetings (zoom.us / meet.google.com https links, or a physical location); WhatsApp link is visible only to members; unread = messages + new meetings + new members since the member last looked (never before they joined); green badge on tabs, Joined Rooms and My Rooms cards. Chat is polled (3 s) – no websockets needed yet.

## Phase 7 — Profile, friends & notifications
- No schema migration (uses existing `friendships`, `collaboration_history`, `notifications`, `invitations`, `join_requests`, `reports`).
- `src/server/social.ts` – profile (me / public / edit), friends (list, request, accept/decline, remove/cancel, user search), `friendCounts()`, collaboration history. `src/server/inbox.ts` – notification feed + actions. `src/lib/level.ts` – level from friend count (level = 1 + ⌊√friends⌋).
- API: `GET/PATCH /api/profile`, `GET /api/people?q=`, `GET /api/people/:username`, `GET/POST /api/friends`, `POST/DELETE /api/friends/:id`, `GET/POST /api/inbox` (feed / mark read), `POST /api/inbox/community-requests/:id`, `POST /api/inbox/invitations/:id`. Room requests reuse `POST /api/room-requests/:id`. The old `GET /api/notifications` is left untouched.
- UI: `/profile` (Overview · Friends · Rooms & communities · History), `/people/:username`, `/notifications` (Needs your action · Room activity · Updates). Room member list shows each member's friend count only when the creator enabled member visibility.
- Rules: friend count = level; contact info is visible to friends only; a mutual request auto-accepts; declined requests can't be re-sent by the same person; history is derived from `collaboration_history` (survives room deletion) and partners are people whose time in the room overlapped yours; room activity notifications come from the Phase 6 unread counters (no row per message); community requests can be decided by creators and co-creators only (others get 404).

## Phase 8 — Moderation, sharing, premium & settings
- No schema migration. New services: `server/reports.ts`, `server/accounts.ts` (settings, deletion, premium), `server/share.ts`. New libs: `lib/moderation.ts` + `lib/blocklist.ts` (extend the word list there), `lib/privacy.ts`, `lib/qr.ts` (dependency-free QR encoder, v1–10, level M), `lib/poster.ts` (canvas poster).
- **Reporting** – `POST /api/reports` (from a profile's "Report this account"). Reported person is an ordinary member of a *private* shared community → that community's admins; otherwise (no community, public community, or the target is an admin) → platform administrators. Reports show live in the admins' Notifications; `/admin` lets them mark Reviewed / Action taken / Dismiss. Nothing is ever banned automatically.
- **Text moderation** – enforced in the zod schemas (`lib/validators.ts`): usernames, display names, community names, room/meeting titles and tags are *rejected*; chat messages, bios, room/community/meeting descriptions and "about the creator" are *censored* (`****`). Reserved usernames (admin, support, …) are blocked. Not retroactive.
- **Premium** – admins toggle it in `/admin` (no payments yet); doing so sets `rooms.priority` on all of that user's rooms, which discovery already sorts by.
- **Sharing** – 🔗 Share button in every room (dialog) and on each community in Profile → Rooms & communities: copy link, WhatsApp, native share, QR PNG, poster PNG. Links open `/share/room/:id` or `/share/community/:id`: preview + Request to join. Rooms reuse `POST /api/rooms/:id/join-requests` (all Phase 5 rules apply; hidden rooms / rooms hidden from you give 404; community rooms redirect non-members to the community page). Community link requests skip the passcode — the creator still approves.
- **Settings** (`/settings`) – account details, privacy (contact info visibility, accept friend requests, appear in search — all enforced server-side), moderation info + profile lookup for reporting, account-deletion request/cancel.
- **Account deletion** – users request; platform admins delete from `/admin` (only accounts that requested). Rooms/communities they own go to the longest-standing member (co-creators first for communities) or are deleted if empty; new owners are notified.
- **Admins** – make the first one in SQL: `UPDATE users SET role='admin' WHERE username_lower='yourname';`. Community creators/co-creators can open `/admin` to handle their community's reports.
- Relax-period/cooldown architecture is untouched and not exposed.

## Phase 9 — Integration, security & final notes
**Verified by running the app** (`npm run build`, then 141 live HTTP checks in `tests/`, 0 failures): registration (duplicate/reserved/blocked usernames, duplicate email), community create/join/approve/transfer/delete (rooms cascade), public vs community room discovery and search, hidden / hidden-from-user rooms, full-room capacity (full rooms excluded from swipe but searchable and requestable; requests expire when the room fills; declined users need an invitation), invitations, room ownership transfer, chat (members only, censored), meetings (creator only, host-checked links), WhatsApp link (members only), reports (private community -> community admin, otherwise platform admin, never auto-ban), admin-only routes, premium discovery priority, account deletion (request + admin delete, ownership handed on), settings/privacy, share links.

**Fixes in Phase 9**
- Share links: a user invited to a hidden room can now open its share link (previously 404 even though they could request to join).
- Share links: max 20 pending join requests per user (429 beyond that) to stop link-spam.

## Setup
    npm install
    cp .env.example .env.local        # set AUTH_SECRET (32+ random chars: openssl rand -hex 32)
    npm run dev                       # http://localhost:3000, DB auto-migrates (./data/whosin.db)
Production: `npm run build && npm start`.
Env vars: `AUTH_SECRET` (required), `DATABASE_PATH` (default `./data/whosin.db`).
Make an admin: register, then `sqlite3 data/whosin.db "UPDATE users SET role='admin' WHERE username_lower='yourname';"`.

**Run the tests:** start the app (`npx next start -p 3999` after a build, on a fresh `data/` folder), then `npm run test:integration`.

## Known limitations
- Chat is polled every 3 s (no websockets). Premium is admin-granted (no payments). Relax-period/cooldown stays in the backend, not exposed.
- Not tested in a real browser here: visual layout, mobile responsiveness, swipe gestures, isometric animations, audio playback, QR scanning, poster download. Please click through these once.
- Text moderation uses a simple word list (`src/lib/blocklist.ts`); extend it for your audience. Not retroactive.
- Account deletion reassigns ownership with its own code path (same rules as normal transfer).
- Community share links skip the passcode (creator still approves).
