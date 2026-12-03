import { env } from "cloudflare:workers";

// One layout for every email: the auth-lab header, a white card, a footer.
// Email clients are not browsers: Gmail drops some <style> blocks and
// Outlook on Windows renders with Word. So: tables for layout, inline
// styles on every cell, no flexbox or grid, no web fonts, no SVG.

const COLOR = {
  page: "#ededf0",
  surface: "#ffffff",
  surfaceMuted: "#f7f7f8",
  border: "#e2e2e6",
  text: "#18181b",
  muted: "#6b6b76",
  primary: "#6d28d9",
  onPrimary: "#ffffff",
};

// Open Sans if it happens to be installed; Gmail loads no web fonts anyway.
const FONT = "'Open Sans', -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const text = (size: number, color = COLOR.text, extra = "") =>
  `font-family:${FONT};font-size:${size}px;line-height:1.5;color:${color};${extra}`;

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/** A paragraph of card text; `html` is trusted markup (escape values first). */
export function paragraph(html: string, { muted = false, size = 15 } = {}): string {
  return `<p style="margin:0 0 16px;${text(size, muted ? COLOR.muted : COLOR.text)}">${html}</p>`;
}

/**
 * A full-width button that also works in Outlook: the colour sits on the
 * table cell, so it shows even where the link's padding is ignored.
 */
function button(label: string, url: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 12px;">
  <tr><td align="center" bgcolor="${COLOR.primary}" style="border-radius:8px;">
    <a href="${escapeHtml(url)}" target="_blank" style="display:block;padding:13px 24px;${text(15, COLOR.onPrimary, "font-weight:600;text-decoration:none;border-radius:8px;")}">${escapeHtml(label)}</a>
  </td></tr>
</table>`;
}

const divider = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;"><tr><td style="border-top:1px solid ${COLOR.border};font-size:0;line-height:0;">&nbsp;</td></tr></table>`;

/** A one-time code, big and spaced out so it's easy to read and type. */
function codeBox(code: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 12px;">
  <tr><td align="center" bgcolor="${COLOR.surfaceMuted}" style="border:1px solid ${COLOR.border};border-radius:8px;padding:16px;font-family:Consolas,'SF Mono',Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:${COLOR.text};">${escapeHtml(code)}</td></tr>
</table>`;
}

/** Label and value rows with a line between them, like on a receipt. */
function detailRows(rows: [label: string, value: string][]): string {
  const cells = rows
    .map(
      ([label, value], index) => `<tr>
    <td style="padding:10px 12px 10px 0;${index > 0 ? `border-top:1px solid ${COLOR.border};` : ""}${text(14, COLOR.muted, "vertical-align:top;")}">${escapeHtml(label)}</td>
    <td align="right" style="padding:10px 0;${index > 0 ? `border-top:1px solid ${COLOR.border};` : ""}${text(14, COLOR.text, "font-weight:600;text-align:right;vertical-align:top;")}">${escapeHtml(value)}</td>
  </tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;">${cells}</table>`;
}

export type EmailContent = {
  /** The <title>; mail apps rarely show it, but it should match the subject. */
  subject: string;
  /** The grey line next to the subject in the inbox list. Never put a code here. */
  preheader: string;
  heading: string;
  /** Card text under the heading (use paragraph()). */
  body: string;
  /** A one-time code, shown in a box. */
  code?: string;
  /** Label and value rows, e.g. which device signed in. */
  details?: [label: string, value: string][];
  action?: { label: string; url: string };
  /** Small grey line, centred under the button or code, e.g. how long it works. */
  note?: string;
  /** More card text after all that (use paragraph()). */
  after?: string;
  /**
   * Under a line in the card, e.g. "Didn't ask for this?" and what to do
   * then. `html` is trusted markup: escape any values in it first.
   */
  aside?: { title: string; html: string };
};

export function emailLayout(content: EmailContent): string {
  const appUrl = env.BETTER_AUTH_URL;
  const { action } = content;
  // A link with a token can break in some apps, so it's also given as text;
  // a plain link to the site needs no such help.
  const showPlainLink = action && action.url !== appUrl;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(content.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${COLOR.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(content.preheader)}${"&#8199;&#847;".repeat(60)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${COLOR.page};">
<tr><td align="center" style="padding:40px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;">
    <tr><td style="padding:0 4px 24px;">
      <a href="${escapeHtml(appUrl)}" target="_blank" style="text-decoration:none;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <!-- alt is empty: the name next to it says the same when images are blocked -->
          <td style="vertical-align:middle;"><img src="${escapeHtml(appUrl)}/email/logo.png" width="32" height="32" alt="" style="display:block;border:0;"></td>
          <td style="vertical-align:middle;padding-left:10px;${text(17, COLOR.text, "font-weight:700;letter-spacing:-0.01em;")}">auth<span style="color:${COLOR.primary};">-lab</span></td>
        </tr></table>
      </a>
    </td></tr>
    <tr><td style="background:${COLOR.surface};border:1px solid ${COLOR.border};border-radius:12px;padding:32px;">
      <h1 style="margin:0 0 20px;${text(24, COLOR.text, "font-weight:700;line-height:1.25;letter-spacing:-0.01em;")}">${escapeHtml(content.heading)}</h1>
      ${content.body}
      ${content.code ? codeBox(content.code) : ""}
      ${content.details ? detailRows(content.details) : ""}
      ${action ? button(action.label, action.url) : ""}
      ${content.note ? `<p style="margin:0 0 24px;${text(13, COLOR.muted, "text-align:center;")}">${escapeHtml(content.note)}</p>` : ""}
      ${content.after ?? ""}
      ${
        content.aside
          ? `${divider}<p style="margin:0 0 4px;${text(14, COLOR.text, "font-weight:600;")}">${escapeHtml(content.aside.title)}</p>
      <p style="margin:0 0 16px;${text(14, COLOR.muted)}">${content.aside.html}</p>`
          : ""
      }
      ${
        showPlainLink
          ? `<p style="margin:8px 0 0;${text(12, COLOR.muted)}">Button not working? Paste this link into your browser:<br><a href="${escapeHtml(action.url)}" target="_blank" style="color:${COLOR.muted};word-break:break-all;">${escapeHtml(action.url)}</a></p>`
          : ""
      }
    </td></tr>
    <tr><td style="padding:24px 4px 0;${text(12, COLOR.muted, "text-align:center;")}">
      auth-lab, an open-source reference implementation of modern authentication<br>
      <a href="${escapeHtml(appUrl)}" target="_blank" style="color:${COLOR.muted};">${escapeHtml(appUrl.replace(/^https?:\/\//, ""))}</a>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}
