import express from 'express';
import pino from 'pino';
import { Bot, Context } from '@maxhub/max-bot-api';
import { config } from './config/index.js';
import { Repository } from './db/repository.js';
import { MaxMessenger } from './adapters/maxClient.js';
import { registerHandlers } from './handlers/router.js';

const logger = pino({ level: config.logLevel });
const bot = new Bot(config.token);
const repo = new Repository(config.dbPath);
const mx = new MaxMessenger(bot.api, { rps: config.rateLimitRps, logger });

registerHandlers(bot, repo, mx, logger);

async function dispatchWebhookUpdate(update) {
  bot.botInfo ??= await bot.api.getMyInfo();
  const ctx = new Context(update, bot.api, bot.botInfo);
  await bot.middleware()(ctx, () => Promise.resolve(undefined));
}

async function main() {
  if (!config.token) {
    throw new Error('MAX_BOT_TOKEN is required');
  }

  await bot.api
    .setMyCommands([
      { name: 'start', description: 'Запуск бота' },
      { name: 'menu', description: 'Главное меню' },
    ])
    .catch((error) => logger.warn({ error }, 'set commands failed'));

  if (config.usePolling) {
    logger.info('Starting MAX bot in local long polling mode');
    await bot.start({ allowedUpdates: ['message_created', 'message_callback', 'bot_started'] });
    return;
  }

  const app = express();
  app.use(express.json({ limit: '20mb' }));
  app.get('/health', (_req, res) => res.json({ ok: true, transport: 'max-webhook' }));
  app.post(config.webhookPath, async (req, res) => {
    try {
      await dispatchWebhookUpdate(req.body);
      res.sendStatus(200);
    } catch (error) {
      logger.error({ error, update: req.body }, 'webhook update failed');
      res.sendStatus(500);
    }
  });

  app.listen(config.port, () => {
    logger.info(
      { port: config.port, path: config.webhookPath, url: config.webhookUrl },
      'MAX webhook server listening. Configure webhook subscription in MAX Bot API over HTTPS.',
    );
  });
}

main().catch((error) => {
  logger.fatal({ error }, 'fatal startup error');
  process.exit(1);
});
