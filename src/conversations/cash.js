import { InlineKeyboard } from "grammy";
import { todayLocal, shiftDate, formatShort } from "../services/dates.js";
import { parseKopecks, parseKm, formatUah } from "../services/money.js";
import { getCash, saveCashDay } from "../services/cash.js";
import { getMileage } from "../services/mileage.js";

// const MENU_KEYS = ["menu-cash", "menu-expenses", "menu-reports", "menu-history", "menu-settings"];

// Натиснута кнопка головного меню під час діалогу = вихід з діалогу
// const isMenuText = (ctx, text) => MENU_KEYS.some((k) => ctx.t(k) === text);

export async function cashConversation(conversation, ctx) {
  const t = (key, vars) => ctx.t(key, vars);
  const { id: userId, tz } = ctx.user;

  const cancelKb = new InlineKeyboard().text(t("btn-cancel"), "cash:cancel");
  const skipKb = new InlineKeyboard()
    .text(t("btn-skip"), "cash:skip")
    .text(t("btn-cancel"), "cash:cancel");

  // Чекає текст, "Пропустити" або "Скасувати"
  async function waitInput() {
    while (true) {
      const c = await conversation.wait();
      const data = c.callbackQuery?.data;
      if (data === "cash:cancel") {
        await c.answerCallbackQuery();
        return { cancelled: true };
      }
      if (data === "cash:skip") {
        await c.answerCallbackQuery();
        return { skipped: true };
      }
      const text = c.message?.text;
      if (!text) continue;
      if (isMenuText(ctx, text)) return { cancelled: true };
      return { text };
    }
  }

  const cancel = async () => {
    await ctx.reply(t("cash-cancelled"));
  };

  // 1. Дата (FREE: сьогодні / вчора). Час фіксуємо через conversation.now() для детермінізму replay
  const now = new Date(await conversation.now());
  const today = todayLocal(tz, now);
  const dates = { today, yesterday: shiftDate(today, -1) };

  await ctx.reply(t("cash-pick-date"), {
    reply_markup: new InlineKeyboard()
      .text(
        t("cash-date-today", { date: formatShort(dates.today) }),
        "cash:d:today",
      )
      .text(
        t("cash-date-yesterday", { date: formatShort(dates.yesterday) }),
        "cash:d:yesterday",
      )
      .row()
      .text(t("btn-cancel"), "cash:cancel"),
  });
  const pick = await conversation.waitForCallbackQuery(
    /^cash:(d:(today|yesterday)|cancel)$/,
    {
      otherwise: (c) => c.reply(t("cash-use-buttons")),
    },
  );
  await pick.answerCallbackQuery();
  if (pick.callbackQuery.data === "cash:cancel") return cancel();
  const date = dates[pick.callbackQuery.data.split(":")[2]];

  // 2. Сума. Значення з external зберігаємо рядками (bigint не серіалізується)
  const existingAmount = await conversation.external(async () => {
    const a = await getCash(userId, date);
    return a === null ? null : a.toString();
  });
  await ctx.reply(
    existingAmount
      ? t("cash-ask-amount-existing", {
          current: formatUah(BigInt(existingAmount)),
        })
      : t("cash-ask-amount"),
    { reply_markup: cancelKb },
  );

  let amount;
  while (true) {
    const input = await waitInput();
    if (input.cancelled) return cancel();
    if (input.text) {
      amount = parseKopecks(input.text);
      if (amount !== null) break;
    }
    await ctx.reply(t("cash-bad-amount"), { reply_markup: cancelKb });
  }

  // 3. Пробіг (необов'язково).
  // km: null = не чіпати, 0 = прибрати, >0 = записати
  const existingKm = await conversation.external(() =>
    getMileage(userId, date),
  );
  await ctx.reply(
    existingKm
      ? t("cash-ask-mileage-existing", { current: String(existingKm) })
      : t("cash-ask-mileage"),
    { reply_markup: skipKb },
  );

  let km = null;
  while (true) {
    const input = await waitInput();
    if (input.cancelled) return cancel();
    if (input.skipped) break;
    if (input.text) {
      const parsed = parseKm(input.text);
      if (parsed !== null) {
        // 0 без існуючого пробігу = те саме, що "Пропустити"
        km = parsed === 0 && !existingKm ? null : parsed;
        break;
      }
    }
    await ctx.reply(t("cash-bad-mileage"), { reply_markup: skipKb });
  }

  // 4. Підтвердження
  const lines = [
    t("cash-confirm", { date: formatShort(date), amount: formatUah(amount) }),
  ];
  if (km === 0) lines.push(t("cash-confirm-km-removed"));
  else if (km !== null) lines.push(t("cash-confirm-km", { km: String(km) }));
  await ctx.reply(lines.join("\n"), {
    reply_markup: new InlineKeyboard()
      .text(t("btn-save"), "cash:save")
      .text(t("btn-cancel"), "cash:cancel"),
  });
  const confirm = await conversation.waitForCallbackQuery(
    /^cash:(save|cancel)$/,
    {
      otherwise: (c) => c.reply(t("cash-use-buttons")),
    },
  );
  await confirm.answerCallbackQuery();
  if (confirm.callbackQuery.data === "cash:cancel") return cancel();

  // 5. Збереження
  await conversation.external(() => saveCashDay({ userId, date, amount, km }));
  await ctx.reply(t("cash-saved"));
  // Панель дня за дату запису (не завжди за сьогодні)
  const panel = await conversation.external(() =>
    renderDayPanel(t, userId, date, tz),
  );
  await ctx.reply(panel.text, panelExtra(t, panel));
}
