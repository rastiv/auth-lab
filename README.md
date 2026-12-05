# auth-lab

An open-source reference implementation of modern authentication. Every sign-in method works for real at
**[auth.rastiv.dev](https://auth.rastiv.dev)**, and the page explains what happens on the server at each step:
which cookie is set, what is stored, and why.

It runs as a single Cloudflare Worker on the free plan: the React app and the API on one origin, Better-Auth for
authentication, D1 (SQLite) for data.

## What it does

**Signing in**

- Email and password, with email verification before the first sign-in.
- Magic link (a sign-in link by email; it creates the account on first use).
- Google and GitHub. A provider account with the same verified email joins the existing account instead of making a
  second one.
- Two-factor authentication: an authenticator app (TOTP) with 10 one-time backup codes, or a code by email as the
  weaker option. "Remember this device" skips the code on that browser for 30 days.
- Forgot password, by an emailed link.

**The account page**

- Sign-in methods: change the password, add one to an account made with Google, GitHub or a magic link, remove a
  method (never the last one).
- Two-factor authentication on and off (both ask for the password).
- Where you're signed in, with sign-out per device or everywhere else.
- Recent activity: sign-ins, failed attempts and security changes, with device and approximate place.
- An email when the account is signed in to from a browser it hasn't seen before.

Each part of the account page has a "How it works" link, and every signed-out screen has its explanation next to it.

## Decisions worth knowing

| Decision | Why |
|---|---|
| PBKDF2-SHA256 (WebCrypto) instead of Better-Auth's scrypt | scrypt falls back to pure JS on Workers and blows the free plan's CPU budget. 100k iterations (OWASP asks for 600k) costs about 15 ms CPU; the hash stores its parameters, so they can be raised later ([worker/password.ts](worker/password.ts)). |
| Passwords: at least 15 characters, no composition rules, checked against known breaches | NIST SP 800-63B rev. 4. The breach check sends only 5 characters of the SHA-1 hash (k-anonymity), and refuses the password if the check can't be done ([worker/pwned.ts](worker/pwned.ts)). |
| One origin for the app and the API | First-party, HttpOnly cookies and no CORS. |
| Answers that don't reveal who has an account | Sign-up, forgot password and magic link reply the same way for any address; a taken address gets an email instead of an error. |
| Tokens stored as hashes | Reset links, magic links and email codes are hashed; TOTP secrets and backup codes are encrypted. A leaked database can't be used to sign in. |
| An authenticator-app account never gets email codes | Otherwise someone with the password and the inbox could skip the app. |
| Magic links don't ask for the 2FA code | A known trade-off: a magic link proves the inbox, so the inbox becomes the weak point. The UI says so. |
| Adding a password needs a sign-in from the last 24 hours | A password outlives any session, so a stolen session could turn into lasting access. The owner gets an email either way. |
| Rate limits counted in D1 | Better-Auth's default memory store is per Worker isolate, and Cloudflare runs many. Stricter limits where an email is sent ([worker/auth.ts](worker/auth.ts)). |
| No IP address in the activity log | Device, approximate city and network only. Rate-limit rows, which do hold an IP, are deleted within a day. |
| Abandoned accounts are deleted | Unverified sign-ups after 24 hours, accounts without a sign-in after 7 days ([worker/account-cleanup.ts](worker/account-cleanup.ts)). |

Out of scope on purpose: authorization (roles, permissions) and anything with running costs, such as SMS codes.

## Stack

| Concern | Choice |
|---|---|
| Hosting | Cloudflare Workers (free plan): one Worker serves the app and `/api/*` |
| API | [Hono](https://hono.dev) |
| Authentication | [Better-Auth](https://better-auth.com) |
| Database | Cloudflare D1 with [Drizzle ORM](https://orm.drizzle.team) |
| Frontend | React and Vite, CSS Modules, no UI kit |
| Validation | Zod (`zod/mini`), the same rules on both sides |
| Email | [Resend](https://resend.com) |
| Bot protection | Cloudflare Turnstile |
| Tests | Vitest inside `workerd` ([@cloudflare/vitest-plugin](https://developers.cloudflare.com/workers/testing/vitest-integration/)) |

```
src/      React app, one folder per feature (auth, account, legal) plus a design system in ui/
worker/   Hono API, Better-Auth configuration, Drizzle schema and migrations
shared/   rules and types used by both sides
```

## Running it locally

Requires Node.js (see [.node-version](.node-version)) and pnpm.

```sh
pnpm install
cp .dev.vars.example .dev.vars   # then fill in BETTER_AUTH_SECRET (openssl rand -base64 32)
pnpm db:migrate:local            # create the local D1 database
pnpm dev                         # http://localhost:5173
```

Locally, emails are printed to the terminal instead of sent, and Turnstile uses Cloudflare's test keys, so neither
needs an account. Google and GitHub sign-in need your own OAuth apps with callbacks on
`http://localhost:5173/api/auth/callback/google` and `.../github`.

On Windows, the local Workers runtime needs the
[Microsoft Visual C++ Redistributable (x64)](https://learn.microsoft.com/cpp/windows/latest-supported-vc-redist).

```sh
pnpm test     # Vitest inside workerd, each test file on a fresh D1
pnpm lint     # oxlint
pnpm build    # type-check and build
```

## Releases

Changes go through pull requests, which CI checks (lint, tests, type-check, build). A version tag such as `v1.0.0`
deploys: the workflow checks it matches `package.json` and has an entry in [CHANGELOG.md](CHANGELOG.md), applies
the D1 migrations and deploys the Worker.

## License

[MIT](LICENSE)
