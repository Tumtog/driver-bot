import { and, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { incomeEntries, expenseEntries } from "../db/schema.js";
import { getRent } from "./rent.js";
import { shiftDate } from "./dates.js";

export const PERIODS = [
  "today",
  "yesterday",
  "week",
  "prevweek",
  "month",
  "prevmonth",
];

// sum() повертаємо текстом, щоб не втратити точність bigint
const sumOf = (col) => sql`coalesce(sum(${col}), 0)::text`;

// 0 = Пн ... 6 = Нд
const weekdayIndex = (iso) =>
  (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;
const monthStart = (iso) => `${iso.slice(0, 8)}01`;

// Код періоду -> { from, to } (YYYY-MM-DD, обидві дати включно).
// Поточні тиждень і місяць обрізаємо по "сьогодні": майбутні дні не враховуємо
export function periodRange(code, today) {
  switch (code) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const y = shiftDate(today, -1);
      return { from: y, to: y };
    }
    case "week":
      return { from: shiftDate(today, -weekdayIndex(today)), to: today };
    case "prevweek": {
      const monday = shiftDate(today, -weekdayIndex(today));
      return { from: shiftDate(monday, -7), to: shiftDate(monday, -1) };
    }
    case "month":
      return { from: monthStart(today), to: today };
    case "prevmonth": {
      const lastDay = shiftDate(monthStart(today), -1);
      return { from: monthStart(lastDay), to: lastDay };
    }
    default:
      throw new Error(`Невідомий період: ${code}`);
  }
}

// Звіт за період. Усі гроші в копійках (bigint).
// Метрики "за км" рахуються лише за дні з пробігом: чисельник беремо за ті самі дні
export async function getPeriodReport(userId, from, to) {
  const [inc] = await db
    .select({ total: sumOf(incomeEntries.amount) })
    .from(incomeEntries)
    .where(
      and(
        eq(incomeEntries.userId, userId),
        gte(incomeEntries.date, from),
        lte(incomeEntries.date, to),
        isNull(incomeEntries.deletedAt),
      ),
    );

  const expRows = await db
    .select({ kind: expenseEntries.kind, total: sumOf(expenseEntries.amount) })
    .from(expenseEntries)
    .where(
      and(
        eq(expenseEntries.userId, userId),
        gte(expenseEntries.date, from),
        lte(expenseEntries.date, to),
        isNull(expenseEntries.deletedAt),
      ),
    )
    .groupBy(expenseEntries.kind);
  const byKind = Object.fromEntries(
    expRows.map((r) => [r.kind, BigInt(r.total)]),
  );

  const revenue = BigInt(inc.total);
  const rent = await getRent(userId, from, to);
  const fuel = byKind.fuel ?? 0n;
  const other = byKind.other ?? 0n;
  const net = revenue - rent - fuel - other;

  const perKm = await getPerKm(userId, from, to);
  console.log(
    `[reports] Звіт: user=${userId}, ${from}..${to}, днів з пробігом=${perKm?.days ?? 0}`,
  );
  return { revenue, rent, fuel, other, net, perKm };
}

// null, якщо у періоді немає жодного дня з пробігом і касою
async function getPerKm(userId, from, to) {
  // Дні, де є і пробіг, і каса: лише вони потрапляють у метрики "за км"
  const [mil] = await db.execute(sql`
    select coalesce(sum(m.km), 0)::int as km, count(*)::int as days
    from daily_mileage m
    where m.user_id = ${userId}
      and m.date between ${from}::date and ${to}::date
      and exists (
        select 1 from income_entries i
        where i.user_id = m.user_id and i.date = m.date and i.deleted_at is null
      )
  `);
  if (!mil.days || !mil.km) return null;

  // Виручка за ті самі дні (join з пробігом гарантує, що день є в mil)
  const [inc] = await db.execute(sql`
    select coalesce(sum(i.amount), 0)::text as v
    from income_entries i
    join daily_mileage m on m.user_id = i.user_id and m.date = i.date
    where i.user_id = ${userId}
      and i.date between ${from}::date and ${to}::date
      and i.deleted_at is null
  `);
  // Витрати за ті самі дні: потрібна і каса, і пробіг
  const [exp] = await db.execute(sql`
    select coalesce(sum(e.amount), 0)::text as v
    from expense_entries e
    join daily_mileage m on m.user_id = e.user_id and m.date = e.date
    where e.user_id = ${userId}
      and e.date between ${from}::date and ${to}::date
      and e.deleted_at is null
      and exists (
        select 1 from income_entries i
        where i.user_id = e.user_id and i.date = e.date and i.deleted_at is null
      )
  `);
  const rent = await getRent(userId, from, to, true);

  const revenue = BigInt(inc.v);
  const net = revenue - rent - BigInt(exp.v);
  const km = BigInt(mil.km);
  return { km: mil.km, days: mil.days, revenue: revenue / km, net: net / km };
}
