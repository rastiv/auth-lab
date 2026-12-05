/**
 * Whether a password is in the Have I Been Pwned corpus: the same check as
 * Better-Auth's haveIBeenPwned plugin, for /api/set-password, which the plugin
 * can't see (Better-Auth's setPassword has no path to match). Only the first 5
 * characters of the SHA-1 hash leave the Worker (k-anonymity), and the
 * response is padded so its size doesn't hint at the answer. Throws if the
 * service can't be reached: the caller refuses rather than skip the check.
 */
export async function isPasswordPwned(password: string): Promise<boolean> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(password));
  const hash = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  const response = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
    headers: { "Add-Padding": "true", "User-Agent": "auth-lab password check" },
  });
  if (!response.ok) throw new Error(`Pwned Passwords responded ${response.status}`);
  const suffix = hash.slice(5);
  // Lines are "SUFFIX:COUNT"; padding lines have a count of 0.
  return (await response.text()).split("\n").some((line) => {
    const [candidate, count] = line.trim().split(":");
    return candidate === suffix && Number(count) > 0;
  });
}
