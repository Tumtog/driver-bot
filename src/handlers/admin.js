import { Composer, InlineKeyboard } from "grammy";
import { config } from "../config.js";
import { isPro } from "../middleware/plan.js";
import { getStats, listRecentUsers, findByTelegramId, grantPro, revokePro } from "../services/admin.js";
import { todayLocal, formatFull } from "../services/dates.js";

export const adminComposer = new Composer();

// Усе нижче доступне лише адміну
const admin = adminComposer.filter((ctx) => ctx.from?.id === config.ADMIN_TELEGRAM_ID);

async function renderHome(t) {
  const stats = await getStats();
  const kb = new InlineKeyboard();
  for (const u of await listRecentUsers()) {
    kb.text(`${isPro(u) ? "⭐ " : ""}${u.telegramId}`, `adm:user:${u.telegramId}`).row();
  }
  return { text: t("adm-home", { total: String(stats.total), pro: String(stats.pro) }), kb };
}

async function renderUser(t, tz, telegramId) {
  const user = await findByTelegramId(telegramId);
  const kb = new InlineKeyboard();
  if (!user) return { text: t("adm-not-found"), kb: kb.text(t("adm-back"), "adm:home") };

  const active = isPro(user);
  const text = active
    ? t("adm-user-pro", {
        id: String(telegramId),
        date: formatFull(todayLocal(tz, new Date(user.proUntil))),
      })
    : t("adm-user-free", { id: String(telegramId) });

  for (const days of [7, 30, 365]) {
    kb.text(t("adm-grant", { days: String(days) }), `adm:grant:${telegramId}:${days}`);
  }
  kb.row();
  if (active) kb.text(t("adm-revoke"), `adm:ask:${telegramId}`).row();
  kb.text(t("adm-back"), "adm:home");
  return { text, kb };
}

const edit = (ctx, { text, kb }) => ctx.editMessageText(text, { reply_markup: kb });

// /admin або /admin <telegram_id>
admin.command("admin", async (ctx) => {
  const id = ctx.match.trim();
  const view = /^\d{1,15}$/.test(id)
    ? await renderUser(ctx.t, ctx.user.tz, Number(id))
    : await renderHome(ctx.t);
  await ctx.reply(view.text, { reply_markup: view.kb });
});

admin.callbackQuery("adm:home", async (ctx) => {
  await ctx.answerCallbackQuery();
  // Повторне натискання не змінює текст, і Telegram повертає помилку
  await edit(ctx, await renderHome(ctx.t)).catch((err) => {
    if (!err.description?.includes("message is not modified")) throw err;
  });
});

admin.callbackQuery(/^adm:user:(\d{1,15})$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  await edit(ctx, await renderUser(ctx.t, ctx.user.tz, Number(ctx.match[1])));
});

admin.callbackQuery(/^adm:grant:(\d{1,15}):(7|30|365)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const id = Number(ctx.match[1]);
  await grantPro(id, Number(ctx.match[2]));
  await edit(ctx, await renderUser(ctx.t, ctx.user.tz, id));
});

// Скасування PRO тільки після підтвердження
admin.callbackQuery(/^adm:ask:(\d{1,15})$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const id = ctx.match[1];
  await edit(ctx, {
    text: ctx.t("adm-revoke-ask", { id }),
    kb: new InlineKeyboard()
      .text(ctx.t("adm-revoke"), `adm:revoke:${id}`)
      .text(ctx.t("btn-cancel"), `adm:user:${id}`),
  });
});

admin.callbackQuery(/^adm:revoke:(\d{1,15})$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const id = Number(ctx.match[1]);
  await revokePro(id);
  await edit(ctx, await renderUser(ctx.t, ctx.user.tz, id));
});