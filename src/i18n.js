import { fileURLToPath } from "node:url";
import { I18n } from "@grammyjs/i18n";

// Absolute path with OS-native separators: the library compares it
// against paths from its directory walker, which breaks with "src/locales" on Windows
const localesDir = fileURLToPath(new URL("./locales", import.meta.url));

export const i18n = new I18n({
  defaultLocale: "uk",
  directory: localesDir,
  // Мова користувача з БД (ctx.user заповнює middleware/user.js)
  localeNegotiator: (ctx) => ctx.user?.lang ?? "uk",
});