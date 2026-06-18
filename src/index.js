import express from 'express'; import pino from 'pino'; import { Bot } from '@maxhub/max-bot-api'; import { config } from './config/index.js'; import { Repository } from './db/repository.js'; import { MaxMessenger } from './adapters/maxClient.js'; import { registerHandlers } from './handlers/router.js';
const logger=pino({level:config.logLevel}); const bot=new Bot(config.token); const repo=new Repository(config.dbPath); const mx=new MaxMessenger(bot.api,{rps:config.rateLimitRps,logger});
registerHandlers(bot,repo,mx,logger);
async function main(){ await bot.api.setMyCommands([{name:'start',description:'Запуск бота'},{name:'menu',description:'Главное меню'}]).catch(e=>logger.warn({e},'set commands failed'));
 if(config.usePolling){ logger.info('Starting MAX bot in local long polling mode'); await bot.start({allowedUpdates:['message_created','message_callback','bot_started']}); return; }
 const app=express(); app.use(express.json({limit:'20mb'})); app.get('/health',(req,res)=>res.json({ok:true,transport:'max-webhook'})); app.post(config.webhookPath, async (req,res)=>{ res.sendStatus(200); await bot.handleUpdate?.(req.body).catch?.((e)=>logger.error({e},'webhook update failed')); });
 app.listen(config.port,()=>logger.info({port:config.port,path:config.webhookPath,url:config.webhookUrl},'MAX webhook server listening. Configure webhook subscription in MAX Bot API dashboard/API over HTTPS.'));
}
main().catch((e)=>{ logger.fatal({e},'fatal startup error'); process.exit(1); });
