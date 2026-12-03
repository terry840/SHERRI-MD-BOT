import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState
} from '@whiskeysockets/baileys';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { config } from './config.js';
import { createHandler } from './commands.js';
import { getSettings } from './store.js';

const startedAt = Date.now();
const rl = readline.createInterface({ input, output });

async function chooseLogin() {
  console.log(`\n👑 ${config.botName}\n1) QR Code\n2) 8-digit Pairing Code`);
  const choice = (await rl.question('Choose login method (1/2): ')).trim();
  if (choice === '2') {
    let number = process.env.PAIRING_NUMBER || '';
    if (!number) number = await rl.question('Enter WhatsApp number with country code (digits only): ');
    number = number.replace(/\D/g, '');
    if (number.length < 8) throw new Error('Invalid phone number. Include country code, digits only.');
    return { mode: 'pairing', number };
  }
  return { mode: 'qr' };
}

async function start() {
  const login = await chooseLogin();
  const { state, saveCreds } = await useMultiFileAuthState(config.authDir);
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
  const sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: false,
    logger: pino({ level: 'silent' }),
    browser: ['SHERRI MD BOT', 'Chrome', '1.0.0'],
    markOnlineOnConnect: false,
    syncFullHistory: false
  });

  const handler = createHandler({ sock, startedAt, config });
  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) await handler(msg);
  });

  let pairingRequested = false;
  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr && login.mode === 'qr') {
      console.log('\n📱 Scan this QR from WhatsApp > Linked devices:\n');
      qrcode.generate(qr, { small: true });
    }
    if (connection === 'connecting') console.log('⏳ Connecting...');
    if (connection === 'open') {
      console.log(`\n🟢 ${config.botName} connected successfully as ${sock.user?.id || 'WhatsApp account'}`);
      rl.close();
    }
    if (connection === 'close') {
      const status = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = status !== DisconnectReason.loggedOut;
      console.log(`Connection closed (code ${status ?? 'unknown'}). ${shouldReconnect ? 'Reconnecting...' : 'Logged out; remove auth_info and pair again.'}`);
      if (shouldReconnect) setTimeout(() => start().catch(console.error), 3000);
      else rl.close();
    }
    if (login.mode === 'pairing' && !pairingRequested && !state.creds.registered) {
      pairingRequested = true;
      try {
        await new Promise(r => setTimeout(r, 1500));
        const code = await sock.requestPairingCode(login.number);
        console.log(`\n🔑 Your WhatsApp pairing code: ${code}\nEnter it in WhatsApp > Linked devices > Link with phone number.`);
      } catch (e) {
        console.error('Could not request pairing code:', e.message);
      }
    }
  });
}

start().catch(err => {
  console.error('Startup error:', err);
  rl.close();
  process.exitCode = 1;
});
