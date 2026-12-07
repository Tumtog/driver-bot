import { z } from "zod";

const schema = z.object({
  BOT_TOKEN: z.string().min(1),
  DATABASE_URL: z.string().min(1),
  // PGlite accepts one connection at a time, so locally this is set to 1
  DB_POOL_MAX: z.coerce.number().int().min(1).default(10),
  // Empty locally -> long polling mode
  WEBHOOK_URL: z.string().url().optional(),
  WEBHOOK_SECRET: z.string().min(1),
  ADMIN_TELEGRAM_ID: z.coerce.number().int().optional(),
  LIQPAY_PUBLIC_KEY: z.string().optional(), // required from step 10
  LIQPAY_PRIVATE_KEY: z.string().optional(),
  PORT: z.coerce.number().default(3000),
});

// Treat empty strings (e.g. "WEBHOOK_URL=") as unset
const env = Object.fromEntries(
  Object.entries(process.env).filter(([, v]) => v !== ""),
);

export const config = schema.parse(env);