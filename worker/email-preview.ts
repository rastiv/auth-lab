import { env } from "cloudflare:workers";
import {
  existingAccountEmail,
  magicLinkEmail,
  newDeviceEmail,
  passwordAddedEmail,
  passwordChangedEmail,
  resetPasswordEmail,
  twoFactorCodeEmail,
  verificationEmail,
} from "./email";

// Development only (see /api/dev/emails in index.ts): every email with
// sample data, to look at in a browser. Nothing here is sent.

const sampleLink = (path: string) =>
  `${env.BETTER_AUTH_URL}/api/auth/${path}/Xk3vQ9pLm2RtY7wZbN4cJ8hF?callbackURL=%2F`;

const sampleEmail = "jane@example.com";

const previews = {
  "reset-password": () => resetPasswordEmail(sampleLink("reset-password"), sampleEmail),
  verification: () => verificationEmail(sampleLink("verify-email"), sampleEmail),
  "magic-link": () => magicLinkEmail(sampleLink("magic-link/verify"), sampleEmail),
  "two-factor-code": () => twoFactorCodeEmail("482913"),
  "password-changed": () => passwordChangedEmail(sampleEmail),
  "password-added": () => passwordAddedEmail(sampleEmail),
  "existing-account": () => existingAccountEmail(sampleEmail),
  "new-device": () =>
    newDeviceEmail({
      method: "password + authenticator app",
      device: "Chrome on Windows",
      location: "Sofia, BG · Vivacom Bulgaria EAD",
      when: new Date(),
    }),
};

/** The email's HTML, its text version (`text`), or a list of them all (no name). */
export function emailPreview(name: string | undefined, format: "html" | "text"): Response {
  const make = name ? previews[name as keyof typeof previews] : undefined;
  if (!make) {
    const links = Object.keys(previews)
      .map(
        (key) =>
          `<li><a href="/api/dev/emails/${key}">${key}</a> · <a href="/api/dev/emails/${key}?format=text">text</a></li>`,
      )
      .join("");
    return new Response(
      `<!doctype html><meta charset="utf-8"><title>Email previews</title><body style="font-family:sans-serif"><h1>Email previews</h1><ul>${links}</ul>`,
      { headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }
  const email = make();
  if (format === "text") {
    return new Response(`Subject: ${email.subject}\n\n${email.text}`, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  return new Response(email.html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
