// auth-lab is a demo: the daily cron deletes abandoned accounts with all
// their data (worker/account-cleanup.ts). Shown on the account page and in
// the privacy policy, so the numbers live here.

/** An account without a sign-in (or use of a session) for this long is deleted. */
export const INACTIVE_ACCOUNT_DAYS = 7

/** A sign-up whose email address was never verified is deleted after this long. */
export const UNVERIFIED_ACCOUNT_HOURS = 24
