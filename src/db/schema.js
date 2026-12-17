import { sql } from "drizzle-orm";
import {
  bigint,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  smallint,
} from "drizzle-orm/pg-core";

export const planEnum = pgEnum("plan", ["free", "pro"]);
export const incomeSourceEnum = pgEnum("income_source", [
  "total",
  "ontaxi",
  "uklon",
  "cash",
]);
export const expenseKindEnum = pgEnum("expense_kind", ["fuel", "other"]);

// All money columns: bigint, kopecks
const money = (name) => bigint(name, { mode: "bigint" }).notNull();

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  telegramId: bigint("telegram_id", { mode: "number" }).notNull().unique(),
  // null = мову ще не обрано (онбординг)
  lang: text("lang"),
  tz: text("tz").notNull().default("Europe/Kyiv"),
  plan: planEnum("plan").notNull().default("free"),
  proUntil: timestamp("pro_until", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const rentRates = pgTable(
  "rent_rates",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id),
    dailyAmount: money("daily_amount"),
    // Бітова маска оплачуваних днів: біт 0 = Пн ... біт 6 = Нд, 127 = усі
    weekdays: smallint("weekdays").notNull().default(127),
    validFrom: date("valid_from", { mode: "string" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.validFrom] })],
);

export const incomeEntries = pgTable(
  "income_entries",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id),
    date: date("date", { mode: "string" }).notNull(),
    source: incomeSourceEnum("source").notNull(),
    amount: money("amount"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    // Partial unique: a soft-deleted row must not block re-entry
    uniqueIndex("income_user_date_source_uq")
      .on(t.userId, t.date, t.source)
      .where(sql`${t.deletedAt} is null`),
  ],
);

export const dailyMileage = pgTable(
  "daily_mileage",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id),
    date: date("date", { mode: "string" }).notNull(),
    km: integer("km").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.date] })],
);

export const expenseEntries = pgTable(
  "expense_entries",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id),
    date: date("date", { mode: "string" }).notNull(),
    kind: expenseKindEnum("kind").notNull(),
    category: text("category"),
    amount: money("amount"),
    note: text("note"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("expense_user_date_idx").on(t.userId, t.date)],
);

export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id),
  provider: text("provider").notNull(),
  orderId: text("order_id").notNull().unique(),
  amount: money("amount"),
  status: text("status").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Дні, за які оренда не нараховується (авто в ремонті, ТО)
export const rentDaysOff = pgTable(
  "rent_days_off",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id),
    date: date("date", { mode: "string" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.date] })],
);
// Стан діалогів grammY conversations (JSON як текст)
export const conversationState = pgTable("conversation_state", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
