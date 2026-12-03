# English Fluency — Backend

REST API for an English learning tool built for **native Bangla speakers**. The two core problems it
targets are the **vocabulary knowledge gap** and **speaking fluency**; grammar and the rest of the
learning path sit around them.

> ## No AI rule
> This product does **not** use AI: no LLM, Gemini, OpenAI or speech-scoring API calls, anywhere.
> Everything the learner sees is **curated or imported content** and **rule-based logic**
> (spaced repetition, streaks, grammar answer checking). All data enrichment (meanings, IPA, audio
> links, frequency ranks, CEFR levels, examples, drills) happens **on the backend through data
> pipelines** (imports/scripts run by operators, tracked in `content_imports`), never at request time
> and never through an AI service.

## Stack

NestJS 12 · Prisma 7 · PostgreSQL · Swagger (OpenAPI) · Vitest · Zod-validated environment · pino logging.
Same stack as the other repos in this family (`education-backend`).

## Quick start

```bash
cp .env.example .env            # then edit DATABASE_URL if needed
npm run docker:up               # optional: local Postgres via docker compose
npm install                     # also runs `prisma generate`
npm run db:deploy               # apply migrations
npm run db:seed                 # placeholder sample content
npm run start:dev               # http://localhost:4000/api/v1
```

- Swagger UI: http://localhost:4000/api/docs
- Liveness: `GET /api/v1/health` · Readiness: `GET /api/v1/health/ready`

## What exists today

| Area | Endpoints |
| --- | --- |
| Vocabulary | `GET /vocabulary/words`, `GET /vocabulary/words/:id`, `GET /vocabulary/lists` |
| Speaking | `GET /speaking/shadowing`, `GET /speaking/drills`, `GET /speaking/prompts` |
| Grammar | `GET /grammar/topics`, `GET /grammar/topics/:slug`, `POST /grammar/exercises/:id/check` |
| Review (SRS) | `POST /review/preview` (stateless SM-2 preview); scheduler in `src/modules/review/scheduler.ts` |
| Progress | Streak rules in `src/modules/progress/streak.ts` (HTTP endpoints land with auth) |

The Prisma schema (`prisma/schema.prisma`) already models users/profiles/streaks, words with Bangla
meanings, examples, CEFR level, IPA and audio, spaced-repetition state and review logs, shadowing
sentences, fluency drills, timed prompts, recording metadata, grammar topics/exercises/attempts,
daily activity, and the content-import audit table. See [docs/PLAN.md](docs/PLAN.md) for scope and roadmap.

## Learning content: seed and admin API

All learning content (4,000+ words, 400+ stories, missions, phrases, practice calls, Red pen fixes,
sound pairs, grammar lessons, shadowing lines and speaking prompts) is seeded from
`prisma/seed-data/content/*.json`.

- **Update the export:** in `english-fluency-frontend`, run `npm run content:export`. It writes straight into this
  repo's `prisma/seed-data/content/`; commit the result.
- **Load it:** `npm run db:deploy && npm run db:seed`. The seed is an idempotent upsert, so it is safe to re-run.
  Set `SEED_SKIP_EXISTING=true` to keep rows edited in the admin panel.
- **Public read API** (what the web app calls when `NEXT_PUBLIC_DEMO_CONTENT=false`):
  `/api/v1/life/missions`, `phrases?q=&mission=&level=`, `rehearsals[/:id]`, `fixes`, `stories[/:id]`,
  `story-series`, `sound-pairs`, `placement`, `grammar-lessons/:slug`, `words?ids=a,b`, `words/all`.
- **Admin API** (`/api/v1/admin/*`) powers the web app's `/admin` panel. Every request needs the
  `x-admin-key` header, matching `ADMIN_API_KEY` (32+ characters; empty disables the admin API).
  - `summary` returns counts.
  - `content/:type` handles list, get, create, update and delete for these types: missions, phrases, rehearsals,
    fixes, stories, story-series, sound-pairs, grammar-lessons, placement.
  - `words`, `shadowing` and `prompts` have their own routes.

  Documents are validated per type (`src/modules/content/content.schemas.ts`). The shared key is
  a stopgap until the auth module adds EDITOR/ADMIN roles.

## Scripts

`npm run check` runs typecheck + lint + tests + build. Also: `test`, `lint`, `format`, `db:migrate`
(create a migration in dev), `db:deploy`, `db:seed`, `db:reset`.

## Repository guards

- `main` requires a pull request, the `malware-check` status check and signed commits (GitHub rulesets).
- Force pushes are blocked on every branch; all branches require signed commits.
- `.github/workflows/malware-check.yml` + `.github/scripts/malware-check.py` scan every push/PR.
- Never commit `.env`, keys or `node_modules`.
