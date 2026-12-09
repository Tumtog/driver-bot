import { InlineKeyboard } from "grammy";
import { todayLocal, formatFull, daysBetween } from "../services/dates.js";
import { addDaysOff, removeDaysOff, MAX_OFF_RANGE } from "../services/rent.js";
import { createInput } from "./common.js";

export async function daysOffConversation(conversation, ctx) {
  const t = (key, vars) => ctx.t(key, vars);
  const { id: userId, tz } = ctx.user;
  // Вхідний callback: "rent:off:add" | "rent:off:remove"
  const mode = ctx.callbackQuery?.data === "rent:off:remove" ? "remove" : "add";

  const today = todayLocal(tz, new Date(await conversation.now()));
  const { cancelKb, askDate } = createInput(conversation, ctx, "off", today);
  const cancel = async () => {
    await ctx.reply(t("cash-cancelled"));
  };

  // 1. Початок діапазону
  const from = await askDate(t("off-ask-from"), t("rent-date-today", { date: formatFull(today) }), today);
  if (!from) return cancel();

  // 2. Кінець діапазону (кнопка "лише цей день" = та сама дата)
  let to;
  while (true) {
    to = await askDate(t("off-ask-to"), t("off-btn-one-day"), from);
    if (!to) return cancel();
    const len = daysBetween(from, to) + 1;
    if (len >= 1 && len <= MAX_OFF_RANGE) break;
    await ctx.reply(t("off-bad-range", { max: MAX_OFF_RANGE }), { reply_markup: cancelKb });
  }

  // 3. Підтвердження
  await ctx.reply(t(`off-confirm-${mode}`, { from: formatFull(from), to: formatFull(to) }), {
    reply_markup: new InlineKeyboard()
      .text(t("btn-save"), "off:save")
      .text(t("btn-cancel"), "off:cancel"),
  });
  const confirm = await conversation.waitForCallbackQuery(/^off:(save|cancel)$/, {
    otherwise: (c) => c.reply(t("cash-use-buttons")),
  });
  await confirm.answerCallbackQuery();
  if (confirm.callbackQuery.data === "off:cancel") return cancel();

  // 4. Збереження
  await conversation.external(() =>
    mode === "add" ? addDaysOff(userId, from, to) : removeDaysOff(userId, from, to),
  );
  await ctx.reply(t(`off-saved-${mode}`));
}