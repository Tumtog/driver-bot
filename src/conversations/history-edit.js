import { InlineKeyboard } from "grammy";
import { getCash, saveCashDay } from "../services/cash.js";
import { getMileage, saveMileage, deleteMileage } from "../services/mileage.js";
import { getExpense, updateExpense } from "../services/expenses.js";
import { todayLocal } from "../services/dates.js";
import { parseKopecks, parseKm } from "../services/money.js";
import { renderHistoryDay, historyDayExtra, canAddOn } from "../handlers/history.js";

const CATEGORIES = ["wash", "repair", "parking", "food", "misc"];
const NOTE_MAX = 200;

// field: cash | km (key = дата) або amount | cat | note (key = id витрати)
export async function historyEditConversation(conversation, ctx, { field, key }) {
  const t = (k, vars) => ctx.t(k, vars);
  const { id: userId, tz } = ctx.user;
  const today = todayLocal(tz, new Date(await conversation.now()));
  const byDate = field === "cash" || field === "km";

  // Перевіряємо власника та право на додавання ще раз перед введенням
  const date = await conversation.external(async () => {
    if (!byDate) return (await getExpense(userId, Number(key)))?.date ?? null;
    const value = field === "cash" ? await getCash(userId, key) : await getMileage(userId, key);
    return value !== null || canAddOn(key, today) ? key : null;
  });
  if (!date) {
    await ctx.reply(t("hist-not-found"));
    return;
  }

  const kb = new InlineKeyboard();
  if (field === "cat") {
    CATEGORIES.forEach((code, i) => {
      kb.text(t(`exp-cat-${code}`), `he:c:${code}`);
      if (i % 2 === 1) kb.row();
    });
    kb.row();
  }
  if (field === "note") kb.text(t("hist-note-clear"), "he:clear");
  kb.text(t("btn-cancel"), "he:cancel");

  const prompts = {
    cash: "cash-ask-amount",
    km: "cash-ask-mileage",
    amount: "exp-ask-amount-other",
    cat: "exp-pick-category",
    note: "exp-ask-note",
  };
  await ctx.reply(t(prompts[field]), { reply_markup: kb });

  let value;
  while (true) {
    const c = await conversation.wait();
    const data = c.callbackQuery?.data;
    if (data) await c.answerCallbackQuery();
    if (data === "he:cancel") {
      await c.reply(t("cash-cancelled"));
      return;
    }
    if (field === "note" && data === "he:clear") {
      value = null;
      break;
    }
    if (field === "cat") {
      const code = data?.replace("he:c:", "");
      if (CATEGORIES.includes(code)) {
        value = code;
        break;
      }
      await c.reply(t("cash-use-buttons"));
      continue;
    }
    const text = c.message?.text?.trim();
    if (!text) continue;
    if (field === "note") value = text.slice(0, NOTE_MAX);
    else value = field === "km" ? parseKm(text) : parseKopecks(text);
    if (value !== null) break;
    await c.reply(t(field === "km" ? "cash-bad-mileage" : "cash-bad-amount"), { reply_markup: kb });
  }

  await conversation.external(async () => {
    if (field === "cash") await saveCashDay({ userId, date, amount: value });
    else if (field === "km") {
      if (value === 0) await deleteMileage(userId, date);
      else await saveMileage(userId, date, value);
    } else {
      const column = { amount: "amount", cat: "category", note: "note" }[field];
      await updateExpense(userId, Number(key), { [column]: value });
    }
    console.log(`[history] Збережено зміну: user=${userId}, поле=${field}, key=${key}`);
  });

  await ctx.reply(t("cash-saved"));
  const day = await conversation.external(() => renderHistoryDay(t, userId, date, tz));
  await ctx.reply(day.text, historyDayExtra(t, day, date));
}
