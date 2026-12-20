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
