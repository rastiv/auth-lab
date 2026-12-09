import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthEvent } from "../shared/auth-events";
import { call, fakeOutside, sessionCookieOf } from "./test/helpers";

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
async function loggedTrace(email: string, type: string) {
  return vi.waitFor(async () => {
    const row = await env.DB.prepare(
      "select trace from auth_event join user on user.id = auth_event.user_id where user.email = ? and type = ?",
    )
      .bind(email, type)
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
    expect(steps.pbkdf2).toBeGreaterThan(0);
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
