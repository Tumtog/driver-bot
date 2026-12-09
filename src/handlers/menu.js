import { Composer, InlineKeyboard } from "grammy";
import { replyDayPanel } from "./panel.js";
import { todayLocal } from "../services/dates.js";
export const menuComposer = new Composer();

// Matches a reply-keyboard press by the localized button label
const isMenu = (key) => (ctx) => ctx.message?.text === ctx.t(key);

// 💰 Cash: start the cash dialog
menuComposer.filter(isMenu("menu-cash"), async (ctx) => {
  await ctx.conversation.enter("cash");
});

// 🧾 Expenses: choose the type first
menuComposer.filter(isMenu("menu-expenses"), async (ctx) => {
  await ctx.reply(ctx.t("exp-pick-type"), {
    reply_markup: new InlineKeyboard()
      .text(ctx.t("exp-type-fuel"), "exp:start:fuel")
      .text(ctx.t("exp-type-other"), "exp:start:other"),
  });
});

// Type buttons start the expense dialog (the dialog reads kind from this callback data)
menuComposer.callbackQuery(/^exp:start:(fuel|other)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.conversation.enter("expense");
});
// 🏠 Панель дня за сьогодні
menuComposer.filter(isMenu("menu-home"), async (ctx) => {
  await replyDayPanel(ctx, todayLocal(ctx.user.tz));
});
// Placeholders until steps 5-7 are implemented
for (const key of ["menu-reports", "menu-history"]) {
  menuComposer.filter(isMenu(key), async (ctx) => {
    await ctx.reply(ctx.t("menu-soon"));
  });
}
