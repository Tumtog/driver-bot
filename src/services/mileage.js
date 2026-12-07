import { and, eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { dailyMileage } from "../db/schema.js";

export async function getMileage(userId, date) {
  const [row] = await db
    .select({ km: dailyMileage.km })
    .from(dailyMileage)
    .where(and(eq(dailyMileage.userId, userId), eq(dailyMileage.date, date)))
    .limit(1);
  return row?.km ?? null;
}

// Повторне введення за дату перезаписує значення; tx опційний
export async function saveMileage(userId, date, km, tx = db) {
  await tx
    .insert(dailyMileage)
    .values({ userId, date, km })
    .onConflictDoUpdate({
      target: [dailyMileage.userId, dailyMileage.date],
      set: { km, updatedAt: new Date() },
    });
}