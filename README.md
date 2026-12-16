# driver-bot

Telegram-бот для учёта дохода и расходов водителей такси: касса, топливо, прочие расходы,
аренда авто, пробег, чистый результат за день. Языки: uk / ru. Тарифы FREE и PRO.

## Стек
Node.js >= 20.6, grammY (+ conversations, i18n), Drizzle ORM, PostgreSQL, Railway (webhook).

## Запуск локально
1. Скопируй `.env.example` в `.env` и заполни: BOT_TOKEN, DATABASE_URL, WEBHOOK_SECRET.
   Оставь WEBHOOK_URL пустым, тогда бот работает через long polling.
2. `npm install`
3. `npm run db:migrate:dev`
4. `npm run dev`

## Миграции
- Сгенерировать после правки schema.js: `npm run db:generate`
- Применить: `npm run db:migrate` (на Railway выполняется как pre-deploy)

## Документы
SPEC.md — требования, ARCHITECTURE.md — устройство, STATUS.md — прогресс и заметки.