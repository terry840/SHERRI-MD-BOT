import os from 'node:os';
import { getSettings, updateSettings } from './store.js';
import { digits, jidFromNumber, safeCalc, getMentioned } from './utils.js';

const menu = (s) => `╭━━━〔 👑 ${s.botName} 〕━━━╮
┃ Prefix: ${s.prefix}
┃ Mode: ${s.mode}
┃ Status: Online
╰━━━━━━━━━━━━━━━━━━╯

〔 CORE 〕
${s.prefix}menu
${s.prefix}allmenu
${s.prefix}ping
${s.prefix}alive
${s.prefix}uptime
${s.prefix}ram
${s.prefix}botinfo
${s.prefix}profile
${s.prefix}echo <text>

〔 OWNER 〕
${s.prefix}owner
${s.prefix}mode public|private
${s.prefix}setprefix <symbol>
${s.prefix}setbotname <name>
${s.prefix}setownername <name>
${s.prefix}addowner <number>
${s.prefix}delowner <number>
${s.prefix}listowners
${s.prefix}autread on|off
${s.prefix}autotyping on|off

〔 GROUP 〕
${s.prefix}groupinfo
${s.prefix}grouplink
${s.prefix}revokelink
${s.prefix}setgname <name>
${s.prefix}setgdesc <text>
${s.prefix}lock / ${s.prefix}unlock
${s.prefix}locksettings / ${s.prefix}unlocksettings
${s.prefix}add <number>
${s.prefix}kick @user
${s.prefix}promote @user
${s.prefix}demote @user
${s.prefix}tagall [text]
${s.prefix}hidetag [text]
${s.prefix}tagadmins
${s.prefix}listadmins
${s.prefix}membercount
${s.prefix}leave
${s.prefix}creategroup <name> | <numbers>

〔 TOOLS 〕
${s.prefix}calc <math>
${s.prefix}reverse <text>
${s.prefix}count <text>
${s.prefix}jid

Note: Group admin commands require the bot to be a group admin.`;

export function createHandler({ sock, startedAt, config }) {
  return async function handleMessage(msg) {
    if (!msg.message || msg.key.fromMe) return;
    const s = getSettings();
    const chat = msg.key.remoteJid;
    const isGroup = chat.endsWith('@g.us');
    const sender = isGroup ? (msg.key.participant || '') : chat;
    const senderNum = digits(sender.split('@')[0]);
    const ownerSet = new Set([config.ownerNumber, ...s.owners].filter(Boolean));
    const isOwner = ownerSet.has(senderNum);
    const text = msg.message.conversation ||
      msg.message.extendedTextMessage?.text ||
      msg.message.imageMessage?.caption ||
      msg.message.videoMessage?.caption || '';
    if (s.autoRead) await sock.readMessages([msg.key]).catch(() => {});
    if (!text.startsWith(s.prefix)) {
      if (isGroup && s.antiLink?.[chat] && /chat\.whatsapp\.com\/[a-zA-Z0-9]+/i.test(text)) {
        const meta = await sock.groupMetadata(chat).catch(() => null);
        const botJid = sock.user?.id?.split(':')[0] + '@s.whatsapp.net';
        const botAdmin = meta?.participants?.some(p => p.id === botJid && (p.admin === 'admin' || p.admin === 'superadmin'));
        const senderAdmin = meta?.participants?.some(p => p.id === sender && (p.admin === 'admin' || p.admin === 'superadmin'));
        if (botAdmin && !senderAdmin) {
          await sock.sendMessage(chat, { delete: msg.key }).catch(() => {});
          await sock.sendMessage(chat, { text: `⚠️ WhatsApp invite link removed. @${senderNum}`, mentions: [sender] });
        }
      }
      return;
    }
    const body = text.slice(s.prefix.length).trim();
    const [rawCmd, ...args] = body.split(/\s+/);
    const cmd = (rawCmd || '').toLowerCase();
    const argText = body.slice(rawCmd.length).trim();
    const reply = (t, extra = {}) => sock.sendMessage(chat, { text: String(t), ...extra }, { quoted: msg });
    const ownerOnly = ['mode','public','private','setprefix','setbotname','setownername','addowner','delowner','listowners','autread','autotyping','restart'];
    if (s.mode === 'private' && !isOwner && !isGroup) return;
    if (ownerOnly.includes(cmd) && !isOwner) return reply('⛔ Owner only command.');
    const requireGroup = () => {
      if (!isGroup) { reply('⚠️ Use this command in a group.'); return false; }
      return true;
    };
    const meta = async () => sock.groupMetadata(chat);
    const botIsAdmin = async (m) => {
      const bot = sock.user?.id?.split(':')[0] + '@s.whatsapp.net';
      return m.participants.some(p => p.id === bot && ['admin','superadmin'].includes(p.admin));
    };
    const senderIsAdmin = async (m) => m.participants.some(p => p.id === sender && ['admin','superadmin'].includes(p.admin));
    const adminAction = async (action, targets) => {
      if (!requireGroup()) return;
      const m = await meta();
      if (!(await senderIsAdmin(m)) && !isOwner) return reply('⛔ Group admins only.');
      if (!(await botIsAdmin(m))) return reply('⚠️ Make the bot a group admin first.');
      if (!targets.length) return reply('⚠️ Mention or reply to a member.');
      await sock.groupParticipantsUpdate(chat, targets, action);
      return reply(`✅ ${action} completed.`);
    };
    try {
      switch (cmd) {
        case 'menu': case 'allmenu': return reply(menu(s));
        case 'ping': return reply(`🏓 Pong! ${Date.now() - (msg.messageTimestamp * 1000 || Date.now())}ms`);
        case 'alive': return reply(`🟢 ${s.botName} is online.`);
        case 'uptime': return reply(`⏳ Uptime: ${Math.floor((Date.now()-startedAt)/3600000)}h ${Math.floor(((Date.now()-startedAt)%3600000)/60000)}m`);
        case 'ram': return reply(`RAM: ${(process.memoryUsage().rss/1024/1024).toFixed(1)} MB / ${(os.totalmem()/1024/1024).toFixed(0)} MB`);
        case 'botinfo': return reply(`👑 ${s.botName}\nNode: ${process.version}\nPlatform: ${process.platform}\nMode: ${s.mode}\nPrefix: ${s.prefix}`);
        case 'profile': return reply(`👤 User: ${senderNum}\nRole: ${isOwner ? 'Owner' : 'User'}\nChat: ${isGroup ? 'Group' : 'Private'}`);
        case 'echo': return reply(argText || 'Usage: .echo hello');
        case 'owner': return reply(`👑 Owner: ${s.ownerName}\nNumber: ${config.ownerNumber || 'Set OWNER_NUMBER in .env'}`);
        case 'mode':
          if (!['public','private'].includes(args[0])) return reply('Usage: .mode public|private');
          updateSettings({ mode: args[0] }); return reply(`✅ Mode set to ${args[0]}.`);
        case 'public': updateSettings({ mode: 'public' }); return reply('✅ Public mode enabled.');
        case 'private': updateSettings({ mode: 'private' }); return reply('🔒 Private mode enabled.');
        case 'setprefix':
          if (!args[0] || args[0].length > 3) return reply('Usage: .setprefix <symbol>');
          updateSettings({ prefix: args[0] }); return reply(`✅ Prefix changed to ${args[0]}`);
        case 'setbotname':
          if (!argText) return reply('Usage: .setbotname <name>');
          updateSettings({ botName: argText }); return reply('✅ Bot name updated.');
        case 'setownername':
          if (!argText) return reply('Usage: .setownername <name>');
          updateSettings({ ownerName: argText }); return reply('✅ Owner name updated.');
        case 'addowner': {
          const n = digits(args[0]); if (!n) return reply('Usage: .addowner 923xxxxxxxxx');
          if (s.owners.includes(n) || n === config.ownerNumber) return reply('Already an owner.');
          updateSettings({ owners: [...s.owners, n] }); return reply(`✅ Added owner ${n}`);
        }
        case 'delowner': {
          const n = digits(args[0]); if (!n) return reply('Usage: .delowner 923xxxxxxxxx');
          updateSettings({ owners: s.owners.filter(x => x !== n) }); return reply(`✅ Removed owner ${n} if present.`);
        }
        case 'listowners': return reply([config.ownerNumber, ...s.owners].filter(Boolean).join('\n') || 'No owner configured.');
        case 'autread':
          if (!['on','off'].includes(args[0])) return reply('Usage: .autread on|off');
          updateSettings({ autoRead: args[0] === 'on' }); return reply(`Auto-read ${args[0]}.`);
        case 'autotyping':
          if (!['on','off'].includes(args[0])) return reply('Usage: .autotyping on|off');
          updateSettings({ autoTyping: args[0] === 'on' }); return reply(`Auto-typing ${args[0]}.`);
        case 'groupinfo': {
          if (!requireGroup()) return;
          const m = await meta();
          return reply(`👥 ${m.subject}\nID: ${m.id}\nMembers: ${m.participants.length}\nDescription: ${m.desc || 'None'}`);
        }
        case 'grouplink': {
          if (!requireGroup()) return;
          const m = await meta();
          if (!(await senderIsAdmin(m)) && !isOwner) return reply('⛔ Group admins only.');
          if (!(await botIsAdmin(m))) return reply('⚠️ Bot must be admin.');
          const code = await sock.groupInviteCode(chat);
          return reply(`🔗 https://chat.whatsapp.com/${code}`);
        }
        case 'revokelink': {
          if (!requireGroup()) return;
          const m = await meta();
          if (!(await senderIsAdmin(m)) && !isOwner) return reply('⛔ Group admins only.');
          if (!(await botIsAdmin(m))) return reply('⚠️ Bot must be admin.');
          await sock.groupRevokeInvite(chat); return reply('✅ Invite link revoked.');
        }
        case 'setgname':
          if (!requireGroup()) return;
          if (!argText) return reply('Usage: .setgname <new name>');
          { const m = await meta(); if (!(await senderIsAdmin(m)) && !isOwner) return reply('⛔ Group admins only.'); if (!(await botIsAdmin(m))) return reply('⚠️ Bot must be admin.'); await sock.groupUpdateSubject(chat, argText); return reply('✅ Group name updated.'); }
        case 'setgdesc':
          if (!requireGroup()) return;
          if (!argText) return reply('Usage: .setgdesc <description>');
          { const m = await meta(); if (!(await senderIsAdmin(m)) && !isOwner) return reply('⛔ Group admins only.'); if (!(await botIsAdmin(m))) return reply('⚠️ Bot must be admin.'); await sock.groupUpdateDescription(chat, argText); return reply('✅ Group description updated.'); }
        case 'lock': case 'locksettings': case 'unlock': case 'unlocksettings':
          if (!requireGroup()) return;
          { const m = await meta(); if (!(await senderIsAdmin(m)) && !isOwner) return reply('⛔ Group admins only.'); if (!(await botIsAdmin(m))) return reply('⚠️ Bot must be admin.');
            const locked = cmd.startsWith('lock');
            await sock.groupSettingUpdate(chat, locked ? 'announcement' : 'not_announcement');
            return reply(locked ? '🔒 Only admins can send messages.' : '🔓 All members can send messages.'); }
        case 'add': {
          if (!requireGroup()) return;
          const n = digits(args[0]); if (!n) return reply('Usage: .add 923xxxxxxxxx');
          return adminAction('add', [jidFromNumber(n)]);
        }
        case 'kick': case 'promote': case 'demote': {
          const targets = getMentioned(msg, msg.message?.extendedTextMessage?.contextInfo?.participant);
          return adminAction(cmd === 'kick' ? 'remove' : cmd, targets);
        }
        case 'tagall': case 'hidetag': case 'tagadmins': case 'listadmins': case 'membercount': {
          if (!requireGroup()) return;
          const m = await meta();
          const admins = m.participants.filter(p => ['admin','superadmin'].includes(p.admin));
          if (cmd === 'membercount') return reply(`👥 Members: ${m.participants.length}`);
          if (cmd === 'listadmins') return reply(`👑 Admins:\n${admins.map(p => `• @${p.id.split('@')[0]}`).join('\n')}`, { mentions: admins.map(p => p.id) });
          const targets = cmd === 'tagadmins' ? admins : m.participants;
          const msgText = cmd === 'tagadmins' ? '📣 Admins' : (argText || '📣 Attention everyone!');
          return sock.sendMessage(chat, { text: `${msgText}\n\n${targets.map(p => `@${p.id.split('@')[0]}`).join(' ')}`, mentions: targets.map(p => p.id) }, { quoted: msg });
        }
        case 'leave':
          if (!requireGroup()) return;
          if (!isOwner) return reply('⛔ Owner only.');
          await reply('👋 Leaving group.');
          return sock.groupLeave(chat);
        case 'creategroup': {
          if (!isOwner) return reply('⛔ Owner only.');
          const [name, nums = ''] = argText.split('|').map(x => x.trim());
          const participants = nums.split(/[\s,]+/).map(digits).filter(n => n.length >= 8).map(jidFromNumber);
          if (!name || !participants.length) return reply('Usage: .creategroup Group Name | 923xxxxxxxxx 923xxxxxxxxx');
          if (participants.length > 100) return reply('Maximum 100 participants per request.');
          const result = await sock.groupCreate(name, participants);
          return reply(`✅ Group created: ${result.subject}\nGroup ID: ${result.id}`);
        }
        case 'antilink':
          if (!requireGroup()) return;
          if (!['on','off'].includes(args[0])) return reply('Usage: .antilink on|off');
          { const m = await meta(); if (!(await senderIsAdmin(m)) && !isOwner) return reply('⛔ Group admins only.'); updateSettings({ antiLink: { ...s.antiLink, [chat]: args[0] === 'on' } }); return reply(`Anti-link ${args[0]}. Bot must be admin to remove links.`); }
        case 'calc':
          try { return reply(`🧮 ${safeCalc(argText)}`); } catch (e) { return reply(`❌ ${e.message}`); }
        case 'reverse': return reply([...argText].reverse().join(''));
        case 'count': return reply(`Characters: ${[...argText].length}\nWords: ${argText.trim() ? argText.trim().split(/\s+/).length : 0}`);
        case 'jid': return reply(`Chat JID: ${chat}\nSender JID: ${sender}`);
        default: return reply(`❔ Unknown command: ${cmd}\nType ${s.prefix}menu`);
      }
    } catch (err) {
      console.error(`Command ${cmd} failed:`, err);
      return reply(`❌ ${cmd} failed: ${err?.message || 'Unknown error'}`);
    }
  };
}
