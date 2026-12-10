# CLAUDE.md

This file provides guidance to Claude Code when working in this repository.

## Project goal

**auth-lab** is a live, interactive demo of authentication and authorization methods, hosted at **https://auth.rastiv.dev**. It is a portfolio project. The aim is to show senior-level judgment: every method works for real, and the UI explains what happens under the hood (cookies, sessions, 2FA challenge) and why each trade-off was made.

Scope:
- **Authentication only:** email + password (with email verification), magic link, Google, GitHub; 2FA with an authenticator app (TOTP) or, as the weaker option, a code by email; account activity log and active sessions.
- **Out of scope:** authorization (roles, admin panel, RBAC/ABAC; shelved 2026-11-23, see `git stash list`), passkeys (tried twice and dropped as too confusing for ordinary users; the user may revisit them), e-commerce features (products, orders) and anything with running costs (e.g. SMS 2FA).

## Decided stack

| Concern | Choice | Reason |
|---|---|---|
| Hosting | Cloudflare Workers (free plan), one Worker serves both the SPA (static assets) and `/api/*` | Same origin: no CORS, first-party cookies, single deploy |
| API framework | Hono | Built for Workers; official Better-Auth integration |
| Auth | Better-Auth | Covers all methods above via plugins |
| Database | Cloudflare D1 (SQLite) + Drizzle ORM | Native D1 support; Better-Auth CLI generates the Drizzle schema |
| Frontend | React + Vite | |
| Build/dev | One Vite project with `@cloudflare/vite-plugin` | `pnpm dev` runs React and the Worker (real `workerd` runtime, local D1) together |
| Validation | Zod (v4), schemas shared between client and server | |
| Email | Resend (HTTP API, free tier) | Workers can't use SMTP the usual way |
| Bot protection | Cloudflare Turnstile (Better-Auth captcha plugin) | Public sign-up form |
| Package manager | pnpm | |

### Password hashing: PBKDF2, not scrypt

Better-Auth's default `scrypt` falls back to pure JS on Workers and can exceed the free plan CPU limit (about 10 ms per request). Use a custom `password.hash` / `password.verify` based on WebCrypto PBKDF2 (`crypto.subtle`), which runs natively.

Measured in production (2026-11-12): PBKDF2-SHA256 costs about 15 ms CPU per 100k iterations; sign-up/sign-in take 17-25 ms CPU in total. The free plan did not reject these requests (20 parallel sign-ins all succeeded), but that is observed behaviour, not a guarantee. Decision: stay on the free plan with 100k iterations (OWASP recommends 600k) and watch Workers Logs for exceeded-CPU errors. Moving to Workers Paid means raising `ITERATIONS` in `worker/password.ts` and adding rehash-on-login for existing hashes (not implemented yet).

### Live trace (decided 2026-12-09)

The endpoints in `TRACED_PATHS` (`worker/trace.ts`) answer with a standard `Server-Timing` header, and the activity log keeps the same steps with the event (`auth_event.trace`). "Recent activity" opens them as a table (`src/features/account/TraceDialog.tsx`); the animated diagram is only for the signed-out screens, not here (the user's call). Rules, since `Server-Timing` is a timing side channel:
- Each endpoint lists the steps it may report; any other work is left out.
- The same steps whether or not the account exists, tested both ways in `worker/trace.test.ts`.
- Times only for steps whose cost doesn't depend on the account (the user lookup has none; there is no total).
- No time for PBKDF2 either: Workers stop the clock during pure CPU work, so production read 0 ms (decided 2026-12-10). The table shows "CPU" with a tooltip giving the separately measured cost.

A new traced endpoint needs its path and steps in `TRACED_PATHS`, a flow in `flowOf` in `TraceDialog.tsx`, and a test. Tests fake outside services with `fakeOutside()`, under the trace's fetch wrapper, so traces include them.

## Structure

```
src/             React app, feature-based (decided 2026-12-01)
  main.tsx       entry; /privacy and /terms are picked here (no router)
  app/           App.tsx (reset link / account / signed-out screens), index.css (tokens, themes, fonts)
  features/
    auth/        everything before sign-in: screens, SignedOut, SocialButtons, TwoFactorChallenge
                 flows.ts: the left-panel explanation for each screen
    account/     the signed-in page: AccountPage, Section, SignInMethods, TwoFactorSetting + dialogs, alerts, activity, flows.ts
    legal/       privacy policy and terms
  ui/            design system, built from scratch (CSS Modules); ExplainerLayout (the two panels) with FlowDiagram (cards) or SequenceDiagram (an animated sequence diagram, for a flow with lanes), Dialog
    face/        WatchingFace, useWatchedForm, face-links (the face above every form)
  lib/           auth-client, Turnstile
  assets/fonts/  self-hosted Open Sans
worker/          Hono API + Better-Auth config + Drizzle schema/migrations
shared/          types, rules and Zod schemas used by both sides
vite.config.ts
wrangler.jsonc   D1 binding, routes for auth.rastiv.dev
```

Rules for `src/`:
- Files stay flat inside a feature; a subfolder only for a group of files that belong together (e.g. `ui/face/`), never one folder per screen.
- A feature imports only from `ui/`, `lib/` and `shared/`, never from another feature; only `app/` puts features together. Something two features need moves to `ui/` (or `shared/` if the server needs it too).
- Imports across folders use the aliases `@/…` (src) and `@shared/…` (tsconfig.app.json + vite.config.ts); within a feature they stay relative, so a feature moves as one piece.
- No barrel `index.ts` files: import the file itself.
- `worker/` keeps its own flat layout and relative imports.

A pnpm-workspace monorepo was deliberately rejected: there is a single deployable, so it would add config without benefit.

## Local development (planned)

- `pnpm dev`: Vite + Worker locally; D1 is a SQLite file under `.wrangler/state/`.
- `pnpm wrangler d1 migrations apply DB --local` / `--remote`
- Secrets locally in `.dev.vars` (git-ignored); in production via `wrangler secret put`.
- Tests: `pnpm test` (Vitest with `@cloudflare/vitest-plugin`, the renamed vitest-pool-workers): inside `workerd`, one empty D1 per test file with the migrations applied; outbound requests (Turnstile, HIBP) are faked with `fakeOutside()` from `worker/test/helpers.ts`. Tests sit next to the code (`*.test.ts` in `worker/` and `shared/`).

## Releases (decided 2026-12-05)

No commits straight to `main`, and no `pnpm run deploy` from a laptop.

1. Branch from `main`: `feature/…`, `bug/…`, `test/…` or `chore/…`.
2. Every change adds a line under `## Unreleased` in `CHANGELOG.md`.
3. Push the branch, open a PR; CI (`.github/workflows/ci.yml`) checks it. The user reviews, approves and merges.
4. Release: a `release/X.Y.Z` branch + PR that bumps `version` in `package.json` and renames `## Unreleased` to `## X.Y.Z`; merge it.
5. Tag the merged commit on `main`: `git tag -a vX.Y.Z -m "vX.Y.Z"` + `git push origin vX.Y.Z`. `.github/workflows/deploy.yml` re-runs the checks, refuses to deploy unless the tag matches `package.json` and `CHANGELOG.md` has `## X.Y.Z`, then applies D1 migrations (remote) and deploys.

The `production` environment (secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) only accepts `v*` tags.

## Roadmap

1. **Prototype:** scaffold, Better-Auth + D1 + Drizzle, email/password sign-up + sign-in with PBKDF2; measure CPU time.
2. Email verification + magic link (Resend), Turnstile.
3. Google + GitHub OAuth, account linking.
4. TOTP 2FA (+ backup codes), email codes as a weaker 2FA option.
5. Account activity log and active sessions (replaced "roles + admin panel").
6. "Under the hood" explainer UI, auto-cleanup of demo accounts (e.g. after 24 h), rate limiting.
7. Tests, GitHub Actions CI, deploy to `auth.rastiv.dev`, README.

## Background

Predecessor: an Express + Prisma + SQLite backend at `D:\Projects\E-Comm-FE-BE\backend` (Better-Auth with email/password, email verification, TOTP 2FA, custom `/sign-in` wrapper, `UserPermission` table). Use it only as a reference for what was already tried. Don't copy Express/Prisma patterns. `D:\Projects\E-Comm-FE-BE\frontend` is an abandoned experiment, so ignore it.

## Working conventions

- Communicate with the user in Bulgarian. Code, comments, identifiers and commit messages in English.
- Explain the reasoning and trade-offs behind technical decisions; the user is growing toward a senior role and makes the key calls.
