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
