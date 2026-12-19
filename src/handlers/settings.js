import { Composer, InlineKeyboard } from "grammy";
import { getRateOn, formatWeekdays } from "../services/rent.js";
import { todayLocal, formatFull } from "../services/dates.js";
import { formatUah } from "../services/money.js";
import { languageKeyboard } from "../keyboards/language.js";

export const settingsComposer = new Composer();

settingsComposer.filter(
  (ctx) => ctx.message?.text === ctx.t("menu-settings"),
  async (ctx) => {
    await ctx.reply(ctx.t("settings-title"), {
      reply_markup: new InlineKeyboard()
        .text(ctx.t("settings-rent"), "settings:rent")
        .row()
        .text(ctx.t("settings-language"), "settings:lang"),
    });
  },
);

// Екран оренди: поточна ставка + дії
settingsComposer.callbackQuery("settings:rent", async (ctx) => {
  await ctx.answerCallbackQuery();
  const t = ctx.t;
  const rate = await getRateOn(ctx.user.id, todayLocal(ctx.user.tz));

  let text;
  if (!rate) text = t("rent-screen-none");
  else if (rate.dailyAmount === 0n)
    text = t("rent-screen-own", { date: formatFull(rate.validFrom) });
  else
    text = t("rent-screen-rate", {
      amount: formatUah(rate.dailyAmount),
      days: formatWeekdays(t, rate.weekdays),
      date: formatFull(rate.validFrom),
    });

  await ctx.reply(text, {
    reply_markup: new InlineKeyboard()
      .text(t("rent-btn-change"), "rent:start")
      .row()
      .text(t("rent-btn-off-add"), "rent:off:add")
      .row()
      .text(t("rent-btn-off-remove"), "rent:off:remove"),
  });
});

// Вибір мови з налаштувань: далі спрацьовує обробник "lang:*" з handlers/start.js
settingsComposer.callbackQuery("settings:lang", async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.reply(ctx.t("choose-language"), {
    reply_markup: languageKeyboard(),
  });
});

  await ctx.reply(text, {
    reply_markup: new InlineKeyboard()
      .text(t("rent-btn-change"), "rent:start")
      .row()
      .text(t("rent-btn-off-add"), "rent:off:add")
      .row()
      .text(t("rent-btn-off-remove"), "rent:off:remove"),
  });
});

// "rent:start" приходить і з панелі дня (підказка "Вказати оренду")
settingsComposer.callbackQuery("rent:start", async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.conversation.enter("rent");
});

settingsComposer.callbackQuery(/^rent:off:(add|remove)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.conversation.enter("daysoff");
});
