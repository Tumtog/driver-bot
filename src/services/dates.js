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