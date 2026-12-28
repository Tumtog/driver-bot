import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { incomeEntries, expenseEntries } from "../db/schema.js";
import { getRent } from "./rent.js";
import { getMileage } from "./mileage.js";

// sum() повертаємо текстом, щоб не втратити точність bigint
const sumOf = (col) => sql`coalesce(sum(${col}), 0)::text`;

// Підсумок дня, усе в копійках (bigint)
export async function getDaySummary(userId, date) {
  const [inc] = await db
    .select({ total: sumOf(incomeEntries.amount) })
    .from(incomeEntries)
    .where(
      and(
        eq(incomeEntries.userId, userId),
        eq(incomeEntries.date, date),
        isNull(incomeEntries.deletedAt),
      ),
    );

  const expRows = await db
    .select({ kind: expenseEntries.kind, total: sumOf(expenseEntries.amount) })
    .from(expenseEntries)
    .where(
      and(
        eq(expenseEntries.userId, userId),
        eq(expenseEntries.date, date),
        isNull(expenseEntries.deletedAt),
      ),
    )
    .groupBy(expenseEntries.kind);
  const byKind = Object.fromEntries(
    expRows.map((r) => [r.kind, BigInt(r.total)]),
  );

  const revenue = BigInt(inc.total);
  const rent = await getRent(userId, date, date);
  const fuel = byKind.fuel ?? 0n;
  const other = byKind.other ?? 0n;
  const net = revenue - rent - fuel - other;

  // Метрики "за км" лише для дня з пробігом і касою
  const km = await getMileage(userId, date);
  const perKm =
    km && revenue > 0n
      ? { revenue: revenue / BigInt(km), net: net / BigInt(km) }
      : null;

  console.log(
    `[finance] Підсумок дня: user=${userId}, date=${date}, km=${km ?? "—"}`,
  );
  return { revenue, rent, fuel, other, net, km, perKm };
}
