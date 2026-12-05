import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { call, fakeOutside, insertSignedInUser } from "./test/helpers";

const PASSWORD = "a long enough password for tests";

afterEach(() => vi.restoreAllMocks());

// An account made with a magic link (no password) adds one from the account page.
describe("POST /api/set-password", () => {
  it("needs a session", async () => {
    fakeOutside();
    const response = await call("/api/set-password", { body: { newPassword: PASSWORD } });
    expect(response.status).toBe(401);
  });

  it("needs a sign-in from the last 24 hours", async () => {
    fakeOutside();
    const cookie = await insertSignedInUser({
      id: "stale",
      email: "stale@example.test",
      sessionAgeMs: 25 * 60 * 60 * 1000,
    });
    const response = await call("/api/set-password", { cookie, body: { newPassword: PASSWORD } });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "SESSION_NOT_FRESH" });
  });

  it("checks the length before asking Have I Been Pwned", async () => {
    const outside = fakeOutside();
    const cookie = await insertSignedInUser({ id: "short", email: "short@example.test" });
    const response = await call("/api/set-password", { cookie, body: { newPassword: "short" } });
    expect(await response.json()).toMatchObject({ code: "PASSWORD_TOO_SHORT" });
    expect(outside).not.toHaveBeenCalled();
  });

  it("refuses a password found in a data breach", async () => {
    fakeOutside({ pwned: [PASSWORD] });
    const cookie = await insertSignedInUser({ id: "pwned", email: "pwned@example.test" });
    const response = await call("/api/set-password", { cookie, body: { newPassword: PASSWORD } });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "PASSWORD_COMPROMISED" });
  });

  it("fails closed when the breach check can't be done", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("", { status: 503 }));
    const cookie = await insertSignedInUser({ id: "down", email: "down@example.test" });
    const response = await call("/api/set-password", { cookie, body: { newPassword: PASSWORD } });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "BREACH_CHECK_FAILED" });
  });

  it("adds the password once, as a new sign-in method", async () => {
    fakeOutside();
    const cookie = await insertSignedInUser({ id: "adds", email: "adds@example.test" });
    const first = await call("/api/set-password", { cookie, body: { newPassword: PASSWORD } });
    expect(first.status).toBe(200);

    const account = await env.DB.prepare(
      "select password from account where user_id = 'adds' and provider_id = 'credential'",
    ).first<{ password: string }>();
    expect(account?.password).toMatch(/^pbkdf2-sha256\$/);

    const again = await call("/api/set-password", { cookie, body: { newPassword: PASSWORD } });
    expect(await again.json()).toMatchObject({ code: "PASSWORD_ALREADY_SET" });
  });
});
