import { Composer, InlineKeyboard } from "grammy";
import { getDaySummary } from "../services/finance.js";
import { listExpenses } from "../services/expenses.js";
import { getCash } from "../services/cash.js";
import { getMileage } from "../services/mileage.js";
import { todayLocal, shiftDate, formatShort, formatFull } from "../services/dates.js";
import { formatUah } from "../services/money.js";
import { renderDayPanel } from "./panel.js";

export const historyComposer = new Composer();

const PAGE_SIZE = 7;

// 0 = Пн ... 6 = Нд, як у ключах wd-*
const weekdayIndex = (iso) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;

// Сторінка з 7 днів, endDate = найновіший день на сторінці
async function renderList(t, userId, tz, endDate) {
  const today = todayLocal(tz);
  const end = endDate > today ? today : endDate;
  const start = shiftDate(end, 1 - PAGE_SIZE);
  const kb = new InlineKeyboard();

  // Послідовно, щоб не займати весь пул з'єднань
  for (let i = 0; i < PAGE_SIZE; i++) {
    const date = shiftDate(end, -i);
    const { net } = await getDaySummary(userId, date);
    kb.text(
      t("hist-day-btn", {
        wd: t(`wd-${weekdayIndex(date)}`),
        date: formatShort(date),
        net: formatUah(net),
      }),
      `hist:day:${date}`,
    ).row();
  }

  kb.text(t("hist-older"), `hist:list:${shiftDate(end, -PAGE_SIZE)}`);
  if (end < today) kb.text(t("hist-newer"), `hist:list:${shiftDate(end, PAGE_SIZE)}`);
  kb.row().text(t("hist-pick-date"), "hist:pick");

  console.log(`[history] Список днів: user=${userId}, ${start}..${end}`);
  return {
    text: t("hist-title", { from: formatFull(start), to: formatFull(end) }),
    kb,
  };
}

// Примітка вводиться користувачем, а повідомлення йде з parse_mode HTML
const escapeHtml = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export const expenseLabel = (t, e) =>
  e.kind === "fuel" ? t("exp-type-fuel") : t(`exp-cat-${e.category ?? "misc"}`);

// Нові записи на FREE: тільки за сьогодні та вчора
export const canAddOn = (date, today) => date === today || date === shiftDate(today, -1);

// Тільки рядки та boolean: безпечно для conversation.external
export async function renderHistoryDay(t, userId, date, tz) {
  const panel = await renderDayPanel(t, userId, date, tz);
  const expenses = await listExpenses(userId, date);
  const lines = [panel.text];

  if (expenses.length) {
    lines.push("", t("hist-expenses-list"));
    for (const e of expenses) {
      const label = expenseLabel(t, e);
      lines.push(t("hist-expense-row", { label, amount: formatUah(e.amount) }));
      if (e.note) lines.push(t("exp-confirm-note", { note: escapeHtml(e.note) }));
    }
  }

  const canAdd = canAddOn(date, todayLocal(tz));
  return {
    text: lines.join("\n"),
    needRent: panel.needRent,
    showCash: canAdd || (await getCash(userId, date)) !== null,
    showKm: canAdd || (await getMileage(userId, date)) !== null,
    expenses: expenses.map((e) => ({
      id: e.id,
      label: expenseLabel(t, e),
      amount: formatUah(e.amount),
    })),
  };
}

export function historyDayExtra(t, day, date) {
  const kb = new InlineKeyboard();
  if (day.showCash) kb.text(t("hist-btn-cash"), `hist:item:cash:${date}`);
  if (day.showKm) kb.text(t("hist-btn-km"), `hist:item:km:${date}`);
  kb.row();
  for (const e of day.expenses) {
    kb.text(t("hist-btn-expense", { label: e.label, amount: e.amount }), `hist:item:exp:${e.id}`).row();
  }
  if (day.needRent) kb.text(t("btn-set-rent"), "rent:start").row();
  // Повертаємось на сторінку, яка починається з цього дня
  kb.text(t("hist-back"), `hist:list:${date}`);
  return { parse_mode: "HTML", reply_markup: kb };
}

// Telegram кидає помилку, якщо текст не змінився (подвійне натискання)
const ignoreNotModified = (err) => {
  if (!err.description?.includes("message is not modified")) throw err;
};

historyComposer.filter(
  (ctx) => ctx.message?.text === ctx.t("menu-history"),
  async (ctx) => {
    const { id, tz } = ctx.user;
    const { text, kb } = await renderList(ctx.t, id, tz, todayLocal(tz));
    await ctx.reply(text, { reply_markup: kb });
  },
);

historyComposer.callbackQuery(/^hist:list:(\d{4}-\d{2}-\d{2})$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const { id, tz } = ctx.user;
  const { text, kb } = await renderList(ctx.t, id, tz, ctx.match[1]);
  await ctx.editMessageText(text, { reply_markup: kb }).catch(ignoreNotModified);
});

historyComposer.callbackQuery(/^hist:day:(\d{4}-\d{2}-\d{2})$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const { id, tz } = ctx.user;
  const date = ctx.match[1];
  const day = await renderHistoryDay(ctx.t, id, date, tz);
  await ctx
    .editMessageText(day.text, historyDayExtra(ctx.t, day, date))
    .catch(ignoreNotModified);
});

historyComposer.callbackQuery("hist:pick", async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.conversation.enter("histDate");
});