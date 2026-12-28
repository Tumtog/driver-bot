import { Composer, InlineKeyboard } from "grammy";
import { PERIODS, periodRange, getPeriodReport } from "../services/reports.js";
import { hasRentRate } from "../services/rent.js";
import { todayLocal, formatFull } from "../services/dates.js";
import { formatUah } from "../services/money.js";

export const reportsComposer = new Composer();

const CALLBACK = new RegExp(`^rep:(${PERIODS.join("|")})$`);

// Кнопки періодів по дві в ряд; активний період позначаємо ✅
function periodKeyboard(t, active) {
  const kb = new InlineKeyboard();
  PERIODS.forEach((code, i) => {
    kb.text(`${code === active ? "✅ " : ""}${t(`rep-p-${code}`)}`, `rep:${code}`);
    if (i % 2 === 1) kb.row();
  });
  return kb;
}

// Повертає лише рядок: текст звіту
async function renderReport(t, userId, tz, code) {
  const { from, to } = periodRange(code, todayLocal(tz));
  const r = await getPeriodReport(userId, from, to);

  const lines = [
    t("rep-title", { period: t(`rep-p-${code}`) }),
    from === to
      ? t("rep-date", { date: formatFull(from) })
      : t("rep-range", { from: formatFull(from), to: formatFull(to) }),
    "",
    t("panel-revenue", { amount: formatUah(r.revenue) }),
  ];

  // Рядки витрат показуємо лише ненульові, як і в панелі дня
  const expenses = [];
  if (r.rent > 0n) expenses.push(t("panel-rent", { amount: formatUah(r.rent) }));
  if (r.fuel > 0n) expenses.push(t("panel-fuel", { amount: formatUah(r.fuel) }));
  if (r.other > 0n) expenses.push(t("panel-other", { amount: formatUah(r.other) }));
  if (expenses.length) lines.push("", t("panel-expenses"), ...expenses);

  lines.push("", t("panel-net", { amount: formatUah(r.net) }));

  // Блок "за км" лише якщо в періоді є дні з пробігом
  if (r.perKm) {
    lines.push(
      "",
      t("rep-km-total", { km: String(r.perKm.km), days: String(r.perKm.days) }),
      t("panel-rev-km", { amount: formatUah(r.perKm.revenue) }),
      t("panel-net-km", { amount: formatUah(r.perKm.net) }),
      t("rep-km-note"),
    );
  }

  // Без ставки оренди чистий результат завищений
  if (!(await hasRentRate(userId))) lines.push("", t("panel-rent-hint"));
  return lines.join("\n");
}

// Telegram кидає помилку, якщо текст не змінився (подвійне натискання)
const ignoreNotModified = (err) => {
  if (!err.description?.includes("message is not modified")) throw err;
};

// Вхід у розділ: вибір періоду
reportsComposer.filter(
  (ctx) => ctx.message?.text === ctx.t("menu-reports"),
  async (ctx) => {
    console.log(`[reports] Відкрито розділ: user=${ctx.user.id}`);
    await ctx.reply(ctx.t("rep-pick"), { reply_markup: periodKeyboard(ctx.t) });
  },
);

// Вибір періоду: редагуємо те саме повідомлення
reportsComposer.callbackQuery(CALLBACK, async (ctx) => {
  await ctx.answerCallbackQuery();
  const code = ctx.match[1];
  const { id, tz } = ctx.user;
  const text = await renderReport(ctx.t, id, tz, code);
  await ctx
    .editMessageText(text, {
      parse_mode: "HTML",
      reply_markup: periodKeyboard(ctx.t, code),
    })
    .catch(ignoreNotModified);
});