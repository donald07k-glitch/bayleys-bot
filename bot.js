const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const express = require('express');
const pino = require('pino');

const app = express();
const PORT = process.env.PORT || 3000;
app.get('/', (req, res) => res.send('Bot is online!'));
app.listen(PORT, () => console.log('Server on ' + PORT));

const MY_NUMBER = '254728230047@s.whatsapp.net';

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth2');
    const { version } = await fetchLatestBaileysVersion();
    const sock = makeWASocket({
        version,
        auth: state,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: true,
        browser: ['Baileys Bot', 'Chrome', '1.0']
    });
    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;
        if (qr) {
            console.log('=== SCAN THIS QR LINK ===');
            console.log('https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=' + encodeURIComponent(qr));
        }
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('Connection closed, reconnecting:', shouldReconnect);
            if (shouldReconnect) startBot();
        } else if (connection === 'open') {
            console.log('BOT CONNECTED! ONLINE!');
        }
    });
    sock.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0];
        if (!msg.message || msg.key.fromMe) return;
        const from = msg.key.remoteJid;
        const fromAlt = msg.key.remoteJidAlt || from;
        console.log('=== MESSAGE RECEIVED === FROM:', from, 'ALT:', fromAlt);
        if (from === 'status@broadcast') return;
        const text = msg.message.conversation || msg.message.extendedTextMessage?.text || msg.message.imageMessage?.caption || '';
        console.log('TEXT:', JSON.stringify(text));
        const body = text.toLowerCase().trim();
        if (body === 'hi' || body === 'hello' || body === 'hey' || body === 'ping') {
            try {
                console.log('TRYING TO REPLY TO:', from);
                await sock.sendMessage(from, { text: 'hi - bot is working' });
                console.log('REPLY SENT SUCCESSFULLY');
            } catch (e) {
                console.log('SEND FAILED TO:', from, 'ERROR:', e.message);
                try {
                    console.log('TRYING ALT JID:', fromAlt);
                    await sock.sendMessage(fromAlt, { text: 'hi - bot is working' });
                    console.log('REPLY SENT VIA ALT');
                } catch (e2) {
                    console.log('ALT ALSO FAILED:', e2.message);
                }
            }
        }
    });
}
startBot();
