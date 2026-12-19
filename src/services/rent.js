// Оренда за період [from, to] включно, копійки (bigint).
// onlyMileageDays = true: рахуємо лише дні, за які є запис у daily_mileage
// (потрібно для метрик "за км"). Для кожного дня береться ставка, що діяла
// саме в цей день. До першої ставки оренда = 0.
// generate_series по timestamp (не date), щоб не залежати від часового поясу сесії.
export async function getRent(userId, from, to, onlyMileageDays = false) {
  // Додатковий фільтр підставляється фрагментом, щоб не дублювати запит
  const mileageFilter = onlyMileageDays
    ? sql`and exists (
        select 1 from daily_mileage m
        where m.user_id = ${userId} and m.date = g.d::date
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