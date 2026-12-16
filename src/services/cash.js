import { and, eq, isNull } from "drizzle-orm";
import { db } from "../db/client.js";
import { incomeEntries } from "../db/schema.js";
import { saveMileage, deleteMileage } from "./mileage.js";

// Каса за дату по джерелу (за замовчуванням total); null якщо запису немає
export async function getCash(userId, date, source = "total") {
  const [row] = await db
    .select({ amount: incomeEntries.amount })
    .from(incomeEntries)
    .where(
      and(
        eq(incomeEntries.userId, userId),
        eq(incomeEntries.date, date),
        eq(incomeEntries.source, source),
        isNull(incomeEntries.deletedAt),
      ),
    )
    .limit(1);
  return row?.amount ?? null;
}

// Каса + (опційно) пробіг однією транзакцією.
// Індекс частковий (where deleted_at is null), тому targetWhere обов'язковий.
// km: null = не чіпати, 0 = прибрати, >0 = записати
export async function saveCashDay({
  userId,
  date,
  amount,
  km = null,
  source = "total",
}) {
  await db.transaction(async (tx) => {
    await tx
      .insert(incomeEntries)
      .values({ userId, date, source, amount })
      .onConflictDoUpdate({
        target: [
          incomeEntries.userId,
          incomeEntries.date,
          incomeEntries.source,
        ],
        targetWhere: isNull(incomeEntries.deletedAt),
        set: { amount },
      });

    if (km === 0) await deleteMileage(userId, date, tx);
    else if (km !== null) await saveMileage(userId, date, km, tx);
  });
}
// М'яке видалення каси за дату
export async function deleteCash(userId, date, source = "total") {
  await db
    .update(incomeEntries)
    .set({ deletedAt: new Date() })
    .where(
      and(
        eq(incomeEntries.userId, userId),
        eq(incomeEntries.date, date),
        eq(incomeEntries.source, source),
        isNull(incomeEntries.deletedAt),
      ),
    );
}
