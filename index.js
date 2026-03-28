require('dotenv').config();
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const qrcode = require('qrcode-terminal');
const { createClient } = require('@supabase/supabase-js');
const { processMessage } = require('./claudeProcessor');
const { logToSupabase }  = require('./supabaseLogger');

// ─── CONFIG ──────────────────────────────────────────────────────────────────

const CONFIG = {
    // Group filter mode: 'allowlist' (only these groups) or 'blocklist' (all except these)
    groupFilterMode: 'allowlist',

    // Group JIDs to allow or block (e.g. '1234567890-1234567890@g.us')
    filteredGroups: [
        '120363426583814422@g.us',  // IT Trial
    ],

    // Also handle DMs? (true/false)
    includeDMs: false,
};

// ─── SUPABASE ─────────────────────────────────────────────────────────────────

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function isGroupAllowed(jid) {
    if (CONFIG.groupFilterMode === 'allowlist') {
        return CONFIG.filteredGroups.includes(jid);
    } else {
        return !CONFIG.filteredGroups.includes(jid);
    }
}

function extractText(msg) {
    return (
        msg.message?.conversation ||
        msg.message?.extendedTextMessage?.text ||
        msg.message?.imageMessage?.caption ||
        msg.message?.videoMessage?.caption ||
        msg.message?.documentMessage?.caption ||
        null
    );
}

function getMessageType(msg) {
    const types = Object.keys(msg.message || {});
    return types[0] || 'unknown';
}

function jidToPhone(jid) {
    if (!jid) return null;
    // '919650600701@s.whatsapp.net' → '+919650600701'
    return '+' + jid.replace(/@.+$/, '');
}

async function pushToSupabase(record) {
    const { error } = await supabase.from('whatsapp_messages').insert([record]);
    if (error) {
        console.error('❌ Supabase insert error:', error.message);
    } else {
        console.log('✅ Pushed to Supabase:', record.message_id);
    }
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────

async function connectToWhatsApp() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info');
    const { version } = await fetchLatestBaileysVersion();
    console.log(`Using WA version: ${version.join('.')}`);

    const sock = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
        if (qr) {
            console.log('\n📱 Scan this QR code with WhatsApp:\n');
            qrcode.generate(qr, { small: true });
        }
        if (connection === 'open') {
            console.log('\n✅ Connected to WhatsApp!\n');
        }
        if (connection === 'close') {
            const reason = new Boom(lastDisconnect?.error)?.output?.statusCode;
            console.log('Connection closed. Reason:', reason);
            if (reason === DisconnectReason.loggedOut) {
                console.log('Logged out. Delete auth_info folder and restart.');
            } else if (reason !== DisconnectReason.connectionReplaced) {
                console.log('Reconnecting...');
                connectToWhatsApp();
            }
        }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;

        for (const msg of messages) {
            if (msg.key.fromMe) continue;

            const jid      = msg.key.remoteJid;
            const isGroup  = jid.endsWith('@g.us');

            // ── Apply group/DM filters ────────────────────────────────────
            if (isGroup && !isGroupAllowed(jid)) {
                console.log(`⏭️  Skipped group: ${jid}`);
                continue;
            }
            if (!isGroup && !CONFIG.includeDMs) continue;

            const sender      = isGroup ? msg.key.participant : jid;
            const senderPhone = jidToPhone(sender);
            const senderName  = msg.pushName || senderPhone || 'Unknown';
            const text        = extractText(msg);
            const msgType     = getMessageType(msg);
            const timestamp   = new Date(msg.messageTimestamp * 1000).toISOString();

            // ── Resolve human-readable group name ─────────────────────────
            let groupName = jid;
            if (isGroup) {
                try {
                    const meta = await sock.groupMetadata(jid);
                    groupName = meta.subject || jid;
                } catch (_) { /* fall back to JID */ }
            }

            // ── Console log ───────────────────────────────────────────────
            console.log(`\n[${timestamp}]`);
            console.log(`  Chat   : ${groupName}`);
            console.log(`  Sender : ${senderName} (${senderPhone})`);
            console.log(`  Type   : ${msgType}`);
            console.log(`  Text   : ${text || '[no text]'}`);

            // ── 1. Raw message → whatsapp_messages (original table) ───────
            const record = {
                message_id:   msg.key.id,
                chat_jid:     jid,
                sender_jid:   sender,
                sender_phone: senderPhone,
                is_group:     isGroup,
                message_type: msgType,
                body:         text,
                timestamp,
                metadata: {
                    push_name:         senderName,
                    group_name:        groupName,
                    has_media:         !!(msg.message?.imageMessage || msg.message?.videoMessage || msg.message?.documentMessage),
                    quoted_message_id: msg.message?.extendedTextMessage?.contextInfo?.stanzaId || null,
                    device_type:       msg.key.id?.startsWith('3A') ? 'mobile' : 'web',
                },
            };
            await pushToSupabase(record);

            // ── 2. Claude maritime extraction → CRM tables ────────────────
            // Runs async — won't block or crash the main message loop
            if (text && text.trim().length >= 5) {
                processMessage({ text, senderName, senderPhone, groupName, timestamp })
                    .then(result => {
                        if (!result) return;
                        console.log(`  🤖 Claude → [${result.message_type}] ${result.summary}`);
                        return logToSupabase(supabase, result);
                    })
                    .catch(err => console.error('  ❌ Claude pipeline error:', err.message));
            }
        }
    });
}

connectToWhatsApp();
