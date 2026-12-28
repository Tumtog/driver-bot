import { createServer } from "node:http";
import { webhookCallback } from "grammy";
import { createBot } from "./bot.js";
import { config } from "./config.js";
import { sql } from "./db/client.js";
import { cleanupStaleConversations } from "./services/conversation-storage.js";
import { redact } from "./services/redact.js";

const bot = createBot();

// Чистимо покинуті діалоги; збій очистки не повинен валити старт
await cleanupStaleConversations().catch((err) =>
  console.error("[conversations] Не вдалося очистити:", err.message),
);

if (config.WEBHOOK_URL) {
  // onTimeout "return": на таймаут відповідаємо 200, щоб Telegram не надсилав апдейт повторно
  const handle = webhookCallback(bot, "http", {
    secretToken: config.WEBHOOK_SECRET,
    onTimeout: "return",
  });

  const server = createServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200).end("ok");
      return;
    }
    if (req.method === "POST" && req.url === "/webhook") {
      // Помилка обробки не має валити процес
      handle(req, res).catch((err) => {
        console.error("[webhook] Помилка обробки:", redact(err));
        if (!res.headersSent) res.writeHead(500).end();
      });
      return;
    }
    res.writeHead(404).end();
  });

  server.listen(config.PORT, async () => {
    try {
      await bot.api.setWebhook(`${config.WEBHOOK_URL}/webhook`, {
        secret_token: config.WEBHOOK_SECRET,
        drop_pending_updates: true,
      });
      console.log(`Webhook mode, port ${config.PORT}`);
    } catch (err) {
      // Без webhook бот глухий, тому краще впасти й дати Railway перезапустити
      // Страховка: логуємо необроблені відхилення без токена
      process.on("unhandledRejection", (err) =>
        console.error("[process] Необроблене відхилення:", redact(err)),
      );
      process.exit(1);
    }
  });

  const shutdown = async () => {
    server.close();
    await sql.end();
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
} else {
  // Local development: long polling
  await bot.api.setWebhook(`${config.WEBHOOK_URL}/webhook`, {
    secret_token: config.WEBHOOK_SECRET,
  });
  await bot.start({ onStart: () => console.log("Polling mode") });
}
