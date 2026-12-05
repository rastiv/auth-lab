import { describe, expect, it } from "vitest";
import { normalizeCode, validate, signUpSchema } from "./validation";

describe("normalizeCode", () => {
  it("drops the spaces apps show in a 6-digit code", () => {
    expect(normalizeCode("123 456")).toBe("123456");
  });

  it("puts back a backup code's dash, keeping the case", () => {
    expect(normalizeCode("Ab3De f9H2k")).toBe("Ab3De-f9H2k");
    expect(normalizeCode("Ab3De-f9H2k")).toBe("Ab3De-f9H2k");
  });

  it("leaves 10 digits alone (not a backup code)", () => {
    expect(normalizeCode("1234567890")).toBe("1234567890");
  });
});

describe("sign-up rules", () => {
  it("wants 15 characters and says so", () => {
    expect(validate(signUpSchema, { email: "a@b.co", password: "short" })).toEqual({
      password: "Use at least 15 characters.",
    });
  });

  it("accepts a long password with no composition rules", () => {
    expect(validate(signUpSchema, { email: "a@b.co", password: "all lowercase words here" })).toEqual({});
  });
});
