import { sql } from "drizzle-orm";
import { users } from "../db/schema.js";

// Єдине місце перевірки тарифу: PRO діє, поки pro_until у майбутньому
export const isPro = (user, now = new Date()) =>
  Boolean(user?.proUntil && new Date(user.proUntil) > now);

// Та сама перевірка для SQL-запитів
export const proActiveSql = sql`${users.proUntil} > now()`;