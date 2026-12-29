/**
 * Scheduled Automation Endpoint for MIX-PRO (Vercel Cron / External Cron).
 * Secured via CRON_SECRET (`Authorization: Bearer <CRON_SECRET>`).
 *
 * Modes:
 *   ?mode=morning  -> 08:00 WIB daily operational briefing to Telegram
 *   ?mode=evening  -> 20:00 WIB daily publish check & reminder to Telegram
 *   ?mode=weekly   -> Monday 08:30 WIB AI Gemini Executive Report to Telegram
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  collectCreativeSnapshot,
  getSupabaseAdmin,
  logAiReportSafe,
} from '../server/creativeAutomation.js';
import { analyzeChannelPerformance } from '../server/geminiCreative.js';
import { broadcastToAllowedChats, escapeHtml } from '../server/telegramBot.js';

function isAuthorizedCron(req: VercelRequest): boolean {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) return false;
  const auth = req.headers.authorization ?? '';
  return auth === `Bearer ${expected}`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!isAuthorizedCron(req)) {
    return res.status(401).json({ error: 'CRON_SECRET tidak valid.' });
  }

  const modeRaw = String(req.query?.mode ?? 'morning').trim().toLowerCase();
  const mode = (['morning', 'evening', 'weekly'].includes(modeRaw) ? modeRaw : 'morning') as
    | 'morning'
    | 'evening'
    | 'weekly';

  try {
    const admin = getSupabaseAdmin();
    const { payload, reviewTasks, overdueTasks } = await collectCreativeSnapshot(admin);
    const t = payload.tasks;

    if (mode === 'weekly') {
      const analysis = await analyzeChannelPerformance(payload);
      await logAiReportSafe(admin, {
        report_kind: 'performance_analysis',
        source_channel: 'cron',
        summary: `[WEEKLY ${analysis.health_status}] ${analysis.headline}`,
        payload: { snapshot: payload, analysis },
      });

      const html = [
        `<b>📈 Laporan Mingguan AI Gemini — MIX-PRO</b>`,
        `Status: <b>${escapeHtml(analysis.health_status)}</b> · ${escapeHtml(payload.generatedAtWib)}`,
        `<i>${escapeHtml(analysis.headline)}</i>`,
        '',
        '<b>🏆 Pemenang Minggu Ini:</b>',
        ...analysis.top_wins.map((x) => `• ${escapeHtml(x)}`),
        '',
        '<b>⚠️ Perlu Diperbaiki:</b>',
        ...analysis.bottlenecks.map((x) => `• ${escapeHtml(x)}`),
        '',
        '<b>🚀 Scale Minggu Depan:</b>',
        ...analysis.scale_actions.map((x) => `• ${escapeHtml(x)}`),
        '',
        '<b>🎯 3 Fokus Utama:</b>',
        ...analysis.next_3_priorities.map((x, idx) => `${idx + 1}. ${escapeHtml(x)}`),
      ].join('\n');

      const delivery = await broadcastToAllowedChats(html);
      return res.status(200).json({ ok: true, mode, delivery, health_status: analysis.health_status });
    }

    const title = mode === 'morning'
      ? '☀️ Morning Briefing MIX-PRO'
      : '🌙 Cek Publikasi Malam MIX-PRO';

    const lines = [
      `<b>${title}</b> (${escapeHtml(payload.generatedAtWib)})`,
      `• Antrean: ${t.todo} | Dikerjakan: ${t.doing} | <b>Menunggu Review: ${t.review}</b>`,
      `• <b>Siap Tayang: ${t.ready}</b> | Selesai: ${t.done} | Terlambat: <b>${t.overdue}</b>`,
      `• Total Akun Aktif Terpantau: <b>${payload.accounts.length}</b>`,
    ];

    if (reviewTasks.length) {
      lines.push('', '<b>👀 Menunggu ACC Review:</b>');
      for (const item of reviewTasks.slice(0, 5)) {
        lines.push(`• ${escapeHtml(item.title)} (${escapeHtml(item.platform)})`);
      }
    }

    if (overdueTasks.length) {
      lines.push('', '<b>🚨 Lewat Deadline:</b>');
      for (const item of overdueTasks.slice(0, 5)) {
        lines.push(`• ${escapeHtml(item.title)} — due ${escapeHtml(item.due_on ?? '-')}`);
      }
    }

    if (mode === 'evening') {
      lines.push('', '<i>Jangan lupa catat tautan publik tayang &amp; snapshot performa akun di MIX-PRO hari ini.</i>');
    } else {
      lines.push('', '<i>Balas /analisa untuk laporan mendalam AI Gemini atau kirim link referensi untuk kurasi otomatis.</i>');
    }

    const firstReview = reviewTasks[0];
    const delivery = await broadcastToAllowedChats(lines.join('\n'), {
      inlineKeyboard: firstReview
        ? [[
            { text: `✅ ACC: ${firstReview.title.slice(0, 22)}`, callback_data: `approve_task:${firstReview.id}` },
            { text: '🔁 Revisi', callback_data: `revise_task:${firstReview.id}` },
          ]]
        : undefined,
    });

    await logAiReportSafe(admin, {
      report_kind: 'digest',
      source_channel: 'cron',
      summary: `${title} (${t.review} review, ${t.overdue} overdue)`,
      payload: payload.tasks,
    });

    return res.status(200).json({ ok: true, mode, delivery });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menjalankan cron digest.';
    return res.status(500).json({ error: message });
  }
}
