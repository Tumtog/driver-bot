import { InlineKeyboard } from "grammy";
import { todayLocal, shiftDate, formatShort } from "../services/dates.js";
import { parseKopecks, formatUah } from "../services/money.js";
import { saveExpense } from "../services/expenses.js";

// const MENU_KEYS = ["menu-cash", "menu-expenses", "menu-reports", "menu-history", "menu-settings"];
const CATEGORIES = ["wash", "repair", "parking", "food", "misc"];
const NOTE_MAX = 200;

// Menu button pressed during the dialog = leave the dialog
// const isMenuText = (ctx, text) => MENU_KEYS.some((k) => ctx.t(k) === text);

export async function expenseConversation(conversation, ctx) {
  const t = (key, vars) => ctx.t(key, vars);
  const { id: userId, tz } = ctx.user;

  // Entry callback is "exp:start:fuel" or "exp:start:other"
  const kind = ctx.callbackQuery?.data === "exp:start:fuel" ? "fuel" : "other";

  const cancelKb = new InlineKeyboard().text(t("btn-cancel"), "exp:cancel");
  const skipKb = new InlineKeyboard()
    .text(t("btn-skip"), "exp:skip")
    .text(t("btn-cancel"), "exp:cancel");

  // Waits for text, "Skip" or "Cancel"
  async function waitInput() {
    while (true) {
      const c = await conversation.wait();
      const data = c.callbackQuery?.data;
      if (data === "exp:cancel") {
        await c.answerCallbackQuery();
        return { cancelled: true };
      }
      if (data === "exp:skip") {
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

  // 1. Date (today / yesterday). Time via conversation.now() for replay determinism
  const now = new Date(await conversation.now());
  const today = todayLocal(tz, now);
  const dates = { today, yesterday: shiftDate(today, -1) };

  await ctx.reply(t(`exp-pick-date-${kind}`), {
    reply_markup: new InlineKeyboard()
      .text(
        t("cash-date-today", { date: formatShort(dates.today) }),
        "exp:d:today",
      )
      .text(
        t("cash-date-yesterday", { date: formatShort(dates.yesterday) }),
        "exp:d:yesterday",
      )
      .row()
      .text(t("btn-cancel"), "exp:cancel"),
  });
  const pickDate = await conversation.waitForCallbackQuery(
    /^exp:(d:(today|yesterday)|cancel)$/,
    {
      otherwise: (c) => c.reply(t("cash-use-buttons")),
    },
  );
  await pickDate.answerCallbackQuery();
  if (pickDate.callbackQuery.data === "exp:cancel") return cancel();
  const date = dates[pickDate.callbackQuery.data.split(":")[2]];

  // 2. Category (only for "other"; fuel has a fixed category)
  let category = "fuel";
  if (kind === "other") {
    const kb = new InlineKeyboard();
    CATEGORIES.forEach((code, i) => {
      kb.text(t(`exp-cat-${code}`), `exp:c:${code}`);
      if (i % 2 === 1) kb.row();
    });
    kb.row().text(t("btn-cancel"), "exp:cancel");

    await ctx.reply(t("exp-pick-category"), { reply_markup: kb });
    const pickCat = await conversation.waitForCallbackQuery(
      new RegExp(`^exp:(c:(${CATEGORIES.join("|")})|cancel)$`),
      { otherwise: (c) => c.reply(t("cash-use-buttons")) },
    );
    await pickCat.answerCallbackQuery();
    if (pickCat.callbackQuery.data === "exp:cancel") return cancel();
    category = pickCat.callbackQuery.data.split(":")[2];
  }

  // 3. Amount
  await ctx.reply(t(`exp-ask-amount-${kind}`), { reply_markup: cancelKb });
  let amount;
  while (true) {
    const input = await waitInput();
    if (input.cancelled) return cancel();
    if (input.text) {
      amount = parseKopecks(input.text);
      if (amount !== null && amount > 0n) break;
    }
    await ctx.reply(t("cash-bad-amount"), { reply_markup: cancelKb });
  }

  // 4. Note (only for "other", optional)
  let note = null;
  if (kind === "other") {
    await ctx.reply(t("exp-ask-note"), { reply_markup: skipKb });
    const input = await waitInput();
    if (input.cancelled) return cancel();
    if (input.text) note = input.text.trim().slice(0, NOTE_MAX) || null;
  }

  // 5. Confirmation
  const lines = [
    kind === "fuel"
      ? t("exp-confirm-fuel", {
          date: formatShort(date),
          amount: formatUah(amount),
        })
      : t("exp-confirm-other", {
          category: t(`exp-cat-${category}`),
          date: formatShort(date),
          amount: formatUah(amount),
        }),
  ];
  if (note) lines.push(t("exp-confirm-note", { note }));
  await ctx.reply(lines.join("\n"), {
    reply_markup: new InlineKeyboard()
      .text(t("btn-save"), "exp:save")
      .text(t("btn-cancel"), "exp:cancel"),
  });
  const confirm = await conversation.waitForCallbackQuery(
    /^exp:(save|cancel)$/,
    {
      otherwise: (c) => c.reply(t("cash-use-buttons")),
    },
  );
  await confirm.answerCallbackQuery();
  if (confirm.callbackQuery.data === "exp:cancel") return cancel();

  // 6. Save
  await conversation.external(() =>
    saveExpense({ userId, date, kind, category, amount, note }),
  );
  await ctx.reply(t("cash-saved"));
  // Панель дня за дату запису (не завжди за сьогодні)
  const panel = await conversation.external(() =>
    renderDayPanel(t, userId, date, tz),
  );
  await ctx.reply(panel.text, panelExtra(t, panel));
  // TODO (step 5): show the day panel after saving
}
