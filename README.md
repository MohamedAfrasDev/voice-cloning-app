# Live Voice

[![CI](https://github.com/MohamedAfrasDev/voice-cloning-app/actions/workflows/ci.yml/badge.svg)](https://github.com/MohamedAfrasDev/voice-cloning-app/actions/workflows/ci.yml)

A multi-tenant voice cloning and text-to-speech web app. Teams upload a short voice sample, then generate natural speech in that voice. Usage is metered per character and billed through Polar.

Built as a full-stack portfolio project, with an emphasis on the unglamorous parts of shipping an AI product: tenant isolation, abuse and cost controls, safe handling of user uploads, and privacy-conscious monitoring.

![A short tour: sign in, pick a workspace, write text, browse voices, settings](assets/readme/demo.gif)

<table>
  <tr>
    <td width="50%"><img src="assets/readme/landing.png" alt="Landing page"><br><sub>Landing page, with consent built into the pitch</sub></td>
    <td width="50%"><img src="assets/readme/studio.png" alt="Text-to-speech studio"><br><sub>Text-to-speech studio with voice and style controls</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="assets/readme/voices.png" alt="Voice library"><br><sub>Voice library: built-in and private team voices</sub></td>
    <td width="50%"><img src="assets/readme/settings.png" alt="Settings with danger zone"><br><sub>Settings, including workspace and account deletion</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="assets/readme/activity.png" alt="Activity log"><br><sub>Activity log for owners and admins, with CSV export</sub></td>
    <td width="50%"></td>
  </tr>
</table>

<sub>Screens captured from a production build with a throwaway demo account, since deleted, against local stand-ins for billing, storage and the speech model (so the waveform is a synthetic tone, not a real voice). The tour GIF predates the activity log and async generation.</sub>

## Features

- **Landing page**: signed-out visitors see it at `/` (served from `/welcome` by a proxy rewrite); signed-in users get the dashboard at the same address
- **Voice cloning** from a recorded or uploaded sample, with in-browser recording and duration/format validation
- **Text-to-speech generation** with adjustable temperature, top-p, top-k and repetition penalty, plus a waveform player and generation history. Requests are accepted at once and run in the background; the page shows progress and the result without a reload, and generations that never finish are failed and their quota refunded
- **Activity log**: owners and admins see who added members, created or deleted voices and generations, or opened billing, can filter it, and can export it as CSV
- **Data retention**: a daily job removes generations and their audio after 90 days, audit events after 12 months, and expired sessions and rate-limit rows
- **Data deletion**: owners and admins delete voices and generations; owners delete a workspace (stored audio removed, subscription cancelled); anyone deletes their account
- **Voice library**: shared system voices plus private per-organization voices
- **Account security**: email verification before first sign-in and self-service password reset by email (through Resend), single-use one-hour links, and every other session ended on a reset. Optional: with no email provider configured the app signs people in as before
- **Organizations and roles**: members share a workspace; only owners and admins manage billing or delete voices
- **Metered billing**: subscription gate and per-character usage events through Polar, with an automatic retry for failed ingestion
- **Themes**: Signal theme in light and dark modes

## Architecture

```mermaid
flowchart LR
  B[Browser] -->|tRPC / REST| N[Next.js 16 app on Vercel]
  B -.->|presigned PUT, voice samples| R[(Cloudflare R2)]
  N --> P[(Postgres on Neon)]
  N <-->|samples and audio| R
  N -->|x-api-key| M[Chatterbox TTS on Modal GPU]
  N <-->|subscription check, usage events| L[Polar]
  N -->|verification and reset mail| E[Resend]
  N -.->|scrubbed errors| S[Sentry]
  G[GitHub Actions schedule] -->|Bearer CRON_SECRET| N
```

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router, React 19, Cache Components) |
| API | tRPC 11 plus route handlers for audio and uploads |
| Auth | Better Auth with the organization plugin |
| Database | PostgreSQL (Neon) via Prisma 7 |
| Storage | Cloudflare R2 (S3 API) |
| TTS | Chatterbox served from a Modal GPU container |
| Billing | Polar (subscription plus metered usage) |
| UI | Tailwind CSS 4, shadcn/ui on Base UI, WaveSurfer.js |
| Monitoring | Sentry with query-string and body scrubbing |

### Request flows

**Generating speech.** The checks run cheapest first, the slow work happens after the response, and the browser catches up by polling.

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as App (tRPC)
  participant D as Postgres
  participant L as Polar
  participant M as Modal (Chatterbox)
  participant R as R2
  B->>A: generations.create(text, voice, style)
  A->>D: re-check membership in the active workspace
  A->>D: per-workspace request limit (atomic upsert)
  A->>L: active subscription? (refuse if unreachable)
  A->>D: voice lookup, daily and site-wide quotas
  A->>D: insert generation as PENDING
  A-->>B: generation id, at once
  Note over A: after() runs the job
  A->>D: claim PENDING to PROCESSING (conditional update)
  A->>M: render audio, voice sample read from R2
  M-->>A: audio
  A->>R: store under the workspace prefix
  A->>D: mark COMPLETED
  A->>L: usage event, keyed by generation id (saved and replayed on failure)
  loop every 1.5 s
    B->>A: generations.getById
  end
  B->>A: GET /api/audio/id (workspace re-checked)
  A->>R: signed read
  A-->>B: audio with nosniff headers
```

A failure at any step marks the generation FAILED with a message that is safe to show, refunds its quota, and reports the cause to Sentry. A scheduled sweep fails and refunds anything still unfinished after 10 minutes.

**Cloning a voice.** The sample never passes through the app server on the way in.

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as App
  participant R as R2
  participant D as Postgres
  B->>A: request an upload address (consent confirmed)
  A->>A: membership and creation limits
  A-->>B: presigned PUT, signature includes the exact size
  B->>R: upload the sample directly
  B->>A: POST /api/voices/create
  A->>R: read the object back
  A->>A: identify format from bytes, check duration of at least 10 s
  A->>D: voice row with consent (who, when, terms version)
  A->>R: store under the workspace prefix
  Note over A,R: any later failure removes both the file and the record
```

**Scheduled work.** GitHub Actions is the scheduler, because Vercel's Hobby plan only allows a daily cron.

| When | What |
|---|---|
| Every 30 minutes | Replay usage events that failed to reach Polar, and fail generations unfinished after 10 minutes, refunding their quota |
| Every day | Retention: generations and their audio after 90 days, audit events after 12 months, expired sessions, sign-in codes and rate-limit rows |
| Always | Sentry with bodies, cookies and query strings stripped, an append-only audit log, and a public `/api/health` for the uptime monitor |

The same flows, with the same steps, are on the landing page under Architecture.

## Design decisions

- **Tenant isolation is checked on every request.** A session's `activeOrganizationId` survives the user being removed, so each tRPC procedure and route handler re-checks membership in the database (`lib/auth/membership.ts`) instead of trusting the session. Data queries are always scoped by `orgId`.
- **Uploads never touch the app server.** The browser sends the file straight to R2 through a presigned URL whose signature includes the exact size. The server then reads the object, identifies it from its bytes (not the client's Content-Type), checks its duration, and stores it. Audio is served back with `nosniff` and a sandboxing CSP.
- **GPU spend is bounded in layers.** Per-organization request and daily-character limits, a site-wide daily cap, a subscription check that fails closed when Polar is unreachable, and tRPC batch limits. Rate limits are a single atomic SQL upsert in Postgres (`lib/rate-limit.ts`), and sign-in and password-reset limits use the same database, so they hold across serverless instances without extra infrastructure.
- **Generation runs after the response.** `generations.create` runs every check, stores a PENDING row and returns its id; the work then runs in `after()`, claiming the row atomically so it is never done twice. A scheduled sweep fails anything stuck past 10 minutes and gives back its quota, and the executor is one swappable function if it later moves to a queue.
- **An append-only audit log.** Sensitive actions are recorded per workspace with the actor, and recording never blocks or fails the action itself. Rows are tenant-scoped and CSV export guards against spreadsheet formula injection.
- **Billing fails safe.** Usage events carry an idempotent external id. If ingestion fails, the event is persisted and replayed automatically: a scheduled GitHub Actions workflow calls a secret-protected endpoint every 30 minutes (Vercel's Hobby plan only allows a daily cron). `npm run retry-usage` does the same by hand.
- **Monitoring avoids personal data.** Sentry is configured to drop bodies, cookies and query strings, and Session Replay masks text and blocks media. Typed text never goes in page URLs.
- **Security headers** (HSTS, frame denial, `nosniff`, a locked-down CSP baseline, and a report-only full CSP) are generated in `lib/security-headers.ts` and unit tested.

## Getting started

Requires Node 20+, a Postgres database, and accounts for the services above (Cloudflare R2, Polar sandbox, and a deployed Chatterbox endpoint).

```bash
npm install
cp .env.example .env.local   # then fill in the values
npx prisma migrate deploy
npm run dev
```

Open http://localhost:3000.

### Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Generate the Prisma client and build |
| `npm test` | Unit tests (`node:test` via `tsx`) |
| `npm run test:db` | Tests that need Postgres (rate limits, membership, voice cap). Set `TEST_DATABASE_URL` to a **local** database with migrations applied; skipped otherwise |
| `npm run lint` / `npm run typecheck` | Lint and type-check |
| `npm run sync-api` | Regenerate TTS API types from its OpenAPI schema |
| `npm run retry-usage` | Replay billing events that failed to reach Polar |

System voices are seeded with `npx prisma db seed` from sample files in `scripts/system-voices/` (not committed).

## Project layout

```
app/            Routes: dashboard, auth, onboarding, API route handlers
components/     Layout, theme and shadcn/ui components
lib/            Auth, rate limits, billing, storage, security helpers
trpc/           Routers and server/client setup
prisma/         Schema and migrations
scripts/        Seeding, usage retry, API type sync
tests/          Unit tests; tests/db has the Postgres-backed ones
.github/        CI workflow and Dependabot config
```

## Continuous integration

Every pull request runs lint, typecheck, unit tests and a production build, a second job that applies the migrations to a throwaway Postgres 16, checks the schema has no drift and runs the database tests under a coverage floor, and a Playwright job that drives sign-up, checkout and generation against local fakes of Polar, the speech model and storage. After each production deploy a smoke test checks the key pages and `/api/health`. Dependabot groups related updates. A dependency audit reports without blocking while known findings in the `shadcn` tooling chain are resolved.

## Status and known gaps

This is a portfolio project, not a hardened production service. Not implemented: MFA. Fixed-window rate limits allow short bursts at window edges.

## License

MIT, see [LICENSE](LICENSE).
