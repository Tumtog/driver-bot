import { eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { users } from "../db/schema.js";

async function findUser(telegramId) {
  const [user] = await db.select().from(users).where(eq(users.telegramId, telegramId));
  return user;
}

// Знаходить або створює користувача і кладе його в ctx.user
export async function userMiddleware(ctx, next) {
  if (!ctx.from) return next();

  let user = await findUser(ctx.from.id);
  if (!user) {
    [user] = await db.insert(users).values({ telegramId: ctx.from.id }).onConflictDoNothing().returning();
    // Якщо паралельний запит встиг створити запис раніше
    if (!user) user = await findUser(ctx.from.id);
  }

  ctx.user = user;
  return next();
}