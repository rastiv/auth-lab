import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

describe("PBKDF2 passwords", () => {
  it("stores the algorithm and its parameters with the hash", async () => {
    const hash = await hashPassword("correct horse battery staple");
    expect(hash).toMatch(/^pbkdf2-sha256\$100000\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
  });

  it("salts every hash", async () => {
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });

  it("accepts the right password and refuses a wrong one", async () => {
    const hash = await hashPassword("correct horse battery staple");
    expect(await verifyPassword({ hash, password: "correct horse battery staple" })).toBe(true);
    expect(await verifyPassword({ hash, password: "correct horse battery stapler" })).toBe(false);
  });

  it("refuses a hash in another format instead of throwing", async () => {
    expect(await verifyPassword({ hash: "scrypt$abc", password: "x" })).toBe(false);
  });
});
