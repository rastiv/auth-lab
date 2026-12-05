import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { call, fakeOutside, sessionCookieOf } from "./test/helpers";

const PASSWORD = "a long enough password for tests";

beforeEach(() => {
  fakeOutside();
});
afterEach(() => vi.restoreAllMocks());

describe("email and password", () => {
  it("signs up, but no sign-in until the email is verified", async () => {
    const signUp = await call("/api/auth/sign-up/email", {
      body: { name: "", email: "new@example.test", password: PASSWORD },
    });
    expect(signUp.status).toBe(200);

    const user = await env.DB.prepare("select email_verified from user where email = ?")
      .bind("new@example.test")
      .first<{ email_verified: number }>();
    expect(user?.email_verified).toBe(0);

    const signIn = await call("/api/auth/sign-in/email", {
      body: { email: "new@example.test", password: PASSWORD },
      ip: "203.0.113.2",
    });
    expect(signIn.status).toBe(403);
    expect(await signIn.json()).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });
  });

  it("signs in once verified, with an HttpOnly session cookie", async () => {
    await call("/api/auth/sign-up/email", {
      body: { name: "", email: "verified@example.test", password: PASSWORD },
      ip: "203.0.113.3",
    });
    await env.DB.prepare("update user set email_verified = 1 where email = ?")
      .bind("verified@example.test")
      .run();

    const signIn = await call("/api/auth/sign-in/email", {
      body: { email: "verified@example.test", password: PASSWORD },
      ip: "203.0.113.3",
    });
    expect(signIn.status).toBe(200);
    const setCookie = signIn.headers.getSetCookie().join("\n");
    expect(setCookie).toMatch(/HttpOnly/i);

    const session = await call("/api/auth/get-session", { cookie: sessionCookieOf(signIn) });
    expect(await session.json()).toMatchObject({ user: { email: "verified@example.test" } });
  });

  it("refuses a password found in a data breach", async () => {
    vi.restoreAllMocks();
    fakeOutside({ pwned: [PASSWORD] });
    const signUp = await call("/api/auth/sign-up/email", {
      body: { name: "", email: "pwned@example.test", password: PASSWORD },
      ip: "203.0.113.4",
    });
    expect(signUp.status).toBe(400);
    expect(await signUp.json()).toMatchObject({ code: "PASSWORD_COMPROMISED" });
  });
});

describe("rate limiting", () => {
  it("allows 5 password sign-ins a minute per IP, then answers 429", async () => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 6; attempt++) {
      const response = await call("/api/auth/sign-in/email", {
        body: { email: "nobody@example.test", password: PASSWORD },
        ip: "198.51.100.7",
      });
      statuses.push(response.status);
    }
    expect(statuses.slice(0, 5)).not.toContain(429);
    expect(statuses[5]).toBe(429);
  });

  it("counts each IP separately", async () => {
    for (let attempt = 0; attempt < 6; attempt++) {
      await call("/api/auth/sign-in/email", {
        body: { email: "nobody@example.test", password: PASSWORD },
        ip: "198.51.100.8",
      });
    }
    const other = await call("/api/auth/sign-in/email", {
      body: { email: "nobody@example.test", password: PASSWORD },
      ip: "198.51.100.9",
    });
    expect(other.status).not.toBe(429);
  });
});
