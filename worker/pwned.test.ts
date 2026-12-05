import { afterEach, describe, expect, it, vi } from "vitest";
import { isPasswordPwned } from "./pwned";

// SHA-1 of "password" is 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8.
const PREFIX = "5BAA6";
const SUFFIX = "1E4C9B93F3F0682250B6CF8331B7EE68FD8";

function fakeRange(body: string, status = 200) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(body, { status }));
}

afterEach(() => vi.restoreAllMocks());

describe("Have I Been Pwned check", () => {
  it("sends only the first 5 characters of the hash, asking for padding", async () => {
    const fetch = fakeRange("");
    await isPasswordPwned("password");
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toBe(`https://api.pwnedpasswords.com/range/${PREFIX}`);
    expect(new Headers(init?.headers).get("Add-Padding")).toBe("true");
  });

  it("finds a leaked password", async () => {
    fakeRange(`0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n${SUFFIX}:10434004\r\n`);
    expect(await isPasswordPwned("password")).toBe(true);
  });

  it("ignores padding lines (count 0)", async () => {
    fakeRange(`${SUFFIX}:0\r\n`);
    expect(await isPasswordPwned("password")).toBe(false);
  });

  it("throws when the service can't answer, so the caller fails closed", async () => {
    fakeRange("", 503);
    await expect(isPasswordPwned("password")).rejects.toThrow();
  });
});
