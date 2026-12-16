import { db } from "../db/client.js";
import { expenseEntries } from "../db/schema.js";
import { and, asc, eq, isNull } from "drizzle-orm";

// Each expense is a separate row (no upsert, unlike cash)
export async function saveExpense({
  userId,
  date,
  kind,
  category,
  amount,
  note,
}) {
  await db.insert(expenseEntries).values({
    userId,
    date,
    kind, // "fuel" | "other"
    category,
    amount, // bigint, kopecks
    note: note ?? null,
  });
}

// Витрати за дату (без видалених), у порядку внесення
export async function listExpenses(userId, date) {
  return db
    .select({
      id: expenseEntries.id,
      kind: expenseEntries.kind,
      category: expenseEntries.category,
      amount: expenseEntries.amount,
      note: expenseEntries.note,
    })
    .from(expenseEntries)
    .where(
      and(
        eq(expenseEntries.userId, userId),
        eq(expenseEntries.date, date),
        isNull(expenseEntries.deletedAt),
      ),
    )
    .orderBy(asc(expenseEntries.id));
}
// Фільтр завжди включає userId: callback_data можна підробити
const ownExpense = (userId, id) =>
  and(
    eq(expenseEntries.id, id),
    eq(expenseEntries.userId, userId),
    isNull(expenseEntries.deletedAt),
  );

export async function getExpense(userId, id) {
  const [row] = await db
    .select()
    .from(expenseEntries)
    .where(ownExpense(userId, id))
    .limit(1);
  return row ?? null;
}

export async function updateExpense(userId, id, values) {
  await db.update(expenseEntries).set(values).where(ownExpense(userId, id));
}

export async function deleteExpense(userId, id) {
  await updateExpense(userId, id, { deletedAt: new Date() });
}
