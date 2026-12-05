import { lt } from "drizzle-orm";
import { db } from "./db";
import { rateLimit } from "./db/schema";

// A rate-limit row's key holds the client's IP address. Better-Auth deletes
// expired rows only when some count starts a new window, so a quiet day could
// leave them; the daily cron makes sure none outlives it. The longest window
// is a minute: an hour-old row counts for nothing.
const STALE_AFTER_MS = 60 * 60 * 1000;

/** Run by the daily cron trigger. */
export async function deleteStaleRateLimits() {
  await db.delete(rateLimit).where(lt(rateLimit.lastRequest, Date.now() - STALE_AFTER_MS));
}
