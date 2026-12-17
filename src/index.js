import { createServer } from "node:http";
import { webhookCallback } from "grammy";
import { createBot } from "./bot.js";
import { config } from "./config.js";
import { sql } from "./db/client.js";
import { cleanupStaleConversations } from "./services/conversation-storage.js";

const bot = createBot();

// Чистимо покинуті діалоги; збій очистки не повинен валити старт
await cleanupStaleConversations().catch((err) =>
  console.error("[conversations] Не вдалося очистити:", err.message),
);

if (config.WEBHOOK_URL) {
  const handle = webhookCallback(bot, "http", { secretToken: config.WEBHOOK_SECRET });

  const server = createServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200).end("ok");
      return;
    }
    if (req.method === "POST" && req.url === "/webhook") {
      handle(req, res);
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
      console.error("[webhook] Не вдалося встановити webhook:", err.message);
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
  await bot.api.deleteWebhook();
  await bot.start({ onStart: () => console.log("Polling mode") });
}