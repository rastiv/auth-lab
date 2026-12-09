import { env, exports } from "cloudflare:workers";
import { vi } from "vitest";
import { outside } from "../trace";

export const ORIGIN = "https://auth-lab.test";
// https in BETTER_AUTH_URL: Better-Auth uses the __Secure- cookie prefix.
export const SESSION_COOKIE = "__Secure-better-auth.session_token";

type Outside = {
  /** Passwords Have I Been Pwned reports as leaked. */
  pwned?: string[];
};

/**
 * Fakes the services the Worker calls: Turnstile accepts every token, and Have
 * I Been Pwned knows only the passwords given. Returns the spy. It sits under
 * the live trace's fetch wrapper (worker/trace.ts), so traces include them.
 */
export function fakeOutside({ pwned = [] }: Outside = {}) {
  return vi.spyOn(outside, "fetch").mockImplementation(async (input) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("challenges.cloudflare.com")) {
      return Response.json({ success: true });
    }
    if (url.startsWith("https://api.pwnedpasswords.com/range/")) {
      // Like the real service: every leaked hash suffix under the prefix asked for.
      const prefix = url.slice(-5);
      const hashes = await Promise.all(pwned.map(sha1));
      const lines = hashes
        .filter((hash) => hash.startsWith(prefix))
        .map((hash) => `${hash.slice(5)}:42`);
      return new Response(lines.join("\r\n"));
    }
    throw new Error(`Unexpected request in a test: ${url}`);
  });
}

/** A request to the Worker, as the browser would send it. */
export async function call(
  path: string,
  { body, cookie, ip = "203.0.113.1", method }: {
    body?: unknown;
    cookie?: string;
    ip?: string;
    method?: string;
  } = {},
) {
  const headers = new Headers({ Origin: ORIGIN, "cf-connecting-ip": ip });
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (cookie) headers.set("Cookie", cookie);
  // The captcha plugin wants a token; fakeOutside() makes Turnstile accept it.
  headers.set("x-captcha-response", "test-token");
  return exports.default.fetch(
    new Request(`${ORIGIN}${path}`, {
      method: method ?? (body === undefined ? "GET" : "POST"),
      // A redirect (e.g. a magic link or OAuth callback) is the answer itself.
      redirect: "manual",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
}

/** The session cookie a response set, ready for the next request's Cookie header. */
export function sessionCookieOf(response: Response) {
  const cookie = response.headers
    .getSetCookie()
    .find((line) => line.startsWith(`${SESSION_COOKIE}=`));
  return cookie?.split(";")[0];
}

/**
 * A user and a session written straight into D1, e.g. an account made with
 * a magic link (no password). Returns the signed cookie for that session.
 */
export async function insertSignedInUser({
  id,
  email,
  sessionAgeMs = 0,
}: {
  id: string;
  email: string;
  sessionAgeMs?: number;
}) {
  const now = Date.now();
  const token = `token-${id}`;
  await env.DB.batch([
    env.DB.prepare(
      "insert into user (id, name, email, email_verified, created_at, updated_at) values (?, '', ?, 1, ?, ?)",
    ).bind(id, email, now, now),
    env.DB.prepare(
      "insert into session (id, expires_at, token, created_at, updated_at, user_id) values (?, ?, ?, ?, ?, ?)",
    ).bind(`session-${id}`, now + 86_400_000, token, now - sessionAgeMs, now, id),
  ]);
  return `${SESSION_COOKIE}=${encodeURIComponent(`${token}.${await sign(token)}`)}`;
}

// How Better-Auth signs cookies: HMAC-SHA256 of the value, base64.
async function sign(value: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.BETTER_AUTH_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}

/** A cookie a response set (e.g. "two_factor"), ready for the next request's Cookie header. */
export function cookieOf(response: Response, name: string) {
  const cookie = response.headers
    .getSetCookie()
    .find((line) => line.startsWith(`__Secure-better-auth.${name}=`));
  return cookie?.split(";")[0];
}

/** The code an authenticator app shows now (RFC 6238: 30 s, 6 digits, SHA-1). */
export async function totpCode(base32Secret: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...base32Secret.replace(/=+$/, "")]
    .map((char) => alphabet.indexOf(char).toString(2).padStart(5, "0"))
    .join("");
  const secret = new Uint8Array(Math.floor(bits.length / 8));
  for (let i = 0; i < secret.length; i++) secret[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);

  const counter = new Uint8Array(8);
  new DataView(counter.buffer).setBigUint64(0, BigInt(Math.floor(Date.now() / 30_000)));
  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-1" }, false, [
    "sign",
  ]);
  const hmac = new Uint8Array(await crypto.subtle.sign("HMAC", key, counter));
  const offset = hmac[19] & 0xf;
  const number = new DataView(hmac.buffer).getUint32(offset) & 0x7fffffff;
  return String(number % 1_000_000).padStart(6, "0");
}

async function sha1(text: string) {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}
