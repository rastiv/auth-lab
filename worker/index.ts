import { and, desc, eq, gt } from "drizzle-orm";
import { Hono } from "hono";
import type { ActiveSession, AuthEvent } from "../shared/auth-events";
import { describeDevice } from "../shared/device";
import { auth } from "./auth";
import { deleteOldAuthEvents, recordAuthEvent } from "./auth-events";
import { db } from "./db";
import { authEvent, session } from "./db/schema";
import { deleteStaleKnownDevices } from "./known-devices";
import { hasAuthenticatorApp } from "./two-factor";

const app = new Hono<{ Bindings: Env }>()
  .basePath("/api")
  .get("/health", (c) => c.json({ status: "ok" }))
  // The session only says whether 2FA is on; the settings UI also shows which method.
  .get("/two-factor-method", async (c) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) return c.json({ error: "Not signed in" }, 401);
    if (!session.user.twoFactorEnabled) return c.json({ method: null });
    const method = (await hasAuthenticatorApp(session.user.id)) ? "app" : "email";
    return c.json({ method });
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
    await deleteOldAuthEvents();
    await deleteStaleKnownDevices();
  },
} satisfies ExportedHandler<Env>;
