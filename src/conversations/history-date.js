import { InlineKeyboard } from "grammy";
import { todayLocal, parseDateInput } from "../services/dates.js";
import { renderHistoryDay, historyDayExtra } from "../handlers/history.js";
import { isMenuText } from "./common.js";

export async function historyDateConversation(conversation, ctx) {
  const t = (key, vars) => ctx.t(key, vars);
  const { id: userId, tz } = ctx.user;
  const today = todayLocal(tz, new Date(await conversation.now()));
  const cancelKb = new InlineKeyboard().text(t("btn-cancel"), "histdate:cancel");

  await ctx.reply(t("hist-ask-date"), { reply_markup: cancelKb });

  let date;
  while (true) {
    const c = await conversation.wait();
    const data = c.callbackQuery?.data;
    if (data === "histdate:cancel") {
      await c.answerCallbackQuery();
      await c.reply(t("cash-cancelled"));
      return;
    }
    const text = c.message?.text;
    // Інша кнопка або меню: виходимо й передаємо оновлення далі
    if (data || (text && isMenuText(ctx, text))) {
      await conversation.halt({ next: true });
    }
    if (!text) continue;

    const iso = parseDateInput(text);
    // Майбутніх дат в історії немає
    if (iso && iso <= today) {
      date = iso;
      break;
    }
    await ctx.reply(t(iso ? "hist-future-date" : "rent-bad-date"), {
      reply_markup: cancelKb,
    });
  }

  const day = await conversation.external(() => renderHistoryDay(t, userId, date, tz));
  await ctx.reply(day.text, historyDayExtra(t, day, date));
}
