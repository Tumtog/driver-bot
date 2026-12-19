import { eq } from "drizzle-orm";
import { Composer } from "grammy";
import { db } from "../db/client.js";
import { users } from "../db/schema.js";
import { i18n } from "../i18n.js";
import { languageKeyboard } from "../keyboards/language.js";
import { mainMenu } from "../keyboards/main.js";

export const onboarding = new Composer();

// Вибір мови: і при першому запуску, і зі "Налаштувань"
onboarding.callbackQuery(/^lang:(uk|ru)$/, async (ctx) => {
  const lang = ctx.match[1];
  const hadLang = Boolean(ctx.user.lang);
  await db.update(users).set({ lang }).where(eq(users.id, ctx.user.id));
  ctx.user.lang = lang;
  await ctx.i18n.useLocale(lang);
  console.log(
    `[lang] Мову змінено: user=${ctx.user.id}, lang=${lang}, перший вибір=${!hadLang}`,
  );

  await ctx.answerCallbackQuery();
  await ctx.deleteMessage().catch(() => {});
  // Головне меню надсилаємо знову: підписи кнопок залежать від мови
  await ctx.reply(ctx.t(hadLang ? "lang-changed" : "welcome"), {
    reply_markup: mainMenu(ctx),
  });
});

// Поки мову не обрано, показуємо тільки вибір мови (двома мовами одразу)
onboarding.use(async (ctx, next) => {
  if (!ctx.user || ctx.user.lang) return next();

  const text = `${i18n.t("uk", "choose-language")}\n${i18n.t("ru", "choose-language")}`;
  await ctx.reply(text, { reply_markup: languageKeyboard() });
});

onboarding.command("start", (ctx) =>
  ctx.reply(ctx.t("welcome"), { reply_markup: mainMenu(ctx) }),
);
