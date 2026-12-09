const DEFAULT_TZ = "Europe/Kyiv";

// Повертає YYYY-MM-DD для моменту now у часовому поясі користувача
export function todayLocal(tz = DEFAULT_TZ, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz || DEFAULT_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

// Зсув календарної дати (рядок YYYY-MM-DD) на days днів
export function shiftDate(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// YYYY-MM-DD -> DD.MM
export function formatShort(isoDate) {
  const [, m, d] = isoDate.split("-");
  return `${d}.${m}`;
}
// ДД.ММ.РРРР (роздільники . / -) -> YYYY-MM-DD; null якщо дата некоректна
export function parseDateInput(input) {
  const m = input.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const check = new Date(`${iso}T00:00:00Z`);
  // Перевірка round-trip відсікає 31.02 тощо
  if (Number.isNaN(check.getTime()) || check.toISOString().slice(0, 10) !== iso)
    return null;
  return iso;
}

// Різниця в календарних днях (b - a)
export function daysBetween(a, b) {
  return Math.round(
    (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000,
  );
}

// YYYY-MM-DD -> DD.MM.YYYY
export function formatFull(isoDate) {
  const [y, m, d] = isoDate.split("-");
  return `${d}.${m}.${y}`;
}
