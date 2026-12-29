/**
 * Lightweight, zero-dependency Telegram Bot API client for MIX-PRO Creative Hub.
 * Server-only: uses TELEGRAM_BOT_TOKEN, TELEGRAM_ALLOWED_CHAT_IDS, and TELEGRAM_WEBHOOK_SECRET.
 */
import { timingSafeEqual } from 'node:crypto';

export interface TelegramUser {
  id: number;
  username?: string;
  first_name?: string;
}

export interface TelegramChat {
  id: number;
  type: string;
  title?: string;
}

export interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: TelegramChat;
  text?: string;
  caption?: string;
}

export interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  message?: TelegramMessage;
  data?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
}

export interface InlineKeyboardButton {
  text: string;
  callback_data?: string;
  url?: string;
}

export function safeSecretEqual(actual: string, expected: string): boolean {
  const a = Buffer.from(actual, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length === 0 || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function getAllowedChatIds(raw = process.env.TELEGRAM_ALLOWED_CHAT_IDS ?? ''): Set<string> {
  return new Set(
    raw
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

export function isChatAllowed(chatId: number | string, rawAllowed = process.env.TELEGRAM_ALLOWED_CHAT_IDS ?? ''): boolean {
  const allowed = getAllowedChatIds(rawAllowed);
  if (allowed.size === 0) return false;
  return allowed.has(String(chatId));
}

export function verifyWebhookSecret(
  headerValue: string | string[] | undefined,
  expected = process.env.TELEGRAM_WEBHOOK_SECRET ?? '',
): boolean {
  const cleanExpected = expected.trim();
  if (!cleanExpected) return false;
  const actual = (Array.isArray(headerValue) ? headerValue[0] : headerValue)?.trim() ?? '';
  return safeSecretEqual(actual, cleanExpected);
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function truncateTelegramText(text: string, maxLen = 3900): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen - 24) + '\n\n<i>...(dipotong)</i>';
}

export function extractFirstUrl(text: string): string | null {
  const match = /https?:\/\/[^\s<>()]+/i.exec(text);
  return match ? match[0].replace(/[.,;!?]+$/, '') : null;
}

async function callTelegramApi(
  method: string,
  payload: Record<string, unknown>,
  token = process.env.TELEGRAM_BOT_TOKEN ?? '',
) {
  const cleanToken = token.trim();
  if (!cleanToken) throw new Error('TELEGRAM_BOT_TOKEN belum dikonfigurasi.');

  const response = await fetch(`https://api.telegram.org/bot${cleanToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
  const body = (await response.json().catch(() => ({}))) as { ok?: boolean; description?: string; result?: unknown };
  if (!response.ok || body.ok === false) {
    throw new Error(`Telegram API ${method} gagal: ${body.description ?? response.status}`);
  }
  return body.result;
}

export async function sendTelegramMessage(
  chatId: number | string,
  htmlText: string,
  options?: {
    inlineKeyboard?: InlineKeyboardButton[][];
    disableWebPagePreview?: boolean;
    token?: string;
  },
) {
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text: truncateTelegramText(htmlText),
    parse_mode: 'HTML',
    disable_web_page_preview: options?.disableWebPagePreview ?? true,
  };
  if (options?.inlineKeyboard?.length) {
    payload.reply_markup = { inline_keyboard: options.inlineKeyboard };
  }
  return callTelegramApi('sendMessage', payload, options?.token);
}

export async function clearTelegramInlineKeyboard(
  chatId: number | string,
  messageId: number,
  token?: string,
) {
  try {
    await callTelegramApi(
      'editMessageReplyMarkup',
      { chat_id: chatId, message_id: messageId, reply_markup: { inline_keyboard: [] } },
      token,
    );
  } catch {
    // Non-fatal if message is already edited or too old.
  }
}

export async function answerTelegramCallback(
  callbackQueryId: string,
  text: string,
  token?: string,
) {
  return callTelegramApi(
    'answerCallbackQuery',
    { callback_query_id: callbackQueryId, text: text.slice(0, 180) },
    token,
  );
}

export async function broadcastToAllowedChats(
  htmlText: string,
  options?: { inlineKeyboard?: InlineKeyboardButton[][]; token?: string; rawAllowed?: string },
) {
  const chats = [...getAllowedChatIds(options?.rawAllowed)];
  if (!chats.length) throw new Error('TELEGRAM_ALLOWED_CHAT_IDS kosong.');
  const results = await Promise.allSettled(
    chats.map((chatId) =>
      sendTelegramMessage(chatId, htmlText, {
        inlineKeyboard: options?.inlineKeyboard,
        token: options?.token,
      }),
    ),
  );
  return {
    total: chats.length,
    sent: results.filter((r) => r.status === 'fulfilled').length,
    failed: results.filter((r) => r.status === 'rejected').length,
  };
}
