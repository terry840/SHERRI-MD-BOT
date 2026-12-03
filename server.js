
import http from 'node:http';
import path from 'node:path';
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState
} from '@whiskeysockets/baileys';
import pino from 'pino';

import { config } from './config.js';
import { createHandler } from './commands.js';

const sessions = new Map();
const MAX_SESSIONS = Number(process.env.MAX_SESSIONS || 3);
const PORT = Number(process.env.PORT || 3000);

function authorized(req) {
  const token = process.env.PANEL_TOKEN;
  if (!token) return false;

  const supplied = req.headers.authorization || '';
  const expected = `Bearer ${token}`;

  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);

  return a.length === b.length &&
    requireCompare(a, b);
}

function requireCompare(a, b) {
  return (awaitSafeEqual(a, b));
}

function awaitSafeEqual(a, b) {
  return import('node:crypto').then(({ timingSafeEqual }) =>
    timingSafeEqual(a, b)
  );
}

function send(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 4096) throw new Error('Request too large');
  }
  return JSON.parse(body || '{}');
}

async function startSession(number, method) {
  if (sessions.has(number)) {
    return { status: 'already_started' };
  }

  if (sessions.size >= MAX_SESSIONS) {
    throw new Error('Session limit reached.');
  }

  const authDir = path.join('sessions', number);
  const { state, saveCreds } =
    await useMultiFileAuthState(authDir);

  const { version } =
    await fetchLatestBaileysVersion()
      .catch(() => ({ version: undefined }));

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: ['SHERRI MD BOT', 'Chrome', '1.0.0'],
    markOnlineOnConnect: false,
    syncFullHistory: false
  });

  const session = {
    sock,
    qr: null,
    pairingCode: null,
    status: 'connecting'
  };

  sessions.set(number, session);

  sock.ev.on('creds.update', saveCreds);

  const handler = createHandler({
    sock,
    startedAt: Date.now(),
    config: { ...config, ownerNumber: number }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      await handler(msg).catch(() => {});
    }
  });

  let requested = false;

  sock.ev.on('connection.update', async update => {
    if (update.qr) {
      session.qr = update.qr;
      session.status = 'waiting_for_qr';
    }

    if (update.connection === 'connecting') {
      session.status = 'connecting';
    }

    if (
      method === 'pairing' &&
      !requested &&
      !state.creds.registered
    ) {
      requested = true;
      try {
        session.pairingCode =
          await sock.requestPairingCode(number);
        session.status = 'waiting_for_pairing';
      } catch {
        session.status = 'pairing_failed';
      }
    }

    if (update.connection === 'open') {
      session.status = 'connected';
      session.qr = null;
      session.pairingCode = null;
    }

    if (update.connection === 'close') {
      const status =
        update.lastDisconnect?.error?.output?.statusCode;

      session.status =
        status === DisconnectReason.loggedOut
          ? 'logged_out'
          : 'disconnected';
    }
  });

  return { status: 'started', number };
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.url === '/health' && req.method === 'GET') {
      return send(res, 200, {
        status: 'online',
        bot: config.botName,
        activeSessions: sessions.size
      });
    }

    if (!await authorized(req)) {
      return send(res, 401, { error: 'Unauthorized' });
    }

    if (req.method === 'POST' && req.url === '/connect') {
      const body = await readBody(req);
      const number = String(body.number || '').replace(/\D/g, '');
      const method = body.method || 'pairing';

      if (number.length < 8 || number.length > 15) {
        return send(res, 400, { error: 'Invalid number' });
      }

      if (!['qr', 'pairing'].includes(method)) {
        return send(res, 400, { error: 'Invalid login method' });
      }

      const result = await startSession(number, method);
      return send(res, 200, result);
    }

    if (req.method === 'GET' && req.url.startsWith('/status')) {
      const url = new URL(req.url, `http://${req.headers.host}`);
      const number = (url.searchParams.get('number') || '')
        .replace(/\D/g, '');

      const session = sessions.get(number);

      if (!session) {
        return send(res, 404, { error: 'Session not found' });
      }

      return send(res, 200, {
        status: session.status,
        pairingCode: session.pairingCode,
        qr: session.qr
      });
    }

    return send(res, 404, { error: 'Not found' });

  } catch (error) {
    return send(res, 500, { error: error.message });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`👑 ${config.botName} server running on ${PORT}`);
});
