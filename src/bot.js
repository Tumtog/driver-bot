import { Bot } from "grammy";
import { config } from "./config.js";
import { i18n } from "./i18n.js";

export function createBot() {
  const bot = new Bot(config.BOT_TOKEN);

  bot.use(i18n);
  // Temporary smoke-test handler, replaced by onboarding in step 2
  bot.command("start", (ctx) => ctx.reply(ctx.t("ping")));

  bot.catch((err) => console.error("Bot error:", err.error));
  return bot;
}