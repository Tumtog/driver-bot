import { Bot } from "grammy";
import { config } from "./config.js";
import { i18n } from "./i18n.js";
import { userMiddleware } from "./middleware/user.js";
import { onboarding } from "./handlers/start.js";
// import { menu } from "./handlers/menu.js";
import { conversations, createConversation } from "@grammyjs/conversations";
import { cashConversation } from "./conversations/cash.js";
import { expenseConversation } from "./conversations/expense.js";
import { rentConversation } from "./conversations/rent.js";
import { daysOffConversation } from "./conversations/daysoff.js";
import { settingsComposer } from "./handlers/settings.js";
import { menuComposer } from "./handlers/menu.js";
import { historyComposer } from "./handlers/history.js";
import { historyDateConversation } from "./conversations/history-date.js";

export function createBot() {
  const bot = new Bot(config.BOT_TOKEN);

  // Користувач має завантажитись до i18n: мова береться з ctx.user
  // Порядок: userMiddleware -> i18n -> conversations -> handlers
  bot.use(userMiddleware);
  bot.use(i18n);
  bot.use(conversations());
  bot.use(
    createConversation(cashConversation, {
      id: "cash",
      // ctx усередині діалогу збирається заново, тому потрібні ті самі плагіни
      plugins: [userMiddleware, i18n],
    }),
  );
  bot.use(
    createConversation(expenseConversation, {
      id: "expense",
      plugins: [userMiddleware, i18n],
    }),
  );
  bot.use(
    createConversation(rentConversation, {
      id: "rent",
      plugins: [userMiddleware, i18n],
    }),
  );
  bot.use(
    createConversation(daysOffConversation, {
      id: "daysoff",
      plugins: [userMiddleware, i18n],
    }),
  );
  bot.use(
  createConversation(historyDateConversation, {
    id: "histDate",
    plugins: [userMiddleware, i18n],
  }),
);
  bot.use(onboarding);
  bot.use(menuComposer);
  bot.use(settingsComposer);
  bot.use(historyComposer);

  // Страховка: старі/невідомі inline-кнопки не мають "висіти" зі спінером
  bot.on("callback_query:data", async (ctx) => {
    console.log(`[bot] Необроблений callback: ${ctx.callbackQuery.data}`);
    await ctx.answerCallbackQuery();
  });
  bot.catch((err) => console.error("Bot error:", err.error));
  return bot;
}
