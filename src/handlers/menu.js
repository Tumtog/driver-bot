import { Composer } from "grammy";
import { hears } from "@grammyjs/i18n";

export const menu = new Composer();

// Кнопка "💰 Каса" запускає діалог внесення каси
menu.filter(hears("menu-cash"), (ctx) => ctx.conversation.enter("cash"));