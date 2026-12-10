import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthEvent } from "../shared/auth-events";
import {
  call,
  cookieOf,
  fakeOutside,
  insertSignedInUser,
  sessionCookieOf,
  totpCode,
} from "./test/helpers";
import { outside, traceD1 } from "./trace";

const PASSWORD = "a long enough password for tests";

beforeEach(() => {
  fakeOutside();
});
afterEach(() => vi.restoreAllMocks());

/** The steps a Server-Timing header reports, with their times (null: none given). */
function stepsOf(response: Response) {
  const header = response.headers.get("Server-Timing") ?? "";
  return header
    .split(",")
    .filter(Boolean)
    .map((entry) => {
      const [name, ...params] = entry.trim().split(";");
      const dur = params.find((param) => param.startsWith("dur="));
      return [name, dur ? Number(dur.slice(4)) : null] as const;
    });
}

async function verifiedUser(email: string, ip: string) {
  await call("/api/auth/sign-up/email", { body: { name: "", email, password: PASSWORD }, ip });
  await env.DB.prepare("update user set email_verified = 1 where email = ?").bind(email).run();
}

/** The trace the activity log kept with a user's event (written after the response). */
async function loggedTrace(email: string, type: string, method?: string) {
  return vi.waitFor(async () => {
    const row = await env.DB.prepare(
      "select trace from auth_event join user on user.id = auth_event.user_id where user.email = ? and type = ? and (? is null or method = ?)",
    )
      .bind(email, type, method ?? null, method ?? null)
      .first<{ trace: string | null }>();
    if (!row) throw new Error(`No ${type} event yet`);
    return row.trace === null ? null : JSON.parse(row.trace);
  });
}

describe("live trace of a sign-in", () => {
  it("looks the same for a wrong password and an unknown email", async () => {
    await verifiedUser("known@example.test", "203.0.113.20");

    const wrongPassword = await call("/api/auth/sign-in/email", {
      body: { email: "known@example.test", password: "not the password at all" },
      ip: "203.0.113.21",
    });
    const unknownEmail = await call("/api/auth/sign-in/email", {
      body: { email: "nobody@example.test", password: "not the password at all" },
      ip: "203.0.113.22",
    });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    const names = (response: Response) => stepsOf(response).map(([name]) => name);
    expect(names(wrongPassword)).toEqual(["rate-limit", "turnstile", "user", "pbkdf2"]);
    expect(names(unknownEmail)).toEqual(names(wrongPassword));
    // The lookup's time could differ with the account: it is never given.
    expect(stepsOf(unknownEmail)).toContainEqual(["user", null]);
  });

  it("reports the session when the browser gets one", async () => {
    await verifiedUser("in@example.test", "203.0.113.23");
    const signIn = await call("/api/auth/sign-in/email", {
      body: { email: "in@example.test", password: PASSWORD },
      ip: "203.0.113.23",
    });
    expect(signIn.status).toBe(200);
    const steps = Object.fromEntries(stepsOf(signIn));
    expect(Object.keys(steps)).toEqual(["rate-limit", "turnstile", "user", "pbkdf2", "session"]);
    // Workers stop the clock during CPU work: in production it would always read 0 ms.
    expect(steps.pbkdf2).toBeNull();
  });

  it("stops at the rate limit", async () => {
    const body = { email: "nobody@example.test", password: "not the password at all" };
    for (let i = 0; i < 5; i++) await call("/api/auth/sign-in/email", { body, ip: "203.0.113.24" });
    const blocked = await call("/api/auth/sign-in/email", { body, ip: "203.0.113.24" });
    expect(blocked.status).toBe(429);
    expect(stepsOf(blocked).map(([name]) => name)).toEqual(["rate-limit"]);
  });

  it("is kept with the event in the activity log", async () => {
    await verifiedUser("log@example.test", "203.0.113.25");
    const failed = await call("/api/auth/sign-in/email", {
      body: { email: "log@example.test", password: "not the password at all" },
      ip: "203.0.113.25",
    });
    const signIn = await call("/api/auth/sign-in/email", {
      body: { email: "log@example.test", password: PASSWORD },
      ip: "203.0.113.25",
    });

    const asLogged = (response: Response) =>
      stepsOf(response).map(([metric, ms]) => ({ metric, ms }));
    expect(await loggedTrace("log@example.test", "sign_in_failed")).toEqual(asLogged(failed));
    expect(await loggedTrace("log@example.test", "sign_in")).toEqual(asLogged(signIn));
  });

  it("comes back from /api/activity with the event", async () => {
    await verifiedUser("api@example.test", "203.0.113.27");
    const signIn = await call("/api/auth/sign-in/email", {
      body: { email: "api@example.test", password: PASSWORD },
      ip: "203.0.113.27",
    });
    await loggedTrace("api@example.test", "sign_in");

    const activity = await call("/api/activity", { cookie: sessionCookieOf(signIn) });
    const events = (await activity.json()) as AuthEvent[];
    const event = events.find(({ type }) => type === "sign_in");
    expect(event?.trace?.map(({ metric }) => metric)).toEqual([
      "rate-limit",
      "turnstile",
      "user",
      "pbkdf2",
      "session",
    ]);
  });

  it("leaves events of other requests without one", async () => {
    // Signing out is not traced: its event has no trace.
    await verifiedUser("plain@example.test", "203.0.113.26");
    const signIn = await call("/api/auth/sign-in/email", {
      body: { email: "plain@example.test", password: PASSWORD },
      ip: "203.0.113.26",
    });
    await call("/api/auth/sign-out", { body: {}, cookie: sessionCookieOf(signIn) });
    expect(await loggedTrace("plain@example.test", "sign_out")).toBeNull();
  });

  it("is only sent by the traced endpoints", async () => {
    const session = await call("/api/auth/get-session");
    expect(session.headers.has("Server-Timing")).toBe(false);
  });
});

describe("live trace of a sign-up", () => {
  const signUp = (email: string, ip: string) =>
    call("/api/auth/sign-up/email", { body: { name: "", email, password: PASSWORD }, ip });

  it("looks the same for a new and a taken address", async () => {
    const fresh = await signUp("fresh@example.test", "203.0.113.30");
    const taken = await signUp("fresh@example.test", "203.0.113.31");

    expect(fresh.status).toBe(200);
    expect(taken.status).toBe(200);
    const names = (response: Response) => stepsOf(response).map(([name]) => name);
    // Saving the new account is never reported: only a new address has it.
    expect(names(fresh)).toEqual(["rate-limit", "turnstile", "user", "hibp", "pbkdf2"]);
    expect(names(taken)).toEqual(names(fresh));
    expect(stepsOf(taken)).toContainEqual(["user", null]);
  });

  it("is kept with the account_created event", async () => {
    const response = await signUp("kept@example.test", "203.0.113.32");
    const logged = await loggedTrace("kept@example.test", "account_created");
    expect(logged).toEqual(stepsOf(response).map(([metric, ms]) => ({ metric, ms })));
  });
});

describe("live trace of a magic link", () => {
  /** Asks for a magic link: the link from the email (logged, in tests). */
  async function magicLink(email: string, ip: string) {
    const logged: string[] = [];
    const log = vi.spyOn(console, "log").mockImplementation((...args) => {
      logged.push(args.join(" "));
    });
    try {
      await call("/api/auth/sign-in/magic-link", { body: { email, callbackURL: "/" }, ip });
      const link = await vi.waitFor(() => {
        const found = logged.join(" ").match(/https:\/\/\S+\/magic-link\/verify\S+/)?.[0];
        if (!found) throw new Error("No magic link yet");
        return new URL(found);
      });
      return link.pathname + link.search;
    } finally {
      log.mockRestore();
    }
  }

  it("looks the same for a new and an existing account, and is kept with both", async () => {
    const email = "link@example.test";
    const asNew = await call(await magicLink(email, "203.0.113.55"), { ip: "203.0.113.56" });
    const asKnown = await call(await magicLink(email, "203.0.113.57"), { ip: "203.0.113.58" });

    // A redirect, with the session cookie: the browser never reads the header.
    expect(asNew.status).toBe(302);
    const names = (response: Response) => stepsOf(response).map(([name]) => name);
    expect(names(asNew)).toEqual(["rate-limit", "token", "user", "session"]);
    expect(names(asKnown)).toEqual(names(asNew));

    const asLogged = stepsOf(asNew).map(([metric, ms]) => ({ metric, ms }));
    expect(await loggedTrace(email, "account_created", "magic-link")).toEqual(asLogged);
  });
});

describe("live trace of a two-factor sign-in", () => {
  /** A verified account with an authenticator app turned on: its secret and backup codes. */
  async function withAuthenticatorApp(email: string, ip: string) {
    await verifiedUser(email, ip);
    const signIn = await call("/api/auth/sign-in/email", { body: { email, password: PASSWORD }, ip });
    const session = sessionCookieOf(signIn);
    const enable = await call("/api/auth/two-factor/enable", {
      body: { password: PASSWORD },
      cookie: session,
      ip,
    });
    const { totpURI, backupCodes } = (await enable.json()) as { totpURI: string; backupCodes: string[] };
    const secret = new URL(totpURI).searchParams.get("secret") ?? "";
    // Its first code turns two-factor on.
    const confirm = await call("/api/auth/two-factor/verify-totp", {
      body: { code: await totpCode(secret) },
      cookie: session,
      ip,
    });
    expect(confirm.status).toBe(200);
    await call("/api/auth/sign-out", { body: {}, cookie: session });
    return { secret, backupCodes, confirm };
  }

  /** Signs in with the password: the cookie of the sign-in on hold. */
  async function pendingSignIn(email: string, ip: string) {
    const signIn = await call("/api/auth/sign-in/email", { body: { email, password: PASSWORD }, ip });
    return cookieOf(signIn, "two_factor");
  }

  const names = (response: Response) => stepsOf(response).map(([name]) => name);
  const asLogged = (response: Response) => stepsOf(response).map(([metric, ms]) => ({ metric, ms }));

  it("reports the code check, and the session only for a right code", async () => {
    const email = "app@example.test";
    const { secret } = await withAuthenticatorApp(email, "203.0.113.40");

    const wrong = await call("/api/auth/two-factor/verify-totp", {
      body: { code: "000000" },
      cookie: await pendingSignIn(email, "203.0.113.41"),
      ip: "203.0.113.42",
    });
    expect(wrong.status).toBe(401);
    expect(names(wrong)).toEqual(["rate-limit", "token", "user", "code"]);
    expect(await loggedTrace(email, "two_factor_failed", "app")).toEqual(asLogged(wrong));

    const right = await call("/api/auth/two-factor/verify-totp", {
      body: { code: await totpCode(secret) },
      cookie: await pendingSignIn(email, "203.0.113.43"),
      ip: "203.0.113.44",
    });
    expect(right.status).toBe(200);
    expect(names(right)).toEqual(["rate-limit", "token", "user", "code", "session"]);
    expect(await loggedTrace(email, "sign_in", "password+app")).toEqual(asLogged(right));
  });

  it("traces a backup code the same way", async () => {
    const email = "backup@example.test";
    const { backupCodes } = await withAuthenticatorApp(email, "203.0.113.45");
    const backup = await call("/api/auth/two-factor/verify-backup-code", {
      body: { code: backupCodes[0] },
      cookie: await pendingSignIn(email, "203.0.113.46"),
      ip: "203.0.113.47",
    });
    expect(backup.status).toBe(200);
    expect(names(backup)).toEqual(["rate-limit", "token", "user", "code", "session"]);
    expect(await loggedTrace(email, "sign_in", "password+backup-code")).toEqual(asLogged(backup));
  });

  it("traces turning the app on", async () => {
    const email = "setup@example.test";
    const { confirm } = await withAuthenticatorApp(email, "203.0.113.48");
    expect(await loggedTrace(email, "two_factor_enabled", "app")).toEqual(asLogged(confirm));
    expect(names(confirm)).toEqual(["rate-limit", "user", "code", "session"]);
  });

  it("tells turning the app on from a sign-in, with another sign-in on hold in the browser", async () => {
    // A sign-in left waiting for its code keeps its cookie for 10 minutes,
    // e.g. when you sign in to another account with a magic link instead.
    await withAuthenticatorApp("held@example.test", "203.0.113.60");
    const held = await pendingSignIn("held@example.test", "203.0.113.61");

    const email = "setup-held@example.test";
    const ip = "203.0.113.62";
    await verifiedUser(email, ip);
    const signIn = await call("/api/auth/sign-in/email", { body: { email, password: PASSWORD }, ip });
    const cookie = `${sessionCookieOf(signIn)}; ${held}`;
    const enable = await call("/api/auth/two-factor/enable", { body: { password: PASSWORD }, cookie, ip });
    const { totpURI } = (await enable.json()) as { totpURI: string };
    const secret = new URL(totpURI).searchParams.get("secret") ?? "";

    const wrong = await call("/api/auth/two-factor/verify-totp", { body: { code: "000000" }, cookie, ip });
    expect(wrong.status).toBe(401);
    const right = await call("/api/auth/two-factor/verify-totp", {
      body: { code: await totpCode(secret) },
      cookie,
      ip,
    });
    expect(right.status).toBe(200);

    // The session decides, as in Better-Auth: a signed-in user is setting up.
    expect(names(right)).toEqual(["rate-limit", "user", "code", "session"]);
    expect(await loggedTrace(email, "two_factor_enabled", "app")).toEqual(asLogged(right));
    // Neither a sign-in here nor the wrong code on the account on hold.
    const events = await env.DB.prepare(
      "select type, method from auth_event join user on user.id = auth_event.user_id where user.email in (?, ?) and type in ('sign_in', 'two_factor_failed') and method like '%app'",
    )
      .bind(email, "held@example.test")
      .all();
    expect(events.results).toEqual([]);
  });

  it("leaves the pending sign-in out of a password sign-in's trace", async () => {
    const email = "hold@example.test";
    await withAuthenticatorApp(email, "203.0.113.49");
    const signIn = await call("/api/auth/sign-in/email", {
      body: { email, password: PASSWORD },
      ip: "203.0.113.50",
    });
    // Two-factor sign-ins write their pending row to the verification table:
    // not a step sign-in may report.
    expect(names(signIn)).toEqual(["rate-limit", "turnstile", "user", "pbkdf2", "two-factor"]);
  });
});

describe("live trace of a Google or GitHub sign-in", () => {
  const PROFILE = { id: 4242, sub: "4242", email: "octo@example.test", name: "Octo" };

  /** An unsigned JWT: Better-Auth only decodes the ID token it got from Google itself. */
  const idToken = () => {
    const part = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, "");
    const claims = { ...PROFILE, email_verified: true, iss: "https://accounts.google.com" };
    return `${part({ alg: "none" })}.${part(claims)}.x`;
  };

  // Google and GitHub, as far as Better-Auth asks them.
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(outside, "fetch").mockImplementation(async (input) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith("https://github.com/login/oauth/access_token")) {
        return Response.json({ access_token: "gho_test", token_type: "bearer" });
      }
      if (url === "https://api.github.com/user") return Response.json(PROFILE);
      if (url === "https://api.github.com/user/emails") {
        return Response.json([{ email: PROFILE.email, primary: true, verified: true }]);
      }
      if (url === "https://oauth2.googleapis.com/token") {
        return Response.json({ access_token: "ya29.test", token_type: "Bearer", id_token: idToken() });
      }
      throw new Error(`Unexpected request in a test: ${url}`);
    });
  });

  /** Starts a sign-in with the provider, then comes back to the callback as it would. */
  async function viaProvider(provider: "google" | "github", ip: string) {
    const start = await call("/api/auth/sign-in/social", { body: { provider, callbackURL: "/" }, ip });
    const { url } = (await start.json()) as { url: string };
    const state = new URL(url).searchParams.get("state") ?? "";
    const cookie = start.headers.getSetCookie().map((line) => line.split(";")[0]).join("; ");
    return call(`/api/auth/callback/${provider}?code=test-code&state=${state}`, { cookie, ip });
  }

  const names = (response: Response) => stepsOf(response).map(([name]) => name);

  it("looks the same for a new and an existing GitHub account", async () => {
    const asNew = await viaProvider("github", "203.0.113.60");
    const asKnown = await viaProvider("github", "203.0.113.61");

    expect(asNew.status).toBe(302);
    expect(names(asNew)).toEqual([
      "rate-limit",
      "token",
      "provider-token",
      "provider-profile",
      "user",
      "session",
    ]);
    expect(names(asKnown)).toEqual(names(asNew));
    const asLogged = stepsOf(asNew).map(([metric, ms]) => ({ metric, ms }));
    expect(await loggedTrace(PROFILE.email, "account_created", "github")).toEqual(asLogged);
  });

  it("has no profile request for Google: the ID token holds it", async () => {
    const signIn = await viaProvider("google", "203.0.113.62");
    expect(signIn.status).toBe(302);
    expect(names(signIn)).toEqual(["rate-limit", "token", "provider-token", "user", "session"]);
  });
});

describe("live trace of email links and password changes", () => {
  /** Runs `send`, then the link in the email it logged (in tests) that contains `part`. */
  async function emailedLink(part: string, send: () => Promise<unknown>) {
    const logged: string[] = [];
    const log = vi.spyOn(console, "log").mockImplementation((...args) => {
      logged.push(args.join(" "));
    });
    try {
      await send();
      return await vi.waitFor(() => {
        const found = logged
          .join(" ")
          .split(/\s+/)
          .find((word) => word.startsWith("https://") && word.includes(part));
        if (!found) throw new Error(`No ${part} link yet`);
        return new URL(found);
      });
    } finally {
      log.mockRestore();
    }
  }

  const names = (response: Response) => stepsOf(response).map(([name]) => name);
  const asLogged = (response: Response) => stepsOf(response).map(([metric, ms]) => ({ metric, ms }));

  it("traces the sign-up email's link: a signed token, no lookup of its own", async () => {
    const email = "confirm@example.test";
    const link = await emailedLink("/verify-email?", () =>
      call("/api/auth/sign-up/email", {
        body: { name: "", email, password: PASSWORD },
        ip: "203.0.113.65",
      }),
    );
    const opened = await call(link.pathname + link.search, { ip: "203.0.113.66" });
    expect(opened.status).toBe(302);
    expect(names(opened)).toEqual(["rate-limit", "user", "session"]);
    expect(await loggedTrace(email, "sign_in", "email-link")).toEqual(asLogged(opened));
  });

  it("traces a password change: PBKDF2 for the old and the new one", async () => {
    const email = "change@example.test";
    await verifiedUser(email, "203.0.113.67");
    const signIn = await call("/api/auth/sign-in/email", {
      body: { email, password: PASSWORD },
      ip: "203.0.113.67",
    });
    const changed = await call("/api/auth/change-password", {
      body: {
        currentPassword: PASSWORD,
        newPassword: "another long enough password here",
        revokeOtherSessions: true,
      },
      cookie: sessionCookieOf(signIn),
      ip: "203.0.113.68",
    });
    expect(changed.status).toBe(200);
    expect(names(changed)).toEqual(["rate-limit", "user", "hibp", "pbkdf2", "session"]);
    expect(await loggedTrace(email, "password_changed")).toEqual(asLogged(changed));
  });

  it("traces a password reset, which ends every session", async () => {
    const email = "reset@example.test";
    await verifiedUser(email, "203.0.113.69");
    const link = await emailedLink("/reset-password/", () =>
      call("/api/auth/request-password-reset", { body: { email, redirectTo: "/" }, ip: "203.0.113.70" }),
    );
    const token = link.pathname.split("/").pop();
    const reset = await call("/api/auth/reset-password", {
      body: { newPassword: "another long enough password here", token },
      ip: "203.0.113.71",
    });
    expect(reset.status).toBe(200);
    expect(names(reset)).toEqual(["rate-limit", "token", "user", "hibp", "pbkdf2"]);
    expect(await loggedTrace(email, "password_reset")).toEqual(asLogged(reset));
  });

  it("traces adding a password to an account without one", async () => {
    const email = "add@example.test";
    const cookie = await insertSignedInUser({ id: "add", email });
    // Made a while ago: a first password within a minute of sign-up counts as the sign-up.
    await env.DB.prepare("update user set created_at = ? where id = 'add'")
      .bind(Date.now() - 5 * 60 * 1000)
      .run();
    const added = await call("/api/set-password", { cookie, body: { newPassword: PASSWORD } });
    expect(added.status).toBe(200);
    // Our own route, outside Better-Auth's rate limit.
    expect(names(added)).toEqual(["user", "hibp", "pbkdf2"]);
    expect(await loggedTrace(email, "method_added", "password")).toEqual(asLogged(added));
  });
});

describe("the traced D1 binding", () => {
  it("can be made without the binding, as when Cloudflare checks an upload", () => {
    // Uploading runs the global scope with no bindings: env.DB is undefined.
    const missing = () => undefined as unknown as D1Database;
    expect(() => drizzle(traceD1(missing))).not.toThrow();
  });
});
