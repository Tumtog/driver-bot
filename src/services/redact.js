import { config } from "../config.js";

// Прибирає BOT_TOKEN з тексту помилки перед виводом у лог
export function redact(value) {
  const text =
    value instanceof Error ? (value.stack ?? value.message) : String(value);
  return text.replaceAll(config.BOT_TOKEN, "<BOT_TOKEN>");
}