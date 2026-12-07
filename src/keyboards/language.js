import { InlineKeyboard } from "grammy";
import { i18n } from "../i18n.js";

// Кнопки вибору мови; підписи беруться з обох локалей
export function languageKeyboard() {
  return new InlineKeyboard()
    .text(i18n.t("uk", "lang-name-uk"), "lang:uk")
    .text(i18n.t("ru", "lang-name-ru"), "lang:ru");
}