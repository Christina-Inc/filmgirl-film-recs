# filmgirl recs

A personal "what to watch next" site. It blends:

- **Letterboxd**: diary entries sync from the public RSS feed once a day (or on demand from admin); the full history comes in by uploading the "Export your data" zip.
- **Serializd**: imported from a CSV or pasted lines. Serializd has no public API and its site is behind a Cloudflare bot check, so automated sync isn't possible.
- **TMDB**: metadata, posters, where to stream, and similar/recommended titles.
- **Friends**: anyone with the link can recommend a title at `/recommend`; recs wait in an approval queue in `/admin`.

Each night the recommender gathers candidates (TMDB neighbours of titles you rated ≥4★ or liked, weighted toward the last year, plus approved friend recs and your watchlist), scores them against your taste profile (genre and director/creator affinity, TMDB quality, and how well each friend's past picks landed), then has Claude choose the final ~30 and write a one-line reason for each. Without an Anthropic key it falls back to the heuristic order with template reasons.

## Stack

Next.js 16 (App Router, Cache Components) · Tailwind 4 · Drizzle ORM · Postgres on Neon (embedded PGlite locally) · Anthropic SDK · Vercel Cron · Vitest

## Local development

```bash
npm install
cp .env.example .env.local   # fill in TMDB_API_KEY at minimum
npm run dev
```

With `DATABASE_URL` unset, the app uses an embedded Postgres (PGlite) in `.data/` and migrates it automatically. To sign in to `/admin` locally without GitHub, set `OWNER_GITHUB_LOGIN` and `DEV_OWNER_LOGIN` to the same login and visit `/api/auth/dev-login` (disabled in production).

**No API keys?** `node scripts/mock-tmdb.mjs` starts a fake TMDB on port 4010 with a dozen titles. The `dev-mock` entry in `.claude/launch.json` runs it with the app on port 3001 using a separate database in `.data/e2e`.

```bash
npm test           # parsers, scoring, Claude re-rank (mocked)
npm run lint
npm run typecheck
npm run build
```

## Deploying (Vercel + Neon)

1. Create a Neon database and set `DATABASE_URL`, then run `npm run db:migrate`.
2. Create a GitHub OAuth app with callback `https://<your-domain>/api/auth/callback`; set `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, and `OWNER_GITHUB_LOGIN`.
3. Set `SESSION_SECRET` (`openssl rand -base64 32`), `CRON_SECRET`, `TMDB_API_KEY`, `ANTHROPIC_API_KEY`, `LETTERBOXD_USERNAME`.
4. Import the repo in Vercel. `vercel.json` schedules `/api/cron/sync` daily at 07:00 UTC and `/api/cron/recs` at 09:00 UTC, so picks regenerate after the sync. Both are daily, which fits Vercel's Hobby plan.
5. Sign in at `/admin`, upload your Letterboxd export, import Serializd shows, and hit **Regenerate picks**.

After changing `src/db/schema.ts`, run `npm run db:generate` and commit the new file in `drizzle/`.

## Layout

```
src/db/schema.ts          tables: titles, watches, watchlist, friend_recs, recommendations, dismissals, sync_runs, settings
src/lib/tmdb.ts           TMDB client + resolveTitle (local cache of TMDB titles)
src/lib/ingest/           Letterboxd RSS/CSV and Serializd parsers; store.ts writes them with dedupe
src/lib/recs/             candidates + scoring (score.ts), Claude re-rank (rerank.ts), orchestration (generate.ts)
src/app/actions.ts        server actions: friend form, imports, approve/reject, regenerate, quick actions
src/app/api/cron/*        scheduled sync and generation (Bearer CRON_SECRET)
```

Film and TV data from [TMDB](https://www.themoviedb.org). This product uses the TMDB API but is not endorsed or certified by TMDB.
