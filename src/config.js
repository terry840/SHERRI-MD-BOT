import 'dotenv/config';

export const config = {
  botName: process.env.BOT_NAME || 'SHERRI MD BOT',
  ownerNumber: (process.env.OWNER_NUMBER || '').replace(/\D/g, ''),
  prefix: process.env.PREFIX || '.',
  mode: (process.env.BOT_MODE || 'private').toLowerCase() === 'public' ? 'public' : 'private',
  authDir: 'auth_info'
};
