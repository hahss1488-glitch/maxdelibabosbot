# MAX Delibabos Bot

Node.js MAX messenger bot for service accounting. Entry point: `bot.js`; implementation lives in `src/`. Telegram runtime was removed; the bot uses official `@maxhub/max-bot-api`.

## Local run
```bash
cp .env.example .env
# fill MAX_BOT_TOKEN
npm install
npm run dev
# или напрямую: node bot.js
```

`MAX_USE_POLLING=true` is only for local development.

## Production webhook
1. Deploy with HTTPS and a trusted certificate.
2. Set `.env`: `MAX_USE_POLLING=false`, `MAX_WEBHOOK_URL=https://your-domain/webhook/max`, `PORT=3000`.
3. Configure webhook subscription in MAX Bot API for `message_created`, `message_callback`, `bot_started` to `MAX_WEBHOOK_URL`.
4. Start: `npm start`.

## Test checklist
- `/start` and `/menu` show main menu.
- Start/close shift works.
- Fast input `B964AH797 пров запр2 запр?` creates car services.
- Inline callbacks are answered.
- Long messages are split into <=4000 chars.
- File sending path uses upload first, then attachment token.
- Production receives webhook over HTTPS.
