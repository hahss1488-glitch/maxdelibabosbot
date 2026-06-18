import { Keyboard } from '@maxhub/max-bot-api';
import { splitText } from '../utils/format.js';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
export class MaxMessenger {
  constructor(api,{rps=30,logger=console}={}){ this.api=api; this.minDelay=Math.ceil(1000/Math.max(1,rps)); this.last=0; this.logger=logger; }
  async throttle(){ const wait=Math.max(0,this.last+this.minDelay-Date.now()); if(wait) await sleep(wait); this.last=Date.now(); }
  keyboard(rows){ if(!rows?.length) return undefined; return Keyboard.inlineKeyboard(rows); }
  button(text,payload){ return Keyboard.button.callback(text, payload); }
  linkButton(text,url){ return Keyboard.button.link(text,url); }
  requestContact(text){ return Keyboard.button.requestContact(text); }
  requestGeo(text){ return Keyboard.button.requestGeoLocation(text); }
  async send(chatId,text,{keyboard,attachments=[]}={}){ let last; for(const part of splitText(text,4000)){ await this.throttle(); last=await this.api.sendMessageToChat(Number(chatId), part, { attachments:[...(attachments||[]), ...(keyboard ? [keyboard] : [])] }); attachments=[]; } return last; }
  async sendUser(userId,text,opts={}){ await this.throttle(); return this.api.sendMessageToUser(Number(userId), text, opts); }
  async edit(messageId,text,{keyboard}={}){ await this.throttle(); return this.api.editMessage(String(messageId), { text: splitText(text,4000)[0], attachments: keyboard?[keyboard]:[] }); }
  async del(messageId){ await this.throttle(); return this.api.deleteMessage(String(messageId)); }
  async answer(callbackId,{text='Готово',notification=false}={}){ await this.throttle(); return this.api.answerOnCallback(String(callbackId), { message: { text }, notification }); }
  async uploadAndSend(chatId, kind, file, caption=''){ const method={image:'uploadImage',video:'uploadVideo',audio:'uploadAudio',file:'uploadFile'}[kind] || 'uploadFile'; await this.throttle(); const attachment=await this.api[method]({ source:file }); return this.send(chatId, caption || 'Файл', { attachments:[attachment.toJson()] }); }
}
