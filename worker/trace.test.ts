import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { call, fakeOutside } from "./test/helpers";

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
    expect(names(wrongPassword)).toEqual(["rate-limit", "user", "pbkdf2"]);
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
    expect(Object.keys(steps)).toEqual(["rate-limit", "user", "pbkdf2", "session"]);
    expect(steps.pbkdf2).toBeGreaterThan(0);
  });

  it("stops at the rate limit", async () => {
    const body = { email: "nobody@example.test", password: "not the password at all" };
    for (let i = 0; i < 5; i++) await call("/api/auth/sign-in/email", { body, ip: "203.0.113.24" });
    const blocked = await call("/api/auth/sign-in/email", { body, ip: "203.0.113.24" });
    expect(blocked.status).toBe(429);
    expect(stepsOf(blocked).map(([name]) => name)).toEqual(["rate-limit"]);
  });

  it("is only sent by the traced endpoints", async () => {
    const session = await call("/api/auth/get-session");
    expect(session.headers.has("Server-Timing")).toBe(false);
  });
});
