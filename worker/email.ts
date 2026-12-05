import { env } from "cloudflare:workers";
import { emailLayout, escapeHtml, paragraph } from "./email-layout";

type Email = { to: string; subject: string; text: string; html: string };

// Resend's HTTP API is a single fetch, so no SDK (Workers can't use SMTP anyway).
export async function sendEmail(email: Email): Promise<void> {
  if (import.meta.env.DEV) {
    // Local development never sends real email; the link is printed instead.
    console.log(`\n[email] to: ${email.to}\n[email] subject: ${email.subject}\n${email.text}\n`);
    return;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: env.EMAIL_FROM, ...email }),
  });
  if (!response.ok) {
    throw new Error(`Resend responded ${response.status}: ${await response.text()}`);
  }
}

// Every email has an HTML version (emailLayout) and a plain-text one with the
// same words, for text-only mail apps and spam filters that compare them.

export function verificationEmail(url: string, email: string): Omit<Email, "to"> {
  const subject = "Confirm your email for auth-lab";
  return {
    subject,
    text: `Confirm that ${email} is yours to finish creating your auth-lab account:
${url}

The link works for 1 hour, and you're signed in once it's opened.

Didn't sign up? Ignore this email. Whoever did can't sign in without this link.`,
    html: emailLayout({
      subject,
      preheader: "One click to finish creating your account. The link works for 1 hour.",
      heading: "Confirm your email",
      body: paragraph(
        `Confirm that <strong>${escapeHtml(email)}</strong> is yours to finish creating your auth-lab account.`,
      ),
      action: { label: "Confirm my email", url },
      note: "The link works for 1 hour, and you're signed in once it's opened.",
      aside: {
        title: "Didn't sign up?",
        html: "Ignore this email. Whoever did can't sign in without this link.",
      },
    }),
  };
}

export function magicLinkEmail(url: string, email: string): Omit<Email, "to"> {
  const subject = "Your sign-in link for auth-lab";
  return {
    subject,
    text: `Sign in to auth-lab as ${email} by opening this link:
${url}

The link works once, for 5 minutes.

Didn't ask for this? Ignore this email. No one can sign in without opening the link.`,
    html: emailLayout({
      subject,
      preheader: "Sign in with one click. The link works once, for 5 minutes.",
      heading: "Sign in to auth-lab",
      body: paragraph(
        `Use the button below to sign in as <strong>${escapeHtml(email)}</strong>. No password needed.`,
      ),
      action: { label: "Sign in", url },
      note: "The link works once, for 5 minutes.",
      aside: {
        title: "Didn't ask for this?",
        html: "Ignore this email. No one can sign in without opening the link.",
      },
    }),
  };
}

export function resetPasswordEmail(url: string, email: string): Omit<Email, "to"> {
  const subject = "Reset your auth-lab password";
  return {
    subject,
    text: `We got a request to reset the password for ${email}. Choose a new one by opening this link:
${url}

The link works once, for 1 hour.

Didn't ask for this? Ignore this email. Your password stays the same, and the link expires on its own.`,
    html: emailLayout({
      subject,
      preheader: "Choose a new password. The link works once, for 1 hour.",
      heading: "Reset your password",
      body: paragraph(
        `We got a request to reset the password for <strong>${escapeHtml(email)}</strong>. If it was you, choose a new one:`,
      ),
      action: { label: "Choose a new password", url },
      note: "The link works once, for 1 hour.",
      aside: {
        title: "Didn't ask for this?",
        html: "Ignore this email. Your password stays the same, and the link expires on its own.",
      },
    }),
  };
}

// The code stays out of the subject and the preheader, so it doesn't show on
// a lock screen or in the inbox list.
export function twoFactorCodeEmail(code: string): Omit<Email, "to"> {
  const subject = "Your auth-lab sign-in code";
  return {
    subject,
    text: `Your sign-in code is ${code}

It works once, for 5 minutes.

Wasn't you? This email means someone just entered your password. Change it right away.`,
    html: emailLayout({
      subject,
      preheader: "Enter it on the sign-in page. It works once, for 5 minutes.",
      heading: "Your sign-in code",
      body: paragraph("Enter this code on the sign-in page to finish signing in:"),
      code,
      note: "It works once, for 5 minutes.",
      aside: {
        title: "Wasn't you?",
        html: "This email means someone just entered your password. Change it right away.",
      },
    }),
  };
}

// Sent after both a change and a reset (which also covers setting a first password).
export function passwordChangedEmail(email: string): Omit<Email, "to"> {
  const subject = "Your auth-lab password was changed";
  const appUrl = env.BETTER_AUTH_URL;
  return {
    subject,
    text: `A new password was just set for ${email}, and your other devices were signed out.

If this was you, there's nothing to do.

Wasn't you? Someone may have access to your account. Reset your password right away with "Forgot password?" at ${appUrl}`,
    html: emailLayout({
      subject,
      preheader: "Your other devices were signed out. If this was you, there's nothing to do.",
      heading: "Your password was changed",
      body:
        paragraph(
          `A new password was just set for <strong>${escapeHtml(email)}</strong>, and your other devices were signed out.`,
        ) + paragraph("If this was you, there's nothing to do."),
      aside: {
        title: "Wasn't you?",
        html: `Someone may have access to your account. Reset your password right away with "Forgot password?" on the <a href="${escapeHtml(appUrl)}" target="_blank" style="color:inherit;">sign-in page</a>.`,
      },
    }),
  };
}

// Accounts made with Google, GitHub or a magic link can add a password from
// the account page. If it wasn't the owner, a reset replaces that password and
// signs out every device.
export function passwordAddedEmail(email: string): Omit<Email, "to"> {
  const subject = "A password was added to your auth-lab account";
  const appUrl = env.BETTER_AUTH_URL;
  return {
    subject,
    text: `A password was just added to ${email}, so it can now also sign in with email and password.

If this was you, there's nothing to do.

Wasn't you? Someone may have access to your account. Reset the password right away with "Forgot password?" at ${appUrl}: that replaces it and signs out every device.`,
    html: emailLayout({
      subject,
      preheader: "Your account can now sign in with a password. If this was you, there's nothing to do.",
      heading: "A password was added",
      body:
        paragraph(
          `A password was just added to <strong>${escapeHtml(email)}</strong>, so it can now also sign in with email and password.`,
        ) + paragraph("If this was you, there's nothing to do."),
      aside: {
        title: "Wasn't you?",
        html: `Someone may have access to your account. Reset the password right away with "Forgot password?" on the <a href="${escapeHtml(appUrl)}" target="_blank" style="color:inherit;">sign-in page</a>: that replaces it and signs out every device.`,
      },
    }),
  };
}

// Sign-up answers "check your inbox" even for a taken address (so no one can
// probe for accounts); this is what that inbox then gets instead of a
// verification link.
export function existingAccountEmail(email: string): Omit<Email, "to"> {
  const subject = "You already have an auth-lab account";
  const appUrl = env.BETTER_AUTH_URL;
  return {
    subject,
    text: `Someone just tried to create an auth-lab account with ${email}, but this address already has one.

If it was you, sign in at ${appUrl}. Forgot your password? Use "Forgot password?" there.

Wasn't you? Ignore this email. Nothing was changed.`,
    html: emailLayout({
      subject,
      preheader: "Someone tried to sign up with this address. Nothing was changed.",
      heading: "You already have an account",
      body: paragraph(
        `Someone just tried to create an auth-lab account with <strong>${escapeHtml(email)}</strong>, but this address already has one. If it was you, just sign in:`,
      ),
      action: { label: "Sign in", url: appUrl },
      note: 'Forgot your password? Use "Forgot password?" there.',
      aside: { title: "Wasn't you?", html: "Ignore this email. Nothing was changed." },
    }),
  };
}

export type NewDeviceSignIn = {
  /** Already a label, e.g. "Google" or "password + authenticator app". */
  method: string;
  device: string;
  /** "Sofia, BG · Vivacom Bulgaria EAD", or empty when unknown. */
  location: string;
  when: Date;
  /** Google or GitHub, when the sign-in went through one. */
  provider?: string;
};

export function newDeviceEmail(signIn: NewDeviceSignIn): Omit<Email, "to"> {
  const subject = `New sign-in to auth-lab from ${signIn.device}`;
  const appUrl = env.BETTER_AUTH_URL;
  const when = `${new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(signIn.when)} UTC`;
  const details: [string, string][] = [
    ["Device", signIn.device],
    ["Location (approximate)", signIn.location || "unknown"],
    ["Signed in with", signIn.method],
    ["Time", when],
  ];
  // With Google or GitHub, the way in was that account, not our password.
  const secure = signIn.provider
    ? `secure your ${signIn.provider} account`
    : "change your password";
  const advice = (site: string) =>
    `Someone may have access to your account. Sign in at ${site}, ${secure}, and choose "Sign out everywhere else" under "Where you're signed in".`;
  const alertsNote =
    "You'll also get this after clearing cookies or in a private window. You can turn these emails off in your account.";
  return {
    subject,
    text: `Your auth-lab account was just signed in to from a browser it hasn't been used on before.

${details.map(([label, value]) => `${label}: ${value}`).join("\n")}

If this was you, there's nothing to do. ${alertsNote}

Wasn't you? ${advice(appUrl)}`,
    html: emailLayout({
      subject,
      preheader: `${signIn.device}, ${signIn.location || "unknown location"}. If this was you, there's nothing to do.`,
      heading: "New sign-in to your account",
      body: paragraph(
        "Your auth-lab account was just signed in to from a browser it hasn't been used on before.",
      ),
      details,
      after:
        paragraph("If this was you, there's nothing to do.") +
        paragraph(alertsNote, { muted: true, size: 13 }),
      aside: {
        title: "Wasn't you?",
        html: advice(
          `<a href="${escapeHtml(appUrl)}" target="_blank" style="color:inherit;">auth-lab</a>`,
        ),
      },
    }),
  };
}
