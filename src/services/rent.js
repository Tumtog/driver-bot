import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { rentRates, rentDaysOff } from "../db/schema.js";
import { daysBetween } from "./dates.js";

// Маска оплачуваних днів: біт 0 = Пн ... біт 6 = Нд, 127 = усі
export const ALL_DAYS = 127;

// Межі дати початку дії ставки: скільки днів уперед і назад дозволено
export const MAX_FUTURE_DAYS = 60;
export const MAX_PAST_DAYS = 365;
// Максимальна довжина періоду вихідних за один раз, дн.
export const MAX_OFF_RANGE = 60;

// Дата початку ставки має бути в дозволеному вікні відносно сьогодні
export function isAllowedRentDate(iso, today) {
  const diff = daysBetween(today, iso);
  return diff <= MAX_FUTURE_DAYS && diff >= -MAX_PAST_DAYS;
}

// Маска -> "щодня" або "Пн, Ср, Пт" (t = ctx.t)
export function formatWeekdays(t, weekdays) {
  if (weekdays === ALL_DAYS) return t("rent-days-all");
  const names = [];
  for (let i = 0; i < 7; i++) {
    if (weekdays & (1 << i)) names.push(t(`wd-${i}`));
  }
  return names.join(", ");
}

// Чи вказував користувач хоча б одну ставку (навіть 0 = "своє авто")
export async function hasRentRate(userId) {
  const [row] = await db
    .select({ validFrom: rentRates.validFrom })
    .from(rentRates)
    .where(eq(rentRates.userId, userId))
    .limit(1);
  return Boolean(row);
}

// Ставка, що діє на дату; null, якщо ще не вказана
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

// Нова ставка з дати validFrom; повторне збереження тієї ж дати замінює ставку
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
    `[rent] Ставку збережено: user=${userId}, з ${validFrom}, weekdays=${weekdays}`,
  );
}

// Додає вихідні (оренда не нараховується) за період [from, to] включно
export async function addDaysOff(userId, from, to) {
  await db.execute(sql`
    insert into rent_days_off (user_id, date)
    select ${userId}::int, d::date
    from generate_series(${from}::timestamp, ${to}::timestamp, interval '1 day') as g(d)
    on conflict do nothing
  `);
  console.log(`[rent] Вихідні додано: user=${userId}, ${from}..${to}`);
}

// Прибирає вихідні за період [from, to] включно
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
  console.log(`[rent] Вихідні прибрано: user=${userId}, ${from}..${to}`);
}

// Оренда за період [from, to] включно, копійки (bigint).
// onlyMileageDays = true: рахуємо лише дні, за які є запис у daily_mileage
// (потрібно для метрик "за км"). Для кожного дня береться ставка, що діяла
// саме в цей день. До першої ставки оренда = 0.
// generate_series по timestamp (не date), щоб не залежати від часового поясу сесії.
export async function getRent(userId, from, to, onlyMileageDays = false) {
  // Дні з пробігом і з касою: лише вони потрапляють у метрики "за км"
  const mileageFilter = onlyMileageDays
    ? sql`and exists (
        select 1 from daily_mileage m
        where m.user_id = ${userId} and m.date = g.d::date
      )
      and exists (
        select 1 from income_entries i
        where i.user_id = ${userId} and i.date = g.d::date and i.deleted_at is null
      )`
    : sql``;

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
      ${mileageFilter}
  `);
  return BigInt(rows[0].rent);
}
