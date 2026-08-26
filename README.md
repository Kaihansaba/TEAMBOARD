# Team Board

A small internal task board for 3 people (Kai, Ana, Emmanuel). Weeks × lanes grid of
cards, a files view, drag-and-drop, realtime sync via Supabase. Whole board is one
JSON blob in a single Supabase row.

## Stack

Vite + React + TypeScript + Tailwind CSS + `@supabase/supabase-js` + `@dnd-kit`. No
router, no component library — two views toggled by local state.

## Local setup

```bash
npm install
cp .env.example .env   # fill in your Supabase URL + anon/publishable key
npm run dev
```

### One-time Supabase setup (required before first run)

The app expects a `board` table and a `team-files` storage bucket. These are **not**
created automatically — run the SQL once:

1. Open your Supabase project → **SQL Editor**.
2. Paste the contents of [`supabase/schema.sql`](supabase/schema.sql) and run it.
   This creates the `board` table, seeds row `id=1`, enables Realtime on the table,
   creates the `team-files` storage bucket, and sets permissive anon read/write
   policies (see note on RLS below).
3. Confirm in **Table Editor** that `public.board` has one row with `id = 1`.

## Deploying to Cloudflare Pages (from GitHub)

1. Push this repo to GitHub.
2. In the Cloudflare dashboard: **Workers & Pages → Create → Pages → Connect to Git**,
   pick the repo.
3. Build settings: **Build command** `npm run build`, **Build output directory** `dist`.
   Framework preset can be left as "None" or "Vite".
4. Add environment variables (Pages project → **Settings → Environment variables**,
   set for both Production and Preview): `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY`.
5. Save and deploy. Cloudflare will build and deploy on every push to the connected
   branch; the first deploy runs immediately.

## Locking it down with Cloudflare Access (email allowlist)

The Supabase RLS policy on this table is intentionally wide-open (any anon key can
read/write the one board row) — that's only acceptable because the app itself sits
behind Cloudflare Access. Set that up too:

1. In the Cloudflare dashboard, go to **Zero Trust → Access → Applications → Add an
   application → Self-hosted**.
2. Set the application domain to your Pages project's domain (e.g.
   `teamboard.pages.dev` or a custom domain attached to it).
3. Add a policy, e.g. "Team allow": Action **Allow**, include rule **Emails** →
   list the 3 addresses (Kai's, Ana's, Emmanuel's).
4. Save. Visiting the site now requires signing in with one of those emails via a
   one-time PIN (or your configured identity provider) before Cloudflare forwards the
   request to Pages.
5. Optional: enable **App Launcher** so the team has a bookmarkable login portal.

## Data model

Single row in `public.board` (`id = 1`), `data jsonb`:

```json
{
  "weeks": [{ "id": "...", "label": "W35 · 24 Aug", "startDate": "2026-08-24" }],
  "cards": [{ "id": "...", "weekId": "...", "lane": "kai", "title": "...", "status": "received", "comment": "", "color": null, "createdAt": "..." }],
  "files": [{ "id": "...", "name": "...", "path": "...", "mime": "...", "size": 0, "weekId": null, "cardId": null, "uploadedAt": "..." }]
}
```

Client loads this row on startup, holds it in React state, and writes the whole blob
back on every change (debounced 500ms). A Realtime subscription on `postgres_changes`
merges in updates from other tabs/teammates whenever the incoming `updated_at` is
newer than the local one — last write wins.

## Project structure

```
src/
  config.ts        lane + status + color config, env reads
  types.ts         BoardData / Week / Card / FileMeta types
  lib/supabase.ts  Supabase client
  lib/board.ts      load / debounced save / realtime subscribe / week helpers
  components/
    Board.tsx       week × lane grid, drag-and-drop
    Card.tsx        single card
    CardPanel.tsx   side panel editor
    Files.tsx       upload dropzone + file table
  App.tsx           board state, header, view toggle, export/import JSON
supabase/schema.sql  table, seed row, realtime, RLS, storage bucket + policies
```

## Notes / known trade-offs

- Last-write-wins concurrency — fine for 3 people, not built for concurrent edits to
  the same card.
- No auth in the app itself; access control is delegated entirely to Cloudflare
  Access in front.
- RLS policies are permissive by design (see above) — do not point this schema at a
  publicly reachable Supabase project without Cloudflare Access (or similar) in front.
