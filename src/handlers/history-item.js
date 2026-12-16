import { Composer, InlineKeyboard } from "grammy";
import { getCash, deleteCash } from "../services/cash.js";
import { getMileage, deleteMileage } from "../services/mileage.js";
import { getExpense, deleteExpense } from "../services/expenses.js";
import { todayLocal, formatFull } from "../services/dates.js";
import { formatUah } from "../services/money.js";
import { renderHistoryDay, historyDayExtra, expenseLabel, canAddOn } from "./history.js";

export const historyItemComposer = new Composer();

// type: cash | km (key = дата) або exp (key = id). null = запису вже немає
async function loadItem(t, userId, type, key) {
  if (type === "exp") {
    const e = await getExpense(userId, Number(key));
    if (!e) return null;
    const lines = [
      t("hist-item-expense", {
        label: expenseLabel(t, e),
        date: formatFull(e.date),
        amount: formatUah(e.amount),
      }),
    ];
    if (e.note) lines.push(t("exp-confirm-note", { note: e.note }));
    return { date: e.date, kind: e.kind, text: lines.join("\n") };
  }

  const value = type === "cash" ? await getCash(userId, key) : await getMileage(userId, key);
  if (value === null) return { date: key, text: null };
  const text =
    type === "cash"
      ? t("cash-confirm", { date: formatFull(key), amount: formatUah(value) })
      : t("hist-item-km", { date: formatFull(key), km: String(value) });
  return { date: key, text };
}

const ITEM = /^hist:(item|del|delyes):(cash|km|exp):(\d{4}-\d{2}-\d{2}|\d{1,9})$/;

historyItemComposer.callbackQuery(ITEM, async (ctx) => {
  const [, action, type, key] = ctx.match;
  const { id: userId, tz } = ctx.user;
  const t = ctx.t;
  // Ключ має відповідати типу: id для витрати, дата для решти
  if (key.includes("-") === (type === "exp")) return ctx.answerCallbackQuery();
  await ctx.answerCallbackQuery();

  const item = await loadItem(t, userId, type, key);
  if (!item) return ctx.reply(t("hist-not-found"));

  // Запису за дату ще немає: одразу вводимо нове значення, якщо це дозволено
  if (item.text === null) {
    if (action === "item" && canAddOn(item.date, todayLocal(tz))) {
      return ctx.conversation.enter("histEdit", { field: type, key });
    }
    return ctx.reply(t("hist-not-found"));
  }

  if (action === "item") {
    const kb = new InlineKeyboard();
    if (type === "exp") {
      kb.text(t("hist-edit-amount"), `hist:edit:amount:${key}`);
      if (item.kind === "other") kb.text(t("hist-edit-cat"), `hist:edit:cat:${key}`);
      kb.row().text(t("hist-edit-note"), `hist:edit:note:${key}`).row();
    } else {
      kb.text(t("hist-edit"), `hist:edit:${type}:${key}`);
    }
    kb.text(t("hist-delete"), `hist:del:${type}:${key}`)
      .row()
      .text(t("hist-back-day"), `hist:day:${item.date}`);
    return ctx.editMessageText(item.text, { reply_markup: kb });
  }

  if (action === "del") {
    const kb = new InlineKeyboard()
      .text(t("hist-delete-yes"), `hist:delyes:${type}:${key}`)
      .text(t("btn-cancel"), `hist:item:${type}:${key}`);
    return ctx.editMessageText(`${item.text}\n\n${t("hist-delete-ask")}`, { reply_markup: kb });
  }

  if (type === "cash") await deleteCash(userId, key);
  else if (type === "km") await deleteMileage(userId, key);
  else await deleteExpense(userId, Number(key));
  console.log(`[history] Видалено: user=${userId}, type=${type}, key=${key}`);

  const day = await renderHistoryDay(t, userId, item.date, tz);
  await ctx.editMessageText(day.text, historyDayExtra(t, day, item.date));
});

historyItemComposer.callbackQuery(
  /^hist:edit:(cash|km|amount|cat|note):(\d{4}-\d{2}-\d{2}|\d{1,9})$/,
  async (ctx) => {
    await ctx.answerCallbackQuery();
    const [, field, key] = ctx.match;
    await ctx.conversation.enter("histEdit", { field, key });
  },
);
