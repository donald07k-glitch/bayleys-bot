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
        console.log('=== MESSAGE RECEIVED ===');
        const msg = messages[0];
        console.log('FROM:', msg.key.remoteJid, 'FROM ME?', msg.key.fromMe);
        if (!msg.message || msg.key.fromMe) return;
        const from = msg.key.remoteJid;
        if (from === 'status@broadcast') return;
        const viewOnce = msg.message.viewOnceMessage || msg.message.viewOnceMessageV2 || msg.message.viewOnceMessageV2Extension;
        if (viewOnce) {
            try {
                console.log('VIEW ONCE DETECTED!');
                const inner = viewOnce.message;
                const type = Object.keys(inner)[0];
                const mediaMsg = inner[type];
                const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
                const stream = await downloadContentFromMessage(mediaMsg, type.replace('Message', ''));
                let buffer = Buffer.from([]);
                for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
                const senderName = msg.pushName || 'Someone';
                await sock.sendMessage(MY_NUMBER, { text: `View Once from ${senderName}:` });
                if (type === 'imageMessage') {
                    await sock.sendMessage(MY_NUMBER, { image: buffer, caption: 'View Once saved' });
                } else {
                    await sock.sendMessage(MY_NUMBER, { video: buffer, caption: 'View Once saved' });
                }
                console.log('View Once forwarded!');
            } catch (e) {
                console.log('View Once error: ' + e.message);
            }
            return;
        }
        const text = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
        console.log('TEXT:', text);
        const body = text.toLowerCase().trim();
        if (body === 'hi' || body === 'hello' || body === 'hey') {
            console.log('Replying hi to', from);
            await sock.sendMessage(from, { text: 'hi' });
        }
        else if (body === 'ping') {
            await sock.sendMessage(from, { text: 'pong' });
        }
        else if (body === '!menu') {
            await sock.sendMessage(from, { text: 'MY MENU\n\n1. !price - Price List\n2. !location - Location\n3. !contact - Contact\n4. !joke - Joke\n5. !time - Time' });
        }
        else if (body === '!price') {
            await sock.sendMessage(from, { text: 'PRICE LIST\n- Item 1: Ksh 500\n- Item 2: Ksh 1000' });
        }
    });
}
startBot();
