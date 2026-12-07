import { Bot } from "grammy";
import { config } from "./config.js";
import { i18n } from "./i18n.js";
import { userMiddleware } from "./middleware/user.js";
import { onboarding } from "./handlers/start.js";
import { conversations, createConversation } from "@grammyjs/conversations";
import { cashConversation } from "./conversations/cash.js";
import { menu } from "./handlers/menu.js";

export function createBot() {
  const bot = new Bot(config.BOT_TOKEN);

  // Користувач має завантажитись до i18n: мова береться з ctx.user
  bot.use(userMiddleware);
  bot.use(i18n);
  // порядок: userMiddleware -> i18n -> conversations
  bot.use(conversations());
  bot.use(
    createConversation(cashConversation, {
      id: "cash",
      // ctx внутри диалога собирается заново, поэтому нужны те же плагины
      plugins: [userMiddleware, i18n],
    }),
  );
  bot.use(menu);
bot.use(onboarding);
  bot.use(onboarding);
  // Temporary smoke-test handler, replaced by onboarding in step 2
  // bot.command("start", (ctx) => ctx.reply(ctx.t("ping")));

  bot.catch((err) => console.error("Bot error:", err.error));
  return bot;
}
