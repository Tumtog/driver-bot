const MAX_KOPECKS = 100_000_000n; // 1 000 000 грн
const MAX_KM = 2000;

// "4800", "4 800,5", "4800.50" -> bigint копійок; null якщо некоректно
export function parseKopecks(input) {
  const s = input
    .trim()
    .replace(/[\s\u00A0]/g, "")
    .replace(",", ".");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  const kopecks = BigInt(whole) * 100n + BigInt(frac.padEnd(2, "0"));
  return kopecks > 0n && kopecks <= MAX_KOPECKS ? kopecks : null;
}

// Цілі км; 0 дозволено (означає "прибрати пробіг"); null якщо некоректно
export function parseKm(input) {
  const s = input.trim();
  if (!/^\d{1,4}$/.test(s)) return null;
  const km = Number(s);
  return km <= MAX_KM ? km : null;
}

// bigint копійок -> "4 800" або "4 800,50" (без валюти, "грн" лежить в i18n)
export function formatUah(kopecks) {
  const k = BigInt(kopecks);
  const sign = k < 0n ? "-" : "";
  const abs = k < 0n ? -k : k;
  const whole = (abs / 100n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, "\u00A0");
  const frac = abs % 100n;
  return frac === 0n
    ? `${sign}${whole}`
    : `${sign}${whole},${frac.toString().padStart(2, "0")}`;
}
