import { Bot } from "grammy";
import { config } from "./config.js";
import { i18n } from "./i18n.js";
import { userMiddleware } from "./middleware/user.js";
import { onboarding } from "./handlers/start.js";

export function createBot() {
  const bot = new Bot(config.BOT_TOKEN);

    // Користувач має завантажитись до i18n: мова береться з ctx.user
  bot.use(userMiddleware);
  bot.use(i18n);
  bot.use(onboarding);
  // Temporary smoke-test handler, replaced by onboarding in step 2
  bot.command("start", (ctx) => ctx.reply(ctx.t("ping")));

  bot.catch((err) => console.error("Bot error:", err.error));
  return bot;
}
