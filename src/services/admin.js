import { desc, eq, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { users } from "../db/schema.js";
import { proActiveSql } from "../middleware/plan.js";

export async function getStats() {
  const [row] = await db
    .select({
      total: sql`count(*)::int`,
      pro: sql`(count(*) filter (where ${proActiveSql}))::int`,
    })
    .from(users);
  return row;
}

export function listRecentUsers(limit = 8) {
  return db.select().from(users).orderBy(desc(users.id)).limit(limit);
}

export async function findByTelegramId(telegramId) {
  const [user] = await db.select().from(users).where(eq(users.telegramId, telegramId));
  return user ?? null;
}

// Дні додаються до активної підписки, інакше рахуються від зараз
export async function grantPro(telegramId, days) {
  await db
    .update(users)
    .set({
      plan: "pro",
      proUntil: sql`greatest(coalesce(${users.proUntil}, now()), now()) + make_interval(days => ${days}::int)`,
    })
    .where(eq(users.telegramId, telegramId));
  console.log(`[admin] Видано PRO: telegram_id=${telegramId}, днів=${days}`);
}

export async function revokePro(telegramId) {
  await db
    .update(users)
    .set({ plan: "free", proUntil: null })
    .where(eq(users.telegramId, telegramId));
  console.log(`[admin] PRO скасовано: telegram_id=${telegramId}`);
}