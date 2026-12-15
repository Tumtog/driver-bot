import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { rentRates, rentDaysOff } from "../db/schema.js";
import { daysBetween } from "./dates.js";

export const ALL_DAYS = 127; // бітова маска: біт 0 = Пн ... біт 6 = Нд
export const MAX_FUTURE_DAYS = 31; // скільки днів уперед можна ставити дату
export const MAX_PAST_DAYS = 366;
export const MAX_OFF_RANGE = 62; // максимум днів в одному діапазоні вихідних

// Дата в допустимих межах відносно "сьогодні"
export function isAllowedRentDate(iso, today) {
  const diff = daysBetween(today, iso);
  return diff <= MAX_FUTURE_DAYS && diff >= -MAX_PAST_DAYS;
}

// Маска -> "Пн, Вт, ..." або "щодня"
export function formatWeekdays(t, mask) {
  if (mask === ALL_DAYS) return t("rent-days-all");
  return [0, 1, 2, 3, 4, 5, 6]
    .filter((i) => mask & (1 << i))
    .map((i) => t(`wd-${i}`))
    .join(", ");
}

// Та сама valid_from перезаписує ставку (PK user_id + valid_from)
export async function saveRentRate({
  userId,
  dailyAmount,
  weekdays,
  validFrom,
}) {
  await db
    .insert(rentRates)
    .values({ userId, dailyAmount, weekdays, validFrom })
    .onConflictDoUpdate({
      target: [rentRates.userId, rentRates.validFrom],
      set: { dailyAmount, weekdays },
    });
  console.log(
    `[rent] Збережено ставку: user=${userId}, діє з ${validFrom}, дні=${weekdays}`,
  );
}

// Чи задавав користувач хоч раз ставку (0 = "власне авто" теж ставка)
export async function hasRentRate(userId) {
  const rows = await db
    .select({ v: rentRates.validFrom })
    .from(rentRates)
    .where(eq(rentRates.userId, userId))
    .limit(1);
  return rows.length > 0;
}

// Ставка, що діє на дату; null якщо ще не було жодної
export async function getRateOn(userId, date) {
  const [row] = await db
    .select({
      dailyAmount: rentRates.dailyAmount,
      weekdays: rentRates.weekdays,
      validFrom: rentRates.validFrom,
    })
    .from(rentRates)
    .where(and(eq(rentRates.userId, userId), lte(rentRates.validFrom, date)))
    .orderBy(desc(rentRates.validFrom))
    .limit(1);
  return row ?? null;
}

// Оренда за період [from, to] включно, копійки (bigint).
// Для кожного дня береться ставка, що діяла саме в цей день, тому зміна ставки
// посеред періоду рахується коректно. До першої ставки оренда = 0.
// generate_series по timestamp (не date), щоб не залежати від часового поясу сесії.
export async function getRent(userId, from, to) {
  const rows = await db.execute(sql`
    select coalesce(sum(r.daily_amount), 0)::text as rent
    from generate_series(${from}::timestamp, ${to}::timestamp, interval '1 day') as g(d)
    cross join lateral (
      select daily_amount, weekdays from rent_rates
      where user_id = ${userId} and valid_from <= g.d::date
      order by valid_from desc
      limit 1
    ) r
    where ((r.weekdays::int >> (extract(isodow from g.d)::int - 1)) & 1) = 1
      and not exists (
        select 1 from rent_days_off o
        where o.user_id = ${userId} and o.date = g.d::date
      )
  `);
  return BigInt(rows[0].rent);
}

// Позначити дні [from, to] вихідними (повторне додавання безпечне)
export async function addDaysOff(userId, from, to) {
  await db.execute(sql`
    insert into rent_days_off (user_id, date)
        select ${userId}::int, d::date
    from generate_series(${from}::timestamp, ${to}::timestamp, interval '1 day') as g(d)
    on conflict do nothing
  `);
  console.log(`[rent] Додано вихідні: user=${userId}, ${from}..${to}`);
}

export async function removeDaysOff(userId, from, to) {
  await db
    .delete(rentDaysOff)
    .where(
      and(
        eq(rentDaysOff.userId, userId),
        gte(rentDaysOff.date, from),
        lte(rentDaysOff.date, to),
      ),
    );
  console.log(`[rent] Прибрано вихідні: user=${userId}, ${from}..${to}`);
}
