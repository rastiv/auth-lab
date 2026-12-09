import { env, waitUntil } from "cloudflare:workers";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware } from "better-auth/api";
// The minimal build omits Kysely; Drizzle is our only database layer.
import { betterAuth } from "better-auth/minimal";
import { captcha } from "better-auth/plugins/captcha";
import { haveIBeenPwned } from "better-auth/plugins/haveibeenpwned";
import { magicLink } from "better-auth/plugins/magic-link";
import { twoFactor } from "better-auth/plugins/two-factor";
import { authEvents, recordAuthEvent } from "./auth-events";
import { db } from "./db";
import {
  existingAccountEmail,
  magicLinkEmail,
  passwordChangedEmail,
  resetPasswordEmail,
  sendEmail,
  twoFactorCodeEmail,
  verificationEmail,
} from "./email";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../shared/password-policy";
import { userFields } from "../shared/user-fields";
import { hashPassword, verifyPassword } from "./password";
import { measure } from "./trace";
import { hasAuthenticatorApp } from "./two-factor";

// If someone else changed the password, this is how the owner finds out.
function notifyPasswordChanged(email: string) {
  // After the response, and a failed notification must not fail the change.
  waitUntil(
    sendEmail({ to: email, ...passwordChangedEmail(email) }).catch(console.error),
  );
}

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "sqlite" }),
  user: { additionalFields: userFields },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    password: {
      // Timed for the live trace. Sign-in with an unknown email hashes too,
      // so this step looks the same whether or not the account exists.
      hash: (password) => measure("pbkdf2", () => hashPassword(password)),
      verify: (data) => measure("pbkdf2", () => verifyPassword(data)),
    },
    // Checked when a password is chosen (sign-up, reset, change), not at
    // sign-in, so older accounts with shorter passwords still get in.
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
    // Better-Auth runs this in the background (see backgroundTasks), so known
    // and unknown addresses get the same response in the same time.
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({ to: user.email, ...resetPasswordEmail(url, user.email) });
    },
    // A taken address gets the same "check your inbox" answer as a new one;
    // its owner gets a note instead of a link. Runs in the background, so the
    // response takes the same time either way.
    onExistingUserSignUp: async ({ user }) => {
      await sendEmail({ to: user.email, ...existingAccountEmail(user.email) });
    },
    // A reset usually means the password may be compromised: sign out everywhere.
    revokeSessionsOnPasswordReset: true,
    onPasswordReset: async ({ user }, request) => {
      notifyPasswordChanged(user.email);
      recordAuthEvent(user.id, "password_reset", null, request);
    },
  },
  hooks: {
    // Better-Auth has no callback for /change-password, so check every response.
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/change-password") return;
      // A failed change returns an error instead, which has no user.
      const returned = ctx.context.returned as { user?: { email: string } } | undefined;
      if (returned?.user) notifyPasswordChanged(returned.user.email);
    }),
  },
  socialProviders: {
    github: {
      clientId: env.GITHUB_CLIENT_ID,
      clientSecret: env.GITHUB_CLIENT_SECRET,
      // Otherwise GitHub silently uses whichever account is signed in on
      // github.com, which may not be the one you meant.
      prompt: "select_account",
    },
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      // Let people pick an account instead of silently reusing the last one.
      prompt: "select_account",
    },
  },
  account: {
    // We only need the provider tokens once, to read the profile at sign-in;
    // encrypt the copies kept in the account table anyway.
    encryptOAuthTokens: true,
    // Implicit linking (same email, different method) stays on, with
    // Better-Auth's defaults: only when the provider vouches for the email and
    // the local account's email is verified, so an attacker can't pre-register
    // someone's address and inherit their Google or GitHub sign-in.
  },
  databaseHooks: {
    account: {
      // Google's ID token is only needed to identify you during sign-in, but
      // Better-Auth stores it unencrypted. Drop it: data we don't keep can't leak.
      // On update this also clears tokens stored before this hook existed.
      create: { before: async (account) => ({ data: { ...account, idToken: null } }) },
      update: { before: async (account) => ({ data: { ...account, idToken: null } }) },
    },
  },
  verification: {
    // Reset tokens are stored as-is by default; hash them like magic link
    // tokens, so a leaked database can't be used to take over accounts.
    storeIdentifier: { default: "plain", overrides: { "reset-password:": "hashed" } },
  },
  emailVerification: {
    sendOnSignUp: true,
    // An unverified sign-in attempt sends a fresh link instead of a dead end.
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({ to: user.email, ...verificationEmail(url, user.email) });
    },
  },
  plugins: [
    // Two methods, one per account: an authenticator app (TOTP) or a code by
    // email (weaker: whoever controls the inbox has both factors).
    // TOTP secrets and backup codes are stored encrypted with BETTER_AUTH_SECRET.
    // Only password sign-in asks for a code: Google/GitHub have their own 2FA,
    // and magic links bypass it (a known trade-off, explained in the UI).
    twoFactor({
      // The account name shown in authenticator apps.
      issuer: "auth-lab",
      otpOptions: {
        // Minutes. Inboxes can be slow; same lifetime as a magic link.
        period: 5,
        // Only a hash is stored, like the other email tokens.
        storeOTP: "hashed",
        // Runs in the background, so the response is the same either way.
        sendOTP: async ({ user, otp }) => {
          // Better-Auth offers email codes to every 2FA account. With the
          // password and the inbox, an attacker could then skip the
          // authenticator app, so accounts that have one never get a code.
          if (await hasAuthenticatorApp(user.id)) return;
          await sendEmail({ to: user.email, ...twoFactorCodeEmail(otp) });
        },
      },
    }),
    captcha({
      provider: "cloudflare-turnstile",
      secretKey: env.TURNSTILE_SECRET_KEY,
      // Every endpoint that sends an email (spam, Resend quota, domain
      // reputation) or runs PBKDF2 (CPU limit, password guessing).
      endpoints: [
        "/sign-up/email",
        "/sign-in/email",
        "/sign-in/magic-link",
        "/request-password-reset",
      ],
    }),
    // Every new password (sign-up, reset, change) is checked against the
    // passwords leaked in known breaches, which attackers try first. Only the
    // first 5 characters of its SHA-1 hash leave the Worker (k-anonymity), and
    // the response is padded so its size doesn't hint at the answer. If the
    // service can't be reached, the request fails ("try again") rather than
    // letting an unchecked password through.
    haveIBeenPwned({
      customPasswordCompromisedMessage:
        "This password appeared in a data breach, so attackers try it first. Choose a different one.",
    }),
    magicLink({
      // Only a hash is stored, so a leaked database can't be used to sign in.
      storeToken: "hashed",
      // Awaited (unlike verification emails): the response is the same for
      // known and unknown addresses, so its timing reveals nothing.
      sendMagicLink: async ({ email, url }) => {
        await sendEmail({ to: email, ...magicLinkEmail(url, email) });
      },
    }),
    // Must stay after twoFactor: see worker/auth-events.ts.
    authEvents(),
  ],
  // Per client IP and path. The default store is each Worker isolate's memory,
  // and Cloudflare runs many isolates in many places, so a client spread over
  // them was hardly limited. D1 gives one exact count everywhere, for a read
  // and a write per request (the free plan has 100k writes a day).
  rateLimit: {
    // Also in local development, so it behaves as in production.
    enabled: true,
    storage: "database",
    // Better-Auth's defaults apply elsewhere: 3 per 10 s for sign-in, sign-up
    // and password changes, 3 per minute for reset and verification emails,
    // 3 per 10 s for 2FA, 100 per 10 s for the rest.
    customRules: {
      // Called on every page load and refetch: not worth a database write.
      "/get-session": false,
      // Password guessing: Turnstile stops bots, this slows down people.
      "/sign-in/email": { window: 60, max: 5 },
      // These send an email: no flooding someone's inbox (or our Resend quota).
      "/sign-in/magic-link": { window: 60, max: 3 },
      "/sign-up/email": { window: 60, max: 3 },
      "/two-factor/send-otp": { window: 60, max: 3 },
    },
  },
  advanced: {
    // Workers don't set X-Forwarded-For; rate limiting needs the real client IP.
    ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    // Emails are sent after the response: faster, and response time no longer
    // reveals whether an address exists. waitUntil keeps the Worker alive for it.
    backgroundTasks: { handler: waitUntil },
  },
});
