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
import { historyItemComposer } from "./handlers/history-item.js";
import { historyEditConversation } from "./conversations/history-edit.js";
import { isMenuText } from "./conversations/common.js";
import { conversationStorage } from "./services/conversation-storage.js";
import { sequentialize } from "@grammyjs/runner";
import { reportsComposer } from "./handlers/reports.js";
import { redact } from "./services/redact.js";
import { adminComposer } from "./handlers/admin.js";

export function createBot() {
  const bot = new Bot(config.BOT_TOKEN);
  // Апдейти одного чату обробляються по черзі: без гонок у діалогах і дублів збереження
  bot.use(sequentialize((ctx) => ctx.chatId?.toString()));
  // Користувач має завантажитись до i18n: мова береться з ctx.user
  // Порядок: userMiddleware -> i18n -> conversations -> handlers
  bot.use(userMiddleware);
  bot.use(i18n);
  // Стан діалогів у Postgres: після деплою діалог продовжується з того ж кроку
  bot.use(
    conversations({
      storage: {
        type: "key",
        // Підвищуйте версію, коли міняєте кроки діалогів: старий стан буде відкинуто
        version: 1,
        prefix: "convo:",
        adapter: conversationStorage,
      },
    }),
  );
  // Кнопка меню, історії або звітів закриває відкритий діалог і виконується одразу
  bot.use(async (ctx, next) => {
    const text = ctx.message?.text;
    const data = ctx.callbackQuery?.data;
    // Кнопки самих діалогів не починаються з "hist:" та "rep:"
    const isOutsideDialog =
      data?.startsWith("hist:") ||
      data?.startsWith("rep:") ||
      data?.startsWith("adm:") ||
      text?.startsWith("/admin");
    return next();
  });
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
  bot.use(
    createConversation(historyEditConversation, {
      id: "histEdit",
      plugins: [userMiddleware, i18n],
    }),
  );
  bot.use(onboarding);
  bot.use(adminComposer);
  bot.use(menuComposer);
  bot.use(settingsComposer);
  bot.use(historyComposer);
  bot.use(historyItemComposer);
  bot.use(reportsComposer);
  // Кнопка "Скасувати" зі старого діалогу, який уже закрито (меню, звіти, історія):
  // не показуємо помилку, а тихо прибираємо кнопки
  bot.callbackQuery(/^(cash|exp|rent|off|histdate|he):cancel$/, async (ctx) => {
    console.log(
      `[bot] Скасування закритого діалогу: ${ctx.callbackQuery.data}`,
    );
    await ctx.answerCallbackQuery({ text: ctx.t("cash-cancelled") });
    await ctx.editMessageReplyMarkup().catch(() => {});
  });
  // Страховка: старі/невідомі inline-кнопки не мають "висіти" зі спінером
  bot.on("callback_query:data", async (ctx) => {
    console.log(`[bot] Необроблений callback: ${ctx.callbackQuery.data}`);
    await ctx.answerCallbackQuery({
      text: ctx.t("btn-expired"),
      show_alert: true,
    });
  });
  bot.catch((err) => console.error("[bot] Помилка:", redact(err.error)));
  return bot;
}
