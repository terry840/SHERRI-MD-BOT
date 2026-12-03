import fs from 'node:fs';
const file = 'data/settings.json';
fs.mkdirSync('data', { recursive: true });
let state = {
  prefix: process.env.PREFIX || '.',
  botName: process.env.BOT_NAME || 'SHERRI MD BOT',
  ownerName: 'OWNER',
  mode: (process.env.BOT_MODE || 'private').toLowerCase() === 'public' ? 'public' : 'private',
  owners: [],
  autoRead: false,
  autoTyping: false,
  antiLink: {}
};
try { state = { ...state, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch {}
export function getSettings() { return state; }
export function updateSettings(patch) {
  state = { ...state, ...patch };
  fs.writeFileSync(file, JSON.stringify(state, null, 2));
  return state;
}
