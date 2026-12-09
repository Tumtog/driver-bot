import { Keyboard } from "grammy";

// Постійна клавіатура головного меню
export function mainMenu(ctx) {
  return new Keyboard()
    .text(ctx.t("menu-cash"))
    .text(ctx.t("menu-expenses"))
    .row()
    .text(ctx.t("menu-reports"))
    .text(ctx.t("menu-history"))
    .row()
    .text(ctx.t("menu-settings"))
    .text(ctx.t("menu-home"))
    .resized()
    .persistent();
}
