/**
 * 2-Way Telegram Bot Webhook for MIX-PRO Creative Hub + AI Gemini.
 *
 * Commands:
 *   /start, /help            -> panduan perintah bot
 *   /status                  -> ringkasan antrean produksi & tugas telat hari ini
 *   /analisa                 -> analisa eksekutif AI Gemini dari data live Supabase
 *   /ide <url> [catatan]     -> skor S-Tier Gemini + simpan otomatis ke Bank Ide MIX-PRO
 *   /script <topik / url>    -> buat naskah Stealth Twist / Multi-Channel 35-50 detik
 *   (atau cukup paste link YouTube/TikTok/IG langsung di chat!)
 *
 * Inline callbacks:
 *   approve_task:<uuid>      -> ACC tugas dari Review -> Ready (Siap Tayang)
 *   revise_task:<uuid>       -> Kembalikan tugas Review -> Doing (Revisi)
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  applyTaskDecisionFromTelegram,
  collectCreativeSnapshot,
  getSupabaseAdmin,
  logAiReportSafe,
  saveScoredIdeaToBank,
} from '../server/creativeAutomation.js';
import {
  analyzeChannelPerformance,
  generateVideoScript,
  scoreReferenceIdea,
} from '../server/geminiCreative.js';
import {
  answerTelegramCallback,
  escapeHtml,
  extractFirstUrl,
  isChatAllowed,
  sendTelegramMessage,
  verifyWebhookSecret,
  type TelegramUpdate,
} from '../server/telegramBot.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function formatHelpMessage(): string {
  return [
    '<b>MIX-PRO Creative AI Bot</b>',
    'Perintah yang tersedia:',
    '• <code>/status</code> — Ringkasan antrean tugas, review &amp; deadline hari ini',
    '• <code>/analisa</code> — Laporan analisa AI Gemini lintas akun &amp; kampanye',
    '• <code>/ide &lt;link&gt; [catatan]</code> — Seleksi ketat S-Tier + simpan ke Bank Ide',
    '• <code>/script &lt;topik atau link&gt;</code> — Generate naskah video 35–50 detik',
    '',
    '<i>Tips: Kamu juga bisa langsung paste link YouTube Shorts / TikTok / IG Reels di chat untuk otomatis dinilai Gemini!</i>',
  ].join('\n');
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!verifyWebhookSecret(req.headers['x-telegram-bot-api-secret-token'])) {
    return res.status(401).json({ error: 'Secret webhook Telegram tidak valid.' });
  }

  const update = (req.body ?? {}) as TelegramUpdate;

  try {
    // 1. Handle Inline Approval Buttons (ACC / Revisi)
    if (update.callback_query) {
      const cb = update.callback_query;
      const chatId = cb.message?.chat.id;
      if (!chatId || !isChatAllowed(chatId)) {
        await answerTelegramCallback(cb.id, 'Akses ditolak.');
        return res.status(200).json({ ok: true });
      }
      const [verb, taskId] = String(cb.data ?? '').split(':');
      if ((verb === 'approve_task' || verb === 'revise_task') && UUID_PATTERN.test(taskId ?? '')) {
        const admin = getSupabaseAdmin();
        const actor = cb.from.username ? `@${cb.from.username}` : cb.from.first_name ?? 'Owner';
        const updated = await applyTaskDecisionFromTelegram(
          admin,
          taskId,
          verb === 'approve_task' ? 'approve' : 'revise',
          actor,
        );
        const label = updated.status === 'ready' ? '✅ ACC Siap Tayang' : '🔁 Diminta Revisi';
        await answerTelegramCallback(cb.id, `${label}: ${updated.title}`);
        await sendTelegramMessage(
          chatId,
          `${label}\n<b>${escapeHtml(updated.title)}</b>\nStatus MIX-PRO diperbarui ke <code>${updated.status}</code>.`,
        );
      } else {
        await answerTelegramCallback(cb.id, 'Aksi tidak dikenal.');
      }
      return res.status(200).json({ ok: true });
    }

    // 2. Handle Chat Messages & Commands
    const msg = update.message;
    if (!msg) return res.status(200).json({ ok: true });

    const chatId = msg.chat.id;
    const rawText = (msg.text ?? msg.caption ?? '').trim();
    if (!rawText) return res.status(200).json({ ok: true });

    // Allow `/chatid` even before TELEGRAM_ALLOWED_CHAT_IDS is configured so owner can grab their Chat ID easily
    if (/^\/chatid\b/i.test(rawText)) {
      await sendTelegramMessage(
        chatId,
        `Chat ID kamu: <code>${chatId}</code>\nMasukkan angka ini ke env <code>TELEGRAM_ALLOWED_CHAT_IDS</code> di Vercel &amp; <code>.env.local</code>.`,
      );
      return res.status(200).json({ ok: true });
    }

    if (!isChatAllowed(chatId)) {
      await sendTelegramMessage(
        chatId,
        `Akses belum diizinkan untuk chat ini (<code>${chatId}</code>). Tambahkan ke <code>TELEGRAM_ALLOWED_CHAT_IDS</code>.`,
      );
      return res.status(200).json({ ok: true });
    }

    if (/^\/(start|help)\b/i.test(rawText)) {
      await sendTelegramMessage(chatId, formatHelpMessage());
      return res.status(200).json({ ok: true });
    }

    const admin = getSupabaseAdmin();

    if (/^\/status\b/i.test(rawText)) {
      const { payload, reviewTasks, overdueTasks } = await collectCreativeSnapshot(admin);
      const t = payload.tasks;
      const lines = [
        `<b>📊 Status MIX-PRO (${escapeHtml(payload.generatedAtWib)})</b>`,
        `• Total Tugas Aktif: <b>${t.total}</b>`,
        `• Antrean: ${t.todo} | Dikerjakan: ${t.doing} | <b>Review: ${t.review}</b>`,
        `• Siap Tayang: <b>${t.ready}</b> | Selesai: ${t.done} | Hambatan: ${t.blocked}`,
        `• Lewat Deadline: <b>${t.overdue}</b> | Akun Aktif: <b>${payload.accounts.length}</b>`,
      ];
      if (reviewTasks.length) {
        lines.push('', '<b>Menunggu Review:</b>');
        for (const r of reviewTasks.slice(0, 5)) {
          lines.push(`• ${escapeHtml(r.title)} (${escapeHtml(r.platform)})`);
        }
      }
      if (overdueTasks.length) {
        lines.push('', '<b>⚠️ Lewat Deadline:</b>');
        for (const o of overdueTasks.slice(0, 5)) {
          lines.push(`• ${escapeHtml(o.title)} (due ${escapeHtml(o.due_on ?? '-')})`);
        }
      }
      const firstReview = reviewTasks[0];
      await sendTelegramMessage(chatId, lines.join('\n'), {
        inlineKeyboard: firstReview
          ? [[
              { text: `✅ ACC: ${firstReview.title.slice(0, 22)}`, callback_data: `approve_task:${firstReview.id}` },
              { text: '🔁 Revisi', callback_data: `revise_task:${firstReview.id}` },
            ]]
          : undefined,
      });
      return res.status(200).json({ ok: true });
    }

    if (/^\/analisa\b/i.test(rawText)) {
      await sendTelegramMessage(chatId, '🤖 <i>Gemini sedang menganalisa data akun &amp; produksi MIX-PRO...</i>');
      const { payload } = await collectCreativeSnapshot(admin);
      const analysis = await analyzeChannelPerformance(payload);
      await logAiReportSafe(admin, {
        report_kind: 'performance_analysis',
        source_channel: 'telegram',
        summary: `[${analysis.health_status}] ${analysis.headline}`,
        payload: { snapshot: payload, analysis },
      });

      const lines = [
        `<b>🧠 Analisa AI Gemini — ${escapeHtml(analysis.health_status)}</b>`,
        `<i>${escapeHtml(analysis.headline)}</i>`,
        '',
        '<b>🏆 Pemenang / Progres Baik:</b>',
        ...analysis.top_wins.map((x) => `• ${escapeHtml(x)}`),
        '',
        '<b>⚠️ Hambatan / Risiko:</b>',
        ...analysis.bottlenecks.map((x) => `• ${escapeHtml(x)}`),
        '',
        '<b>🚀 Rekomendasi Scale:</b>',
        ...analysis.scale_actions.map((x) => `• ${escapeHtml(x)}`),
        '',
        '<b>🎯 3 Prioritas Hari Ini:</b>',
        ...analysis.next_3_priorities.map((x, idx) => `${idx + 1}. ${escapeHtml(x)}`),
      ];
      await sendTelegramMessage(chatId, lines.join('\n'));
      return res.status(200).json({ ok: true });
    }

    if (/^\/script\b/i.test(rawText)) {
      const topic = rawText.replace(/^\/script\s*/i, '').trim();
      if (!topic) {
        await sendTelegramMessage(chatId, 'Contoh: <code>/script Ninja pengangguran diremehkan — twist Bakso Urat Gimbal</code>');
        return res.status(200).json({ ok: true });
      }
      const url = extractFirstUrl(topic) ?? undefined;
      const script = await generateVideoScript({
        topicOrTitle: topic,
        sourceUrl: url,
        mode: 'bakso_ujo_stealth',
      });
      await logAiReportSafe(admin, {
        report_kind: 'video_script',
        source_channel: 'telegram',
        summary: `Script Telegram: ${script.title}`,
        payload: script,
      });
      const lines = [
        `<b>🎬 Naskah Stealth (${script.estimated_duration_sec}s | VO: ${escapeHtml(script.recommended_voice)})</b>`,
        `<b>Judul:</b> ${escapeHtml(script.title)}`,
        `<b>Sudut Twist:</b> ${escapeHtml(script.twist_angle)} | <b>Anchor Cut:</b> <code>${escapeHtml(script.twist_anchor_word)}</code>`,
        '',
        '<b>Act 1 (Hook &amp; Cerita):</b>',
        ...script.act1_lines.map((l) => `• ${escapeHtml(l)}`),
        '',
        '<b>Act 2 (Stealth Twist):</b>',
        ...script.act2_lines.map((l) => `• ${escapeHtml(l)}`),
        '',
        `<b>Caption:</b> ${escapeHtml(script.caption_hook)}`,
      ];
      await sendTelegramMessage(chatId, lines.join('\n'));
      return res.status(200).json({ ok: true });
    }

    // `/ide <link> [catatan]` OR any direct pasted YouTube/TikTok/IG URL
    const detectedUrl = extractFirstUrl(rawText);
    if (/^\/ide\b/i.test(rawText) || detectedUrl) {
      const cleaned = rawText.replace(/^\/ide\s*/i, '').trim();
      const notes = detectedUrl ? cleaned.replace(detectedUrl, '').trim() : cleaned;
      const title = notes || detectedUrl || 'Referensi Video Baru';

      const result = await scoreReferenceIdea({
        title,
        url: detectedUrl ?? undefined,
        notes: notes || undefined,
      });

      let savedLine = '❌ <i>Tidak disimpan ke Bank Ide karena status REJECT.</i>';
      if (result.verdict !== 'REJECT') {
        const saved = await saveScoredIdeaToBank(admin, {
          url: detectedUrl ?? undefined,
          title,
          scoreResult: result,
        });
        savedLine = `✅ <b>Tersimpan di Bank Ide MIX-PRO:</b> <code>${escapeHtml(saved.title)}</code>`;
      }

      await logAiReportSafe(admin, {
        report_kind: 'idea_score',
        source_channel: 'telegram',
        summary: `[${result.verdict} ${result.score}] ${title}`,
        payload: result,
      });

      const lines = [
        `<b>🎯 Kurasi Ketat AI Gemini: ${escapeHtml(result.verdict)} (${result.score}/100)</b>`,
        `• Hook 3s: ${result.hook_3s_score}/30 | Tension: ${result.plot_tension_score}/30`,
        `• Appetite-Safe Halal: <b>${result.appetite_safe_halal ? 'AMAN' : 'TIDAK AMAN F&amp;B'}</b>`,
        `• Klaster Cocok: <code>${escapeHtml(result.recommended_cluster)}</code>`,
        `• Alasan: ${escapeHtml(result.reason)}`,
        '',
        '<b>Opsi Pivot / Hook:</b>',
        ...result.twist_options.map(
          (o, idx) => `${idx + 1}. <b>${escapeHtml(o.angle)}</b> (VO: ${escapeHtml(o.recommended_voice)})\n   <i>"${escapeHtml(o.pivot_line)}"</i>`,
        ),
        '',
        savedLine,
      ];
      await sendTelegramMessage(chatId, lines.join('\n'));
      return res.status(200).json({ ok: true });
    }

    await sendTelegramMessage(chatId, formatHelpMessage());
    return res.status(200).json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan internal.';
    const fallbackChat = update.message?.chat.id ?? update.callback_query?.message?.chat.id;
    if (fallbackChat && isChatAllowed(fallbackChat)) {
      await sendTelegramMessage(fallbackChat, `⚠️ Error: ${escapeHtml(message)}`).catch(() => {});
    }
    return res.status(200).json({ ok: false, error: message });
  }
}
