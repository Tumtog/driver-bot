import { db } from "../db/client.js";
import { expenseEntries } from "../db/schema.js";

// Each expense is a separate row (no upsert, unlike cash)
export async function saveExpense({ userId, date, kind, category, amount, note }) {
  await db.insert(expenseEntries).values({
    userId,
    date,
    kind, // "fuel" | "other"
    category,
    amount, // bigint, kopecks
    note: note ?? null,
  });
}