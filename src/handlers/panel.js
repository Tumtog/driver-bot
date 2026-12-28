import { InlineKeyboard } from "grammy";
import { getDaySummary } from "../services/finance.js";
import { hasRentRate } from "../services/rent.js";
import { todayLocal, formatShort } from "../services/dates.js";
import { formatUah } from "../services/money.js";

// Повертає тільки серіалізовані дані (рядки/boolean): безпечно для conversation.external
export async function renderDayPanel(t, userId, date, tz) {
  const s = await getDaySummary(userId, date);
  const isToday = date === todayLocal(tz);

  const lines = [
    t(isToday ? "panel-title-today" : "panel-title-date", {
      date: formatShort(date),
    }),
    "",
    t("panel-revenue", { amount: formatUah(s.revenue) }),
  ];

  // Рядки витрат показуємо лише ненульові (аренда прихована для "власного авто")
  const expenses = [];
  if (s.rent > 0n)
    expenses.push(t("panel-rent", { amount: formatUah(s.rent) }));
  if (s.fuel > 0n)
    expenses.push(t("panel-fuel", { amount: formatUah(s.fuel) }));
  if (s.other > 0n)
    expenses.push(t("panel-other", { amount: formatUah(s.other) }));
  if (expenses.length) lines.push("", t("panel-expenses"), ...expenses);

  lines.push("", t("panel-net", { amount: formatUah(s.net) }));

  if (s.km) {
    lines.push("", t("panel-km", { km: String(s.km) }));
    // Показники за 1 км лише коли за день є й каса
    if (s.perKm) {
      lines.push(
        t("panel-rev-km", { amount: formatUah(s.perKm.revenue) }),
        t("panel-net-km", { amount: formatUah(s.perKm.net) }),
      );
    }
  }

  const needRent = !(await hasRentRate(userId));
  if (needRent) lines.push("", t("panel-rent-hint"));

  return { text: lines.join("\n"), needRent };
}

// Параметри для ctx.reply
export function panelExtra(t, panel) {
  return {
    parse_mode: "HTML",
    reply_markup: panel.needRent
      ? new InlineKeyboard().text(t("btn-set-rent"), "rent:start")
      : undefined,
  };
}

// Для звичайних хендлерів (поза діалогом)
export async function replyDayPanel(ctx, date) {
  const panel = await renderDayPanel(ctx.t, ctx.user.id, date, ctx.user.tz);
  await ctx.reply(panel.text, panelExtra(ctx.t, panel));
}
