# Аудит и карта миграции Telegram → MAX

## Исходный проект
- `bot.py` был монолитной точкой входа python-telegram-bot: команды `/start`, `/menu`, `CallbackQueryHandler`, текстовые и медиа `MessageHandler`, polling.
- `database.py` хранил пользователей, смены, машины, услуги, настройки, баны, FAQ/контент и использовал Telegram ID как главный внешний идентификатор.
- `config.py` содержал токен Telegram, прайс-лист и нормализацию госномеров.
- `services/*`, `ui/*`, `exports.py` содержали бизнес-логику расчётов, быстрый ввод, планирование, отчёты, клавиатуры и тексты.
- `api.py` отдельно вызывал Telegram `sendMessage` для уведомлений.

## Соответствие Telegram API → MAX API
| Telegram | MAX |
|---|---|
| `sendMessage(chat_id,text,reply_markup)` | `api.sendMessageToChat(chatId,text,{attachments:[inline_keyboard]})` |
| `sendPhoto/sendDocument/sendVideo/sendAudio` | `api.uploadImage/uploadFile/uploadVideo/uploadAudio` → attachment token → `sendMessageToChat` |
| `reply_markup` | `attachments.inline_keyboard` |
| `InlineKeyboardButton(callback_data)` | `Keyboard.button.callback(text,payload)` |
| URL-кнопка | `Keyboard.button.link(text,url)` |
| `callback_query` | update `message_callback` |
| `answerCallbackQuery` | `api.answerOnCallback(callback_id,...)` |
| `editMessageText` | `api.editMessage(message_id,{text,attachments})` с ограничением 24 часа |
| `deleteMessage` | `api.deleteMessage(message_id)` с ограничением 24 часа |
| `setWebhook` | HTTPS webhook subscription/configuration MAX Bot API |
| `getUpdates/run_polling` | SDK `bot.start()` только для локальной разработки |

## Перенос
- Без изменений по смыслу: прайс-лист, нормализация номеров, быстрый ввод, расчёт дневных/ночных цен, смены, машины, услуги, сессии пользователя.
- Адаптировано: клавиатуры, callback payload, MAX user/chat identifiers, лимит 4000 символов, rate limit 30 rps.
- Переписано: транспорт, запуск, отправка файлов через upload, авторизация, конфигурация, webhook-ready HTTP server.
