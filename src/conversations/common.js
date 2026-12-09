import { InlineKeyboard } from "grammy";
import { parseDateInput } from "../services/dates.js";
import { isAllowedRentDate, MAX_FUTURE_DAYS, MAX_PAST_DAYS } from "../services/rent.js";

export const MENU_KEYS = [
  "menu-cash",
  "menu-expenses",
  "menu-reports",
  "menu-history",
  "menu-settings",
  "menu-home",
];

// Натиснута кнопка головного меню під час діалогу = вихід з діалогу
export const isMenuText = (ctx, text) => MENU_KEYS.some((k) => ctx.t(k) === text);

// Спільний ввід для діалогів. prefix: "rent" | "off" (callback: <prefix>:cancel, <prefix>:quick)
export function createInput(conversation, ctx, prefix, today) {
  const t = (key, vars) => ctx.t(key, vars);
  const cancelKb = new InlineKeyboard().text(t("btn-cancel"), `${prefix}:cancel`);

  // Чекає текст, "швидку" кнопку або "Скасувати"
  async function waitInput() {
    while (true) {
      const c = await conversation.wait();
      const data = c.callbackQuery?.data;
      if (data === `${prefix}:cancel`) {
        await c.answerCallbackQuery();
        return { cancelled: true };
      }
      if (data === `${prefix}:quick`) {
        await c.answerCallbackQuery();
        return { quick: true };
      }
      const text = c.message?.text;
      if (!text) continue;
      if (isMenuText(ctx, text)) return { cancelled: true };
      return { text };
    }
  }

  // Повертає YYYY-MM-DD або null, якщо скасовано
  async function askDate(prompt, quickLabel, quickIso) {
    await ctx.reply(prompt, {
      reply_markup: new InlineKeyboard()
        .text(quickLabel, `${prefix}:quick`)
        .row()
        .text(t("btn-cancel"), `${prefix}:cancel`),
    });
    while (true) {
      const input = await waitInput();
      if (input.cancelled) return null;
      if (input.quick) return quickIso;
      const iso = input.text ? parseDateInput(input.text) : null;
      if (iso && isAllowedRentDate(iso, today)) return iso;
      await ctx.reply(
        iso
          ? t("rent-date-out-of-range", { ahead: MAX_FUTURE_DAYS, back: MAX_PAST_DAYS })
          : t("rent-bad-date"),
        { reply_markup: cancelKb },
      );
    }
  }

  return { cancelKb, waitInput, askDate };
}