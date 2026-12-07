import { hears } from "@grammyjs/i18n";

bot.filter(hears("menu-cash"), (ctx) => ctx.conversation.enter("cash"));