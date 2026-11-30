const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const express = require('express');
const pino = require('pino');
const app = express();
const PORT = process.env.PORT || 3000;
app.get('/', (req, res) => res.send('Bot is online!'));
app.listen(PORT, () => console.log('Server on ' + PORT));
const MY_NUMBER = '254728230047@s.whatsapp.net';
async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth');
    const { version } = await fetchLatestBaileysVersion();
    const sock = makeWASocket({ version, auth: state, logger: pino({ level: 'silent' }), printQRInTerminal: false, browser: ['Baileys Bot', 'Chrome', '1.0'] });
    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            if (shouldReconnect) startBot();
        } else if (connection === 'open') { console.log('BOT CONNECTED! ONLINE!'); }
    });
    if (!sock.authState.creds.registered) {
        const phoneNumber = '254728230047';
        setTimeout(async () => {
            try { const code = await sock.requestPairingCode(phoneNumber); console.log('=== PAIRING CODE: ' + code + ' ==='); }
            catch (e) { console.log('Pairing error:', e.message); }
        }, 3000);
    }
    sock.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0];
        if (!msg.message || msg.key.fromMe) return;
        const from = msg.key.remoteJid;
        if (from === 'status@broadcast') return;
        const viewOnce = msg.message.viewOnceMessage || msg.message.viewOnceMessageV2 || msg.message.viewOnceMessageV2Extension;
        if (viewOnce) {
            try {
                const inner = viewOnce.message;
                const type = Object.keys(inner)[0];
                const mediaMsg = inner[type];
                const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
                const stream = await downloadContentFromMessage(mediaMsg, type.replace('Message', ''));
                let buffer = Buffer.from([]);
                for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
                const senderName = msg.pushName || 'Someone';
                await sock.sendMessage(MY_NUMBER, { text: `View Once from ${senderName}:` });
                if (type === 'imageMessage') await sock.sendMessage(MY_NUMBER, { image: buffer, caption: 'View Once saved' });
                else await sock.sendMessage(MY_NUMBER, { video: buffer, caption: 'View Once saved' });
            } catch (e) { console.log('View Once error: ' + e.message); }
            return;
        }
        const text = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
        const body = text.toLowerCase().trim();
        if (body === 'hi' || body === 'hello') await sock.sendMessage(from, { text: 'hi' });
        else if (body === 'ping') await sock.sendMessage(from, { text: 'pong' });
        else if (body === '!menu') await sock.sendMessage(from, { text: 'MY MENU\n1. !price\n2. !location' });
    });
}
startBot();
