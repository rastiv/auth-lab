import { and, eq, exists, gte, lt, not, or, sql } from "drizzle-orm";
import { INACTIVE_ACCOUNT_DAYS, UNVERIFIED_ACCOUNT_HOURS } from "../shared/account-cleanup";
import { db } from "./db";
import { authEvent, session, user } from "./db/schema";

const HOUR_MS = 60 * 60 * 1000;

/**
 * Run by the daily cron trigger. Deletes demo accounts nobody uses any more:
 * sign-ups never verified within a day, and accounts with no sign-in and no
 * use of a session for a week. Sessions renew once a day while used, so
 * someone who stays signed in counts as active. Every table that points at
 * a user deletes with it (ON DELETE CASCADE): sessions, sign-in methods, 2FA,
 * activity and known browsers.
 */
export async function deleteAbandonedAccounts() {
  const now = Date.now();
  const unverifiedBefore = new Date(now - UNVERIFIED_ACCOUNT_HOURS * HOUR_MS);
  const inactiveBefore = new Date(now - INACTIVE_ACCOUNT_DAYS * 24 * HOUR_MS);

  const usedSession = db
    .select({ one: sql`1` })
    .from(session)
    .where(and(eq(session.userId, user.id), gte(session.updatedAt, inactiveBefore)));
  const recentSignIn = db
    .select({ one: sql`1` })
    .from(authEvent)
    .where(
      and(
        eq(authEvent.userId, user.id),
        eq(authEvent.type, "sign_in"),
        gte(authEvent.createdAt, inactiveBefore),
      ),
    );

  const deleted = await db
    .delete(user)
    .where(
      or(
        and(eq(user.emailVerified, false), lt(user.createdAt, unverifiedBefore)),
        and(lt(user.createdAt, inactiveBefore), not(exists(usedSession)), not(exists(recentSignIn))),
      ),
    )
    .returning({ id: user.id });
  // Workers Logs: how many, never who.
  console.log(`Deleted ${deleted.length} abandoned account(s).`);
}
