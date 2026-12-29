/**
 * 2-Way Telegram Bot Webhook for MIX-PRO Creative Hub + AI Gemini.
 *
 * Commands:
 *   /start, /help            -> panduan perintah bot
 *   /status                  -> ringkasan antrean produksi, render, & tombol ACC (hingga 3 review)
 *   /analisa                 -> analisa eksekutif AI Gemini dari data live Supabase
 *   /jobs                    -> cek status antrean render Remotion + ElevenLabs v4
 *   /ide <url> [catatan]     -> auto-ambil judul oEmbed + skor S-Tier Gemini + simpan ke Bank Ide
 *   /script [mode] <topik>   -> buat naskah 35-50 detik (bakso_ujo_stealth | alur_film | edukasi_3d | motivasi_story)
 *   (atau langsung paste link YouTube Shorts / TikTok / IG Reels di chat!)
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  applyTaskDecisionFromTelegram,
  collectCreativeSnapshot,
  getSupabaseAdmin,
  listRenderJobs,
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
  clearTelegramInlineKeyboard,
  escapeHtml,
  extractFirstUrl,
  isChatAllowed,
  sendTelegramMessage,
  verifyWebhookSecret,
  type TelegramUpdate,
} from '../server/telegramBot.js';
import { resolveVideoReferenceMetadata } from '../server/urlMetadata.js';

export const config = { maxDuration: 60 };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SCRIPT_MODES = ['bakso_ujo_stealth', 'alur_film', 'edukasi_3d', 'motivasi_story'] as const;

function formatHelpMessage(): string {
  return [
    '<b>GG CREATIVE AI · MIX-PRO Bot</b>',
    'Perintah yang tersedia:',
    '• <code>/status</code> — Ringkasan tugas, review &amp; tombol ACC langsung',
    '• <code>/analisa</code> — Analisa eksekutif AI Gemini lintas multi-akun &amp; iklan',
    '• <code>/jobs</code> — Pantau antrean render video (Remotion + Eleven v4)',
    '• <code>/ide &lt;link&gt; [catatan]</code> — Auto-judul + skor ketat S-Tier → Bank Ide',
    '• <code>/script [mode] &lt;topik/link&gt;</code> — Buat naskah 35–50 detik',
    '  <i>Mode opsional: bakso_ujo_stealth, alur_film, edukasi_3d, motivasi_story</i>',
    '',
    '<i>Tips: Paste langsung link YouTube Shorts / TikTok / IG Reels untuk otomatis dinilai Gemini!</i>',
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
        if (cb.message?.message_id) {
          await clearTelegramInlineKeyboard(chatId, cb.message.message_id);
        }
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

    if (/^\/chatid\b/i.test(rawText)) {
      await sendTelegramMessage(
        chatId,
        `Chat ID kamu: <code>${chatId}</code>\nMasukkan ke <code>TELEGRAM_ALLOWED_CHAT_IDS</code> di Vercel.`,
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
        `• Tugas Aktif: <b>${t.total}</b> (Antrean: ${t.todo} · Dikerjakan: ${t.doing} · <b>Review: ${t.review}</b>)`,
        `• Siap Tayang: <b>${t.ready}</b> · Selesai: ${t.done} · Hambatan: ${t.blocked} · Terlambat: <b>${t.overdue}</b>`,
        `• Akun Aktif: <b>${payload.accounts.length}</b> · Ide S-Tier: <b>${payload.ideasBacklog.prioritized}</b>`,
        `• Antrean Render: ${payload.renderJobs.queued} antre · ${payload.renderJobs.rendering} proses · ${payload.renderJobs.completed} selesai`,
      ];
      if (reviewTasks.length) {
        lines.push('', '<b>👀 Menunggu Review:</b>');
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
      const inlineKeyboard = reviewTasks.slice(0, 3).map((item) => [
        { text: `✅ ACC: ${item.title.slice(0, 20)}`, callback_data: `approve_task:${item.id}` },
        { text: '🔁 Revisi', callback_data: `revise_task:${item.id}` },
      ]);
      await sendTelegramMessage(chatId, lines.join('\n'), {
        inlineKeyboard: inlineKeyboard.length ? inlineKeyboard : undefined,
      });
      return res.status(200).json({ ok: true });
    }

    if (/^\/jobs\b/i.test(rawText)) {
      const jobs = (await listRenderJobs(admin, { limit: 10 })) as Array<{
        status: string;
        mode: string;
        voice_id: string;
        output_video_url: string;
        task?: { title?: string } | Array<{ title?: string }> | null;
      }>;
      if (!jobs.length) {
        await sendTelegramMessage(chatId, '🎬 <b>Antrean Render Kosong</b>\nBuat naskah di AI Gemini MIX-PRO lalu klik <i>Antrekan Render</i>.');
        return res.status(200).json({ ok: true });
      }
      const lines = ['<b>🎬 Antrean Render Video MIX-PRO (10 Terbaru)</b>'];
      for (const j of jobs) {
        const taskObj = Array.isArray(j.task) ? j.task[0] : j.task;
        const title = taskObj?.title ?? 'Tugas Render';
        lines.push(
          `• [<code>${escapeHtml(j.status)}</code>] <b>${escapeHtml(title)}</b> (${escapeHtml(j.mode)} · VO: ${escapeHtml(j.voice_id)})${j.output_video_url ? `\n  🔗 ${escapeHtml(j.output_video_url)}` : ''}`,
        );
      }
      await sendTelegramMessage(chatId, lines.join('\n'));
      return res.status(200).json({ ok: true });
    }

    if (/^\/analisa\b/i.test(rawText)) {
      await sendTelegramMessage(chatId, '🤖 <i>Gemini sedang menganalisa data multi-akun, tugas &amp; performa MIX-PRO...</i>');
      const { payload } = await collectCreativeSnapshot(admin);
      const analysis = await analyzeChannelPerformance(payload);
      await logAiReportSafe(admin, {
        report_kind: 'performance_analysis',
        source_channel: 'telegram',
        summary: `[${analysis.health_status}] ${analysis.headline}`,
        payload: {
          metrics: {
            tasks: payload.tasks,
            accounts_count: payload.accounts.length,
            ideas_backlog: payload.ideasBacklog,
          },
          analysis,
        },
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
      const rest = rawText.replace(/^\/script\s*/i, '').trim();
      if (!rest) {
        await sendTelegramMessage(
          chatId,
          'Contoh:\n<code>/script Ninja pengangguran diremehkan — twist Bakso Urat Gimbal</code>\n<code>/script edukasi_3d Kenapa waktu terasa cepat saat dewasa</code>',
        );
        return res.status(200).json({ ok: true });
      }
      const firstWord = rest.split(/\s+/)[0]?.toLowerCase() ?? '';
      const mode = (SCRIPT_MODES.includes(firstWord as (typeof SCRIPT_MODES)[number])
        ? firstWord
        : 'bakso_ujo_stealth') as (typeof SCRIPT_MODES)[number];
      const topicRaw = mode === firstWord ? rest.slice(firstWord.length).trim() : rest;
      const url = extractFirstUrl(topicRaw) ?? undefined;
      const meta = url ? await resolveVideoReferenceMetadata(url) : null;
      const topic = topicRaw.replace(url ?? '', '').trim() || meta?.title || topicRaw;

      const script = await generateVideoScript({
        topicOrTitle: topic,
        sourceUrl: meta?.url ?? url,
        sourceAuthor: meta?.author ?? undefined,
        mode,
      });
      await logAiReportSafe(admin, {
        report_kind: 'video_script',
        source_channel: 'telegram',
        summary: `Script ${mode}: ${script.title}`,
        payload: script,
      });
      const lines = [
        `<b>🎬 Naskah ${escapeHtml(mode)} (${script.estimated_duration_sec}s | VO: ${escapeHtml(script.recommended_voice)})</b>`,
        `<b>Judul:</b> ${escapeHtml(script.title)}`,
        `<b>Sudut Twist:</b> ${escapeHtml(script.twist_angle)} | <b>Anchor Cut:</b> <code>${escapeHtml(script.twist_anchor_word)}</code>`,
        '',
        '<b>Act 1 (Hook &amp; Cerita):</b>',
        ...script.act1_lines.map((l) => `• ${escapeHtml(l)}`),
        '',
        '<b>Act 2 (Ending / Stealth Twist):</b>',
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
      const meta = detectedUrl ? await resolveVideoReferenceMetadata(detectedUrl) : null;
      const title = notes || meta?.title || detectedUrl || 'Referensi Video Baru';

      const result = await scoreReferenceIdea({
        title,
        author: meta?.author ?? undefined,
        url: meta?.url ?? detectedUrl ?? undefined,
        notes: notes && meta?.title ? `Judul asli: ${meta.title}. Catatan: ${notes}` : notes || undefined,
      });

      let savedLine = '❌ <i>Tidak disimpan ke Bank Ide karena status REJECT.</i>';
      if (result.verdict !== 'REJECT') {
        const saved = await saveScoredIdeaToBank(admin, {
          url: meta?.url ?? detectedUrl ?? undefined,
          title,
          scoreResult: result,
        });
        savedLine = saved.duplicated
          ? `ℹ️ <b>Sudah ada di Bank Ide MIX-PRO:</b> <code>${escapeHtml(saved.title)}</code>`
          : `✅ <b>Tersimpan di Bank Ide MIX-PRO:</b> <code>${escapeHtml(saved.title)}</code>`;
      }

      await logAiReportSafe(admin, {
        report_kind: 'idea_score',
        source_channel: 'telegram',
        summary: `[${result.verdict} ${result.score}] ${title}`,
        payload: { ...result, resolved_meta: meta },
      });

      const lines = [
        `<b>🎯 Kurasi Ketat AI Gemini: ${escapeHtml(result.verdict)} (${result.score}/100)</b>`,
        meta?.title ? `• Judul Terdeteksi: <b>${escapeHtml(meta.title)}</b>${meta.author ? ` (${escapeHtml(meta.author)})` : ''}` : '',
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
      ].filter(Boolean);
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
