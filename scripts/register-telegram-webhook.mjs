/**
 * Helper 1-klik untuk mendaftarkan & memverifikasi Webhook Bot Telegram MIX-PRO.
 *
 * Cara pakai:
 *   node scripts/register-telegram-webhook.mjs https://domain-vercel-kamu.vercel.app
 *
 * Membaca TELEGRAM_BOT_TOKEN dan TELEGRAM_WEBHOOK_SECRET dari environment atau .env.local.
 */
import fs from 'node:fs';
import path from 'node:path';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return {};
  const map = {};
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const idx = trimmed.indexOf('=');
    map[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim();
  }
  return map;
}

const fileEnv = loadEnvLocal();
const token = (process.env.TELEGRAM_BOT_TOKEN || fileEnv.TELEGRAM_BOT_TOKEN || '').trim();
const secret = (process.env.TELEGRAM_WEBHOOK_SECRET || fileEnv.TELEGRAM_WEBHOOK_SECRET || '').trim();
const baseUrl = (process.argv[2] || process.env.MIXPRO_BASE_URL || '').trim().replace(/\/+$/, '');

if (!baseUrl || !/^https:\/\//i.test(baseUrl)) {
  console.error('Error: Masukkan URL HTTPS Vercel MIX-PRO.\nContoh: node scripts/register-telegram-webhook.mjs https://mix-pro.vercel.app');
  process.exit(1);
}
if (!token) {
  console.error('Error: TELEGRAM_BOT_TOKEN belum diisi di environment atau .env.local.');
  process.exit(1);
}
if (!secret) {
  console.error('Error: TELEGRAM_WEBHOOK_SECRET belum diisi di environment atau .env.local.');
  process.exit(1);
}

const webhookUrl = `${baseUrl}/api/telegram-webhook`;

const setRes = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    url: webhookUrl,
    secret_token: secret,
    allowed_updates: ['message', 'callback_query'],
  }),
});
const setJson = await setRes.json();
console.log('[setWebhook]', setJson);

const infoRes = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`);
const infoJson = await infoRes.json();
console.log('[getWebhookInfo]', infoJson);

if (!setJson.ok) {
  process.exit(1);
}
console.log('\nSELESAI! Sekarang buka Bot Telegram kamu lalu ketik /chatid, /status, dan /analisa.');
