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
  saveQuickIdeaToBank,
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
  type InlineKeyboardButton,
  type TelegramUpdate,
} from '../server/telegramBot.js';
import { resolveVideoReferenceMetadata } from '../server/urlMetadata.js';

export const config = { maxDuration: 60 };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SCRIPT_MODES = ['bakso_ujo_stealth', 'alur_film', 'edukasi_3d', 'motivasi_story'] as const;

function formatHelpMessage(): string {
  return [
    '<b>GG CREATIVE AI · MIX-PRO Bot</b>',
    'Cara simpan link &amp; perintah yang tersedia:',
    '• <b>Kirim / forward link langsung</b> (YouTube, TikTok, IG, Threads, X, Web) → langsung tersimpan ke <b>Bank Ide MIX-PRO</b> + tombol pilih Unit &amp; Skor AI!',
    '• <code>/simpan &lt;link&gt; [catatan]</code> — Simpan link cepat ke Bank Ide (tanpa tunggu AI)',
    '• <code>/ide &lt;link&gt; [catatan]</code> — Simpan ke Bank Ide + langsung nilai ketat S-Tier Gemini',
    '• <code>/script [mode] &lt;topik/link&gt;</code> — Buat naskah 35–50 detik',
    '• <code>/status</code> — Ringkasan tugas, review &amp; tombol ACC langsung',
    '• <code>/analisa</code> — Analisa eksekutif AI Gemini lintas multi-akun &amp; iklan',
    '• <code>/jobs</code> — Pantau antrean render video',
    '',
    '<i>Tips: Sertakan nama unit di catatan (misal "gg supply referensi jaket" atau "bakso ujo hook prank") agar otomatis masuk unit bisnis yang tepat!</i>',
  ].join('\n');
}

async function listActiveBusinessUnits(admin: ReturnType<typeof getSupabaseAdmin>) {
  const { data } = await admin
    .from('business_units')
    .select('id, name, code')
    .eq('is_active', true)
    .order('name')
    .limit(8);
  return (data ?? []) as Array<{ id: string; name: string; code?: string | null }>;
}

function matchUnitFromText(
  text: string,
  units: Array<{ id: string; name: string; code?: string | null }>,
): { id: string; name: string } | null {
  const lower = text.toLowerCase();
  for (const u of units) {
    const cleanName = u.name.toLowerCase();
    const compactName = cleanName.replace(/\s+/g, '');
    const code = (u.code ?? '').toLowerCase();
    if (
      (cleanName.length >= 3 && lower.includes(cleanName)) ||
      (compactName.length >= 3 && lower.includes(compactName)) ||
      (code.length >= 2 && new RegExp(`\\b${code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(lower))
    ) {
      return { id: u.id, name: u.name };
    }
  }
  return null;
}

function buildIdeaQuickButtons(
  ideaId: string,
  units: Array<{ id: string; name: string }>,
  assignedUnitId: string | null,
  includeScoreButton: boolean,
): InlineKeyboardButton[][] {
  const rows: InlineKeyboardButton[][] = [];
  if (units.length > 0) {
    const unitButtons: InlineKeyboardButton[] = units.slice(0, 4).map((u) => ({
      text: `${assignedUnitId === u.id ? '✓ ' : '🏢 '}${u.name.slice(0, 18)}`,
      callback_data: `idea_unit:${ideaId}:${u.id}`,
    }));
    for (let i = 0; i < unitButtons.length; i += 2) {
      rows.push(unitButtons.slice(i, i + 2));
    }
  }
  const actionRow: InlineKeyboardButton[] = [
    { text: '⭐ Prioritas', callback_data: `idea_prio:${ideaId}` },
    { text: '✅ Siap Dikerjakan', callback_data: `idea_ready:${ideaId}` },
  ];
  if (includeScoreButton) {
    actionRow.push({ text: '🧠 Skor AI', callback_data: `idea_score:${ideaId}` });
  }
  rows.push(actionRow);
  return rows;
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
      const parts = String(cb.data ?? '').split(':');
      const [verb, targetId, extraId] = parts;
      const admin = getSupabaseAdmin();
      if ((verb === 'approve_task' || verb === 'revise_task') && UUID_PATTERN.test(targetId ?? '')) {
        const actor = cb.from.username ? `@${cb.from.username}` : cb.from.first_name ?? 'Owner';
        const updated = await applyTaskDecisionFromTelegram(
          admin,
          targetId,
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
      } else if (verb === 'idea_unit' && UUID_PATTERN.test(targetId ?? '') && UUID_PATTERN.test(extraId ?? '')) {
        const [{ data: unitRow }, { error }] = await Promise.all([
          admin.from('business_units').select('name').eq('id', extraId).maybeSingle(),
          admin.from('creative_ideas').update({ business_unit_id: extraId }).eq('id', targetId),
        ]);
        if (error) {
          await answerTelegramCallback(cb.id, `Gagal: ${error.message}`);
        } else {
          const uName = (unitRow?.name as string | undefined) ?? 'Unit terpilih';
          await answerTelegramCallback(cb.id, `Masuk ke unit ${uName}`);
          await sendTelegramMessage(chatId, `🏢 Ide dipindahkan ke unit bisnis <b>${escapeHtml(uName)}</b>.`);
        }
      } else if (verb === 'idea_prio' && UUID_PATTERN.test(targetId ?? '')) {
        const { error } = await admin.from('creative_ideas').update({ prioritized: true }).eq('id', targetId);
        if (error) {
          await answerTelegramCallback(cb.id, `Gagal: ${error.message}`);
        } else {
          await answerTelegramCallback(cb.id, '⭐ Ditandai Prioritas!');
          await sendTelegramMessage(chatId, '⭐ Ide ditandai sebagai <b>Prioritas</b> di Bank Ide MIX-PRO.');
        }
      } else if (verb === 'idea_ready' && UUID_PATTERN.test(targetId ?? '')) {
        const { data: existing } = await admin.from('creative_ideas').select('title, brief').eq('id', targetId).maybeSingle();
        const nextBrief = (existing?.brief as string | undefined)?.trim() || `Referensi siap dikerjakan: ${existing?.title ?? 'Ide Telegram'}`;
        const { error } = await admin
          .from('creative_ideas')
          .update({ queue_state: 'ready', brief: nextBrief })
          .eq('id', targetId);
        if (error) {
          await answerTelegramCallback(cb.id, `Gagal: ${error.message}`);
        } else {
          await answerTelegramCallback(cb.id, '✅ Status: Siap Dikerjakan');
          await sendTelegramMessage(chatId, '✅ Status ide diubah ke <b>Siap dikerjakan</b> di Bank Ide MIX-PRO.');
        }
      } else if (verb === 'idea_score' && UUID_PATTERN.test(targetId ?? '')) {
        await answerTelegramCallback(cb.id, '🧠 Gemini sedang menilai...');
        const { data: ideaRow } = await admin
          .from('creative_ideas')
          .select('id, title, brief, reference_urls, business_unit_id')
          .eq('id', targetId)
          .maybeSingle();
        if (ideaRow) {
          const refUrl = Array.isArray(ideaRow.reference_urls) ? String(ideaRow.reference_urls[0] ?? '') : '';
          const result = await scoreReferenceIdea({
            title: String(ideaRow.title ?? 'Referensi'),
            url: refUrl || undefined,
            notes: String(ideaRow.brief ?? '') || undefined,
          });
          const twistLines = result.twist_options
            .map((o, idx) => `${idx + 1}. [${o.angle} | VO: ${o.recommended_voice}] ${o.pivot_line}`)
            .join('\n');
          const aiBrief = [
            ideaRow.brief ? String(ideaRow.brief) : '',
            `Skor Gemini: ${result.verdict} (${result.score}/100) · Hook ${result.hook_3s_score}/30 · Tension ${result.plot_tension_score}/30`,
            `Analisa AI: ${result.reason}`,
            twistLines ? `Opsi Pivot:\n${twistLines}` : '',
          ].filter(Boolean).join('\n\n').slice(0, 1950);
          await admin
            .from('creative_ideas')
            .update({
              brief: aiBrief,
              prioritized: result.verdict === 'S-TIER',
            })
            .eq('id', targetId);
          await sendTelegramMessage(
            chatId,
            [
              `<b>🧠 Skor AI Gemini: ${escapeHtml(result.verdict)} (${result.score}/100)</b>`,
              `• Judul: <b>${escapeHtml(String(ideaRow.title ?? ''))}</b>`,
              `• Hook 3s: ${result.hook_3s_score}/30 | Tension: ${result.plot_tension_score}/30`,
              `• Alasan: ${escapeHtml(result.reason)}`,
              '✅ <i>Hasil analisa otomatis diperbarui ke Bank Ide MIX-PRO.</i>',
            ].join('\n'),
          );
        }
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

    // `/simpan <link> [catatan]` OR direct pasted URL (instantly saves to Bank Ide!)
    // `/ide <link> [catatan]` -> scores with Gemini + ALWAYS saves to Bank Ide (with inline unit/priority buttons!)
    const detectedUrl = extractFirstUrl(rawText);
    const isDirectSaveCmd = /^\/(simpan|save)\b/i.test(rawText);
    const isScoredIdeCmd = /^\/(ide|skor)\b/i.test(rawText);

    if (isDirectSaveCmd || isScoredIdeCmd || detectedUrl) {
      const cleaned = rawText.replace(/^\/(simpan|save|ide|skor)\s*/i, '').trim();
      const notes = detectedUrl ? cleaned.replace(detectedUrl, '').trim() : cleaned;
      const [meta, units] = await Promise.all([
        detectedUrl ? resolveVideoReferenceMetadata(detectedUrl) : Promise.resolve(null),
        listActiveBusinessUnits(admin),
      ]);
      const matchedUnit = matchUnitFromText(`${notes} ${meta?.title ?? ''}`, units);
      const title = notes || meta?.title || detectedUrl || 'Referensi Link dari Telegram';

      // Fast direct save when user uses `/simpan` OR pastes a raw link directly
      if (isDirectSaveCmd || (!isScoredIdeCmd && detectedUrl)) {
        const briefParts = [
          meta?.title && notes ? `Judul asli: ${meta.title}` : '',
          meta?.author ? `Kreator: ${meta.author}` : '',
          notes ? `Catatan Telegram: ${notes}` : 'Disimpan cepat via Telegram Bot.',
        ].filter(Boolean);
        const saved = await saveQuickIdeaToBank(admin, {
          url: meta?.url ?? detectedUrl ?? undefined,
          title: meta?.title && !notes ? meta.title : title,
          brief: briefParts.join('\n'),
          businessUnitId: matchedUnit?.id ?? null,
        });
        const lines = [
          saved.duplicated
            ? `ℹ️ <b>Link sudah ada di Bank Ide MIX-PRO</b>`
            : `✅ <b>Link Tersimpan ke Bank Ide MIX-PRO!</b>`,
          `• Judul: <b>${escapeHtml(saved.title)}</b>`,
          `• Platform: <code>${escapeHtml(saved.platform)}</code>`,
          `• Unit Bisnis: <b>${escapeHtml(matchedUnit?.name ?? 'Belum ditetapkan (pilih tombol di bawah)')}</b>`,
          meta?.author ? `• Kreator: ${escapeHtml(meta.author)}` : '',
          '',
          '<i>Tap tombol di bawah untuk langsung atur Unit Bisnis, Prioritas, atau Nilai AI Gemini:</i>',
        ].filter(Boolean);
        await sendTelegramMessage(chatId, lines.join('\n'), {
          inlineKeyboard: buildIdeaQuickButtons(saved.id, units, saved.businessUnitId ?? matchedUnit?.id ?? null, true),
        });
        return res.status(200).json({ ok: true });
      }

      // Scored `/ide <link>` or `/skor <link>`: runs Gemini S-Tier AND saves to Bank Ide
      const result = await scoreReferenceIdea({
        title,
        author: meta?.author ?? undefined,
        url: meta?.url ?? detectedUrl ?? undefined,
        targetBrand: matchedUnit?.name,
        notes: notes && meta?.title ? `Judul asli: ${meta.title}. Catatan: ${notes}` : notes || undefined,
      });

      const saved = await saveScoredIdeaToBank(admin, {
        url: meta?.url ?? detectedUrl ?? undefined,
        title,
        scoreResult: result,
        businessUnitId: matchedUnit?.id ?? null,
      });
      const savedLine = saved.duplicated
        ? `ℹ️ <b>Sudah ada di Bank Ide MIX-PRO:</b> <code>${escapeHtml(saved.title)}</code>`
        : `✅ <b>Tersimpan di Bank Ide MIX-PRO:</b> <code>${escapeHtml(saved.title)}</code>`;

      await logAiReportSafe(admin, {
        report_kind: 'idea_score',
        source_channel: 'telegram',
        business_unit_id: matchedUnit?.id ?? null,
        summary: `[${result.verdict} ${result.score}] ${title}`,
        payload: { ...result, resolved_meta: meta },
      });

      const lines = [
        `<b>🎯 Kurasi AI Gemini: ${escapeHtml(result.verdict)} (${result.score}/100)</b>`,
        meta?.title ? `• Judul Terdeteksi: <b>${escapeHtml(meta.title)}</b>${meta.author ? ` (${escapeHtml(meta.author)})` : ''}` : '',
        matchedUnit ? `• Unit Bisnis: <b>${escapeHtml(matchedUnit.name)}</b>` : '',
        `• Hook 3s: ${result.hook_3s_score}/30 | Tension: ${result.plot_tension_score}/30`,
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
      await sendTelegramMessage(chatId, lines.join('\n'), {
        inlineKeyboard: buildIdeaQuickButtons(saved.id, units, matchedUnit?.id ?? null, false),
      });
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
