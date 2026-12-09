import { InlineKeyboard } from "grammy";
import { todayLocal, formatFull } from "../services/dates.js";
import { parseKopecks, formatUah } from "../services/money.js";
import { saveRentRate, formatWeekdays, ALL_DAYS } from "../services/rent.js";
import { createInput } from "./common.js";

const DAYS = [0, 1, 2, 3, 4, 5, 6]; // 0 = Пн

export async function rentConversation(conversation, ctx) {
  const t = (key, vars) => ctx.t(key, vars);
  const { id: userId, tz } = ctx.user;
  const today = todayLocal(tz, new Date(await conversation.now()));
  const { cancelKb, waitInput, askDate } = createInput(conversation, ctx, "rent", today);
  const cancel = async () => {
    await ctx.reply(t("cash-cancelled"));
  };

  // 1. Орендує чи власне авто
  await ctx.reply(t("rent-pick-mode"), {
    reply_markup: new InlineKeyboard()
      .text(t("rent-mode-rent"), "rent:m:rent")
      .text(t("rent-mode-own"), "rent:m:own")
      .row()
      .text(t("btn-cancel"), "rent:cancel"),
  });
  const modePick = await conversation.waitForCallbackQuery(/^rent:(m:(rent|own)|cancel)$/, {
    otherwise: (c) => c.reply(t("cash-use-buttons")),
  });
  await modePick.answerCallbackQuery();
  if (modePick.callbackQuery.data === "rent:cancel") return cancel();
  const own = modePick.callbackQuery.data === "rent:m:own";

  let amount = 0n; // власне авто = ставка 0
  let weekdays = ALL_DAYS;

  if (!own) {
    // 2. Сума за день
    await ctx.reply(t("rent-ask-amount"), { reply_markup: cancelKb });
    while (true) {
      const input = await waitInput();
      if (input.cancelled) return cancel();
      if (input.text) {
        const parsed = parseKopecks(input.text);
        if (parsed !== null) {
          amount = parsed;
          break;
        }
      }
      await ctx.reply(t("cash-bad-amount"), { reply_markup: cancelKb });
    }

    // 3. Які дні оплачуються
    await ctx.reply(t("rent-pick-schedule"), {
      reply_markup: new InlineKeyboard()
        .text(t("rent-sched-all"), "rent:s:all")
        .row()
        .text(t("rent-sched-six"), "rent:s:six")
        .row()
        .text(t("rent-sched-custom"), "rent:s:custom")
        .row()
        .text(t("btn-cancel"), "rent:cancel"),
    });
    const sched = await conversation.waitForCallbackQuery(/^rent:(s:(all|six|custom)|cancel)$/, {
      otherwise: (c) => c.reply(t("cash-use-buttons")),
    });
    await sched.answerCallbackQuery();
    const choice = sched.callbackQuery.data;
    if (choice === "rent:cancel") return cancel();

    if (choice === "rent:s:six") {
      // 6 днів = один день не оплачується
      const kb = new InlineKeyboard();
      DAYS.forEach((i) => {
        kb.text(t(`wd-${i}`), `rent:w:${i}`);
        if (i % 4 === 3) kb.row();
      });
      kb.row().text(t("btn-cancel"), "rent:cancel");
      await ctx.reply(t("rent-pick-dayoff"), { reply_markup: kb });
      const off = await conversation.waitForCallbackQuery(/^rent:(w:[0-6]|cancel)$/, {
        otherwise: (c) => c.reply(t("cash-use-buttons")),
      });
      await off.answerCallbackQuery();
      if (off.callbackQuery.data === "rent:cancel") return cancel();
      weekdays = ALL_DAYS & ~(1 << Number(off.callbackQuery.data.split(":")[2]));
    } else if (choice === "rent:s:custom") {
      // Перемикачі днів тижня
      const daysKb = () => {
        const kb = new InlineKeyboard();
        DAYS.forEach((i) => {
          kb.text(`${weekdays & (1 << i) ? "✅" : "⬜"} ${t(`wd-${i}`)}`, `rent:w:${i}`);
          if (i % 4 === 3) kb.row();
        });
        return kb.row().text(t("btn-done"), "rent:w:done").text(t("btn-cancel"), "rent:cancel");
      };
      await ctx.reply(t("rent-pick-days"), { reply_markup: daysKb() });
      while (true) {
        const c = await conversation.waitForCallbackQuery(/^rent:(w:([0-6]|done)|cancel)$/, {
          otherwise: (x) => x.reply(t("cash-use-buttons")),
        });
        await c.answerCallbackQuery();
        const data = c.callbackQuery.data;
        if (data === "rent:cancel") return cancel();
        if (data === "rent:w:done") {
          if (weekdays === 0) {
            await ctx.reply(t("rent-bad-days"));
            continue;
          }
          break;
        }
        weekdays ^= 1 << Number(data.split(":")[2]);
        await c.editMessageReplyMarkup({ reply_markup: daysKb() });
      }
    }
  }

  // 4. Дата початку дії
  const validFrom = await askDate(
    t("rent-ask-date"),
    t("rent-date-today", { date: formatFull(today) }),
    today,
  );
  if (!validFrom) return cancel();

  // 5. Підтвердження
  const text = own
    ? t("rent-confirm-own", { date: formatFull(validFrom) })
    : t("rent-confirm-rent", {
        amount: formatUah(amount),
        days: formatWeekdays(t, weekdays),
        date: formatFull(validFrom),
      });
  await ctx.reply(text, {
    reply_markup: new InlineKeyboard()
      .text(t("btn-save"), "rent:save")
      .text(t("btn-cancel"), "rent:cancel"),
  });
  const confirm = await conversation.waitForCallbackQuery(/^rent:(save|cancel)$/, {
    otherwise: (c) => c.reply(t("cash-use-buttons")),
  });
  await confirm.answerCallbackQuery();
  if (confirm.callbackQuery.data === "rent:cancel") return cancel();

  // 6. Збереження
  await conversation.external(() =>
    saveRentRate({ userId, dailyAmount: amount, weekdays, validFrom }),
  );
  await ctx.reply(t("rent-saved"));
}