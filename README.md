# 👑 SHERRI MD BOT

Node.js 20 WhatsApp multi-device bot with **QR and pairing-code login**.

> Important: This project uses the unofficial Baileys WhatsApp Web protocol. It is not affiliated with or endorsed by WhatsApp/Meta. Unofficial automation can violate WhatsApp terms and may result in temporary or permanent account restrictions. Use a number you control, follow local law and WhatsApp policies, and never share your session folder.

## Requirements
- Node.js 20+
- A WhatsApp account on a phone
- Internet connection

## Install
```bash
npm install
cp .env.example .env
```
Edit `.env` and set `OWNER_NUMBER` to your own number, country code included, digits only. Example Pakistan: `923001234567`.

## Start
```bash
npm start
```
At startup choose:
- `1` for QR code (scan from WhatsApp > Linked devices)
- `2` for 8-digit pairing code (enter your WhatsApp number when prompted)

Keep `auth_info/` private. It contains login credentials. Do not upload it or send it to anyone.

## Commands
All commands use `.` by default. Send `.menu` in a chat.

### Core
- `.menu`, `.allmenu`, `.ping`, `.alive`, `.uptime`, `.ram`, `.botinfo`, `.profile`, `.echo <text>`

### Owner
- `.owner`, `.mode public|private`, `.setprefix <symbol>`, `.setbotname <name>`, `.setownername <name>`, `.addowner <number>`, `.delowner <number>`, `.listowners`
- `.autread on|off` (message read receipts), `.autotyping on|off` (typing presence where supported)

### Group (admin permissions required for moderation)
- `.groupinfo`, `.grouplink`, `.revokelink`, `.setgname <name>`, `.setgdesc <description>`
- `.lock`, `.unlock`, `.locksettings`, `.unlocksettings`
- `.add <number>`, `.kick @user`, `.promote @user`, `.demote @user`
- `.tagall [message]`, `.hidetag [message]`, `.tagadmins`, `.listadmins`, `.membercount`
- `.leave`, `.creategroup <group name> | <number> [number...]`
- `.antilink on|off` (basic invite-link moderation; deletes matching message and warns)

### Utilities (local)
- `.calc <expression>` (safe basic arithmetic only)
- `.reverse <text>`, `.count <text>`, `.jid` (show current chat JID)

## Group creation example
In a private chat with the bot (owner only):
```text
.creategroup Sherri Friends | 923001234567 923009876543
```
Numbers must include country code, digits only. The bot account is added as a participant. WhatsApp may reject invalid numbers or restrict group creation. Group creation is only performed when you explicitly issue the command.

## Notes / limitations
- Group actions work only where the connected account has the required WhatsApp admin rights.
- `.add`, `.kick`, `.promote`, `.demote`, invite links and group settings depend on WhatsApp permissions and participant eligibility.
- WhatsApp Channels, premium-only features, media downloaders, AI/image generation, anti-call, anti-delete, bulk broadcasts and many commands in the reference menu need separate APIs, permissions or careful implementation. They are not falsely advertised as working in this starter.
- This is a starter project, not a guarantee of uninterrupted operation. Test in a private group first.
