import { waitUntil } from "cloudflare:workers";
import { and, desc, eq, gt } from "drizzle-orm";
import { Hono } from "hono";
import type { ActiveSession, AuthEvent } from "../shared/auth-events";
import { describeDevice } from "../shared/device";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../shared/password-policy";
import { deleteAbandonedAccounts } from "./account-cleanup";
import { auth } from "./auth";
import { deleteOldAuthEvents, recordAuthEvent } from "./auth-events";
import { db } from "./db";
import { authEvent, session } from "./db/schema";
import { passwordAddedEmail, sendEmail } from "./email";
import { isPasswordPwned } from "./pwned";
import { deleteStaleRateLimits } from "./rate-limit";
import { deleteStaleKnownDevices } from "./known-devices";
import { withTrace } from "./trace";
import { hasAuthenticatorApp } from "./two-factor";

// Better-Auth's session.freshAge (a day): the same rule as removing a sign-in method.
const FRESH_SESSION_MS = 24 * 60 * 60 * 1000;

const app = new Hono<{ Bindings: Env }>()
  .basePath("/api")
  // Some endpoints answer with a trace of what they did (worker/trace.ts).
  .use(async (c, next) => {
    const response = await withTrace(c.req.raw, async () => {
      await next();
      return c.res;
    });
    // Only a traced one is new: setting c.res copies the old one's headers in.
    if (response !== c.res) c.res = response;
  })
  .get("/health", (c) => c.json({ status: "ok" }))
  // The session only says whether 2FA is on; the settings UI also shows which method.
  .get("/two-factor-method", async (c) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) return c.json({ error: "Not signed in" }, 401);
    if (!session.user.twoFactorEnabled) return c.json({ method: null });
    const method = (await hasAuthenticatorApp(session.user.id)) ? "app" : "email";
    return c.json({ method });
  })
  // Adds a password to an account made with Google, GitHub or a magic link,
  // without a round trip through the inbox: signing in already proved the
  // email. Better-Auth keeps setPassword server-only, hence this route.
  // A password outlives any session, so a stolen session could turn into
  // lasting access: like removing a method, it needs a sign-in from the last
  // day, and the owner gets an email either way.
  .post("/set-password", async (c) => {
    const current = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!current) return c.json({ code: "UNAUTHORIZED", message: "Not signed in." }, 401);
    if (Date.now() - new Date(current.session.createdAt).getTime() > FRESH_SESSION_MS) {
      return c.json({ code: "SESSION_NOT_FRESH", message: "Sign in again first." }, 403);
    }
    const body = (await c.req.json().catch(() => null)) as { newPassword?: unknown } | null;
    const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";
    // Checked here before the breach check, so a short one never leaves the
    // Worker; setPassword checks the length again.
    if (newPassword.length < PASSWORD_MIN_LENGTH) {
      return c.json({ code: "PASSWORD_TOO_SHORT", message: "Password too short." }, 400);
    }
    if (newPassword.length > PASSWORD_MAX_LENGTH) {
      return c.json({ code: "PASSWORD_TOO_LONG", message: "Password too long." }, 400);
    }
    // As everywhere else: fail closed if the breach check can't be done.
    const pwned = await isPasswordPwned(newPassword).catch((error: unknown) => {
      console.error(error);
      return null;
    });
    if (pwned === null) {
      return c.json({ code: "BREACH_CHECK_FAILED", message: "Could not check the password." }, 503);
    }
    if (pwned) {
      return c.json({ code: "PASSWORD_COMPROMISED", message: "Found in a data breach." }, 400);
    }
    // Errors from here on come back as Better-Auth's own JSON ({ code, message }).
    const response = await auth.api.setPassword({
      body: { newPassword },
      headers: c.req.raw.headers,
      // So the activity log gets the device and place, as for other changes.
      request: c.req.raw,
      asResponse: true,
    });
    if (response.ok) {
      waitUntil(
        sendEmail({ to: current.user.email, ...passwordAddedEmail(current.user.email) }).catch(
          console.error,
        ),
      );
    }
    return response;
  })
  // "Where you're signed in". Better-Auth's /list-sessions also returns each
  // session's token, which is a key to the account, so it refuses sessions
  // older than a day. This list has no tokens and works for any session.
  .get("/sessions", async (c) => {
    const current = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!current) return c.json({ error: "Not signed in" }, 401);
    const rows = await db
      .select({ id: session.id, userAgent: session.userAgent, createdAt: session.createdAt })
      .from(session)
      .where(and(eq(session.userId, current.user.id), gt(session.expiresAt, new Date())))
      .orderBy(desc(session.createdAt));
    const sessions: ActiveSession[] = rows.map((row) => ({
      id: row.id,
      device: describeDevice(row.userAgent),
      createdAt: row.createdAt.toISOString(),
      current: row.id === current.session.id,
    }));
    return c.json(sessions);
  })
  // Signs out one of your other browsers, by ID instead of token.
  .delete("/sessions/:id", async (c) => {
    const current = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!current) return c.json({ error: "Not signed in" }, 401);
    // Matching the user too: an ID of someone else's session deletes nothing.
    const deleted = await db
      .delete(session)
      .where(and(eq(session.id, c.req.param("id")), eq(session.userId, current.user.id)))
      .returning({ id: session.id });
    if (deleted.length === 0) return c.json({ error: "Not found" }, 404);
    recordAuthEvent(current.user.id, "sessions_revoked", "one", c.req.raw);
    return c.json({ status: true });
  })
  // "Recent activity": the signed-in user's own security log, newest first.
  .get("/activity", async (c) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) return c.json({ error: "Not signed in" }, 401);
    const rows = await db
      .select({
        id: authEvent.id,
        type: authEvent.type,
        method: authEvent.method,
        device: authEvent.device,
        city: authEvent.city,
        country: authEvent.country,
        network: authEvent.network,
        trace: authEvent.trace,
        createdAt: authEvent.createdAt,
      })
      .from(authEvent)
      .where(eq(authEvent.userId, session.user.id))
      .orderBy(desc(authEvent.createdAt))
      .limit(30);
    const events: AuthEvent[] = rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
    }));
    return c.json(events);
  })
  // The account a password reset link belongs to. The reset form puts it in a
  // hidden username field, so password managers save the new password under
  // the right account, and the next screens get it filled in. Whoever holds
  // the token can already set the password, so the address tells them
  // nothing more. POST: the token stays out of URLs and request logs.
  .post("/reset-password-email", async (c) => {
    const body = await c.req.json<{ token?: unknown }>().catch(() => ({ token: undefined }));
    if (typeof body.token !== "string" || body.token === "") {
      return c.json({ error: "INVALID_TOKEN" }, 400);
    }
    c.header("Cache-Control", "no-store");
    // Better-Auth's own lookup: it hashes the token the way it was stored.
    const { internalAdapter } = await auth.$context;
    const verification = await internalAdapter.findVerificationValue(
      `reset-password:${body.token}`,
    );
    if (!verification || verification.expiresAt < new Date()) {
      return c.json({ error: "INVALID_TOKEN" }, 404);
    }
    const user = await internalAdapter.findUserById(verification.value);
    if (!user) return c.json({ error: "INVALID_TOKEN" }, 404);
    return c.json({ email: user.email });
  })
  // Development only: every email with sample data, to look at in a browser.
  // In a production build this is a 404 and the previews aren't bundled in.
  .get("/dev/emails/:name?", async (c) => {
    if (!import.meta.env.DEV) return c.notFound();
    const { emailPreview } = await import("./email-preview");
    return emailPreview(c.req.param("name"), c.req.query("format") === "text" ? "text" : "html");
  })
  .all("/auth/*", (c) => auth.handler(c.req.raw));

// Exported for the typed Hono RPC client (`hc<AppType>`) on the frontend.
export type AppType = typeof app;

export default {
  fetch: app.fetch,
  // Daily cron trigger (wrangler.jsonc): enforce the retention periods.
  scheduled: async () => {
    await deleteAbandonedAccounts();
    await deleteOldAuthEvents();
    await deleteStaleKnownDevices();
    await deleteStaleRateLimits();
  },
} satisfies ExportedHandler<Env>;
