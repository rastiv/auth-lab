import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { deleteAbandonedAccounts } from "./account-cleanup";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

async function insertUser(id: string, { verified, ageMs }: { verified: boolean; ageMs: number }) {
  const created = Date.now() - ageMs;
  await env.DB.prepare(
    "insert into user (id, name, email, email_verified, created_at, updated_at) values (?, '', ?, ?, ?, ?)",
  )
    .bind(id, `${id}@example.test`, verified ? 1 : 0, created, created)
    .run();
}

async function insertSession(userId: string, lastUsedAgoMs: number) {
  const used = Date.now() - lastUsedAgoMs;
  await env.DB.prepare(
    "insert into session (id, expires_at, token, created_at, updated_at, user_id) values (?, ?, ?, ?, ?, ?)",
  )
    .bind(`s-${userId}`, Date.now() + DAY, `t-${userId}`, used, used, userId)
    .run();
}

async function userIds() {
  const { results } = await env.DB.prepare("select id from user order by id").all<{ id: string }>();
  return results.map((row) => row.id);
}

describe("deleting abandoned demo accounts", () => {
  it("keeps the active and the new, deletes the abandoned with all their rows", async () => {
    await insertUser("unverified-old", { verified: false, ageMs: 2 * DAY });
    await insertUser("unverified-new", { verified: false, ageMs: HOUR });
    await insertUser("inactive", { verified: true, ageMs: 10 * DAY });
    await insertSession("inactive", 8 * DAY);
    await insertUser("still-signed-in", { verified: true, ageMs: 10 * DAY });
    await insertSession("still-signed-in", HOUR);
    await insertUser("new-and-quiet", { verified: true, ageMs: 3 * DAY });

    await deleteAbandonedAccounts();

    expect(await userIds()).toEqual(["new-and-quiet", "still-signed-in", "unverified-new"]);
    // ON DELETE CASCADE: the deleted account's session went with it.
    const orphan = await env.DB.prepare("select 1 from session where user_id = 'inactive'").first();
    expect(orphan).toBeNull();
  });

  it("counts a recent sign-in as activity even without a session", async () => {
    await insertUser("signed-out", { verified: true, ageMs: 10 * DAY });
    await env.DB.prepare(
      "insert into auth_event (id, user_id, type, created_at) values ('e1', 'signed-out', 'sign_in', ?)",
    )
      .bind(Date.now() - DAY)
      .run();

    await deleteAbandonedAccounts();

    expect(await userIds()).toContain("signed-out");
  });
});
