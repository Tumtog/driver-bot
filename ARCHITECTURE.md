# Архитектура DRIVER

## Меню
💰 Касса | 🧾 Расходы (⛽ Топливо, 🛠 Прочие) | 📊 Отчёты | 📅 История | ⚙️ Настройки

## Структура
src/
  index.js          # сервер + webhook / polling
  bot.js            # сборка бота и middleware
  config.js         # env (zod)
  i18n.js
  db/               # schema.js, client.js, migrate.js, migrations/
  middleware/       # user.js (загрузка юзера, tz); plan.js (FREE/PRO) — будет на шаге 8
  locales/          # uk.ftl, ru.ftl
  conversations/    # cash.js, expense.js, rent.js, daysoff.js, history-date.js, history-edit.js, common.js
  handlers/         # start, menu, settings, panel, history, history-item, reports
  services/         # finance.js, cash.js, expenses.js, rent.js, mileage.js, reports.js, money.js, dates.js, conversation-storage.js, redact.js; позже payments.js
  keyboards/        # main.js, language.js

## Таблицы
- users: id, telegram_id (unique), lang, tz, plan, pro_until, created_at
- rent_rates: user_id, daily_amount, weekdays (smallint, маска Пн..Вс, 127 = все), valid_from; PK (user_id, valid_from)
- rent_days_off: user_id, date; PK (user_id, date). Дни без начисления аренды (ремонт, ТО)
- income_entries: user_id, date, source (total|ontaxi|uklon|cash), amount, deleted_at; unique (user_id, date, source)
- daily_mileage: user_id, date, km (int), updated_at; unique (user_id, date)
- expense_entries: user_id, date, kind (fuel|other), category, amount, note, deleted_at
- payments: user_id, provider, order_id (unique), amount, status, created_at
- conversation_state: key (PK), value (text, JSON), updated_at. Состояние диалогов grammY conversations

## Правила
- Деньги: bigint в копейках. Удаление мягкое (deleted_at).
- Аренда по календарным дням: считается в запросе через rent_rates + generate_series, строк на каждый день нет.
- FREE пишет кассу в source=total, PRO по службам. При апгрейде старые записи остаются total.
- Пробег: целые км, один раз в день (не по службам). Необязательный шаг в конце сценария кассы («Пробег за день? [Пропустить]»). При PRO с несколькими источниками спрашивается после последнего. Редактируется в «Истории». Повторный ввод за дату перезаписывает значение.
- Метрики «за км»: берутся только дни, где есть и запись в daily_mileage, и касса (income_entries без deleted_at); выручка и расходы (включая аренду) для числителя считаются за те же дни. Нет таких дней: блок не показывается.
- FREE в отчётах: выручка за 1 км, чистыми за 1 км, общий пробег за период.
- PRO в отчётах: всё из FREE, плюс средний пробег за смену, грн/км по дням, лучший и худший день по грн/км, сравнение грн/км между периодами, расходы на 1 км по категориям.
- PRO: pro_until; оплата LiqPay, callback проверяет подпись и продлевает на 30 дней по order_id (идемпотентно). В MVP есть админ-команда ручной выдачи PRO.
- Webhook с secret token, Postgres как плагин Railway, деплой из main.
- Аренда: по умолчанию по календарным дням, но ставка может иметь маску оплачиваемых дней
  и исключения в rent_days_off. Считается в запросе (generate_series + lateral по rent_rates),
  строк на каждый день нет. До первой ставки = 0; daily_amount = 0 означает «своё авто».
- Префиксы callback: lang:, cash:, exp:, rent:, off:, hist:, histdate:, he:, rep:, settings:. Кнопки диалогов не должны начинаться с hist: и rep: (они закрывают открытый диалог).
- Касса за одну дату: либо одна запись total, либо записи по службам (PRO), не вместе.
- Эффективный тариф: pro_until > now().

## Env (только имена)
BOT_TOKEN, DATABASE_URL, WEBHOOK_URL, WEBHOOK_SECRET, LIQPAY_PUBLIC_KEY, LIQPAY_PRIVATE_KEY, ADMIN_TELEGRAM_ID