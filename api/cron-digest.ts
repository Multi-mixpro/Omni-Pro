/**
 * Scheduled Automation Endpoint for MIX-PRO (Vercel Cron / External Cron).
 * Secured via CRON_SECRET (`Authorization: Bearer <CRON_SECRET>`).
 *
 * Modes:
 *   ?mode=morning  -> 08:00 WIB daily operational briefing to Telegram
 *   ?mode=evening  -> 20:00 WIB daily publish check & reminder (optional external trigger)
 *   ?mode=weekly   -> Monday 08:30 WIB AI Gemini Executive Report to Telegram
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  collectContentPerformanceDigest,
  formatContentPerformanceTelegramHtml,
} from '../server/contentPerformanceReport.js';
import {
  collectCreativeSnapshot,
  getSupabaseAdmin,
  logAiReportSafe,
  pruneOldAiReports,
} from '../server/creativeAutomation.js';
import { analyzeChannelPerformance } from '../server/geminiCreative.js';
import { syncCloudAccounts } from '../server/socialSync.js';
import { broadcastToAllowedChats, escapeHtml, safeSecretEqual } from '../server/telegramBot.js';

export const config = { maxDuration: 60 };

function isAuthorizedCron(req: VercelRequest): boolean {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) return false;
  const auth = String(req.headers.authorization ?? '').trim();
  return safeSecretEqual(auth, `Bearer ${expected}`);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!isAuthorizedCron(req)) {
    return res.status(401).json({ error: 'CRON_SECRET tidak valid.' });
  }

  const modeRaw = String(req.query?.mode ?? 'morning').trim().toLowerCase();
  const mode = (['morning', 'evening', 'weekly', 'content_pulse'].includes(modeRaw) ? modeRaw : 'morning') as
    | 'morning'
    | 'evening'
    | 'weekly'
    | 'content_pulse';

  try {
    const admin = getSupabaseAdmin();

    // Auto-sync YouTube/IG/TikTok publik tanpa menambah cron baru (menghemat limit 2 cron Vercel Hobby)
    const cloudSync = await syncCloudAccounts(admin, {
      timeoutBudgetMs: mode === 'content_pulse' ? 24_000 : 15_000,
    }).catch(() => null);

    if (mode === 'content_pulse') {
      const windowHours = Math.min(Math.max(Number(req.query?.hours ?? 6) || 6, 1), 48);
      const digest = await collectContentPerformanceDigest(admin, { windowHours });
      const html = formatContentPerformanceTelegramHtml(digest);
      const delivery = await broadcastToAllowedChats(html);
      await logAiReportSafe(admin, {
        report_kind: 'digest',
        source_channel: 'cron',
        summary: `Pulse Konten ${windowHours}j: ${digest.newUploadsInWindow.length} baru, ${digest.totals.views} total views`,
        payload: {
          window_hours: windowHours,
          new_uploads: digest.newUploadsInWindow.length,
          totals: digest.totals,
          cloud_sync: cloudSync ? { total: cloudSync.total, ok: cloudSync.synced_ok } : null,
        },
      });
      return res.status(200).json({
        ok: true,
        mode,
        window_hours: windowHours,
        delivery,
        new_uploads: digest.newUploadsInWindow.length,
        total_posts: digest.totalPostsTracked,
        cloud_sync: cloudSync ? { total: cloudSync.total, ok: cloudSync.synced_ok } : null,
      });
    }

    const { payload, reviewTasks, overdueTasks } = await collectCreativeSnapshot(admin);
    const t = payload.tasks;

    if (mode === 'weekly') {
      await pruneOldAiReports(admin, 60);
      const analysis = await analyzeChannelPerformance(payload);
      await logAiReportSafe(admin, {
        report_kind: 'performance_analysis',
        source_channel: 'cron',
        summary: `[WEEKLY ${analysis.health_status}] ${analysis.headline}`,
        payload: {
          metrics: {
            tasks: payload.tasks,
            accounts_count: payload.accounts.length,
            ideas_backlog: payload.ideasBacklog,
          },
          analysis,
        },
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
      `• Antrean: ${t.todo} | Dikerjakan: ${t.doing} | <b>Review: ${t.review}</b>`,
      `• <b>Siap Tayang: ${t.ready}</b> | Selesai: ${t.done} | Terlambat: <b>${t.overdue}</b>`,
      `• Akun Aktif: <b>${payload.accounts.length}</b> | Ide S-Tier: <b>${payload.ideasBacklog.prioritized}</b> | Antrean Render: <b>${payload.renderJobs.queued}</b>`,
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

    const inlineKeyboard = reviewTasks.slice(0, 3).map((item) => [
      { text: `✅ ACC: ${item.title.slice(0, 20)}`, callback_data: `approve_task:${item.id}` },
      { text: '🔁 Revisi', callback_data: `revise_task:${item.id}` },
    ]);

    const delivery = await broadcastToAllowedChats(lines.join('\n'), {
      inlineKeyboard: inlineKeyboard.length ? inlineKeyboard : undefined,
    });

    await logAiReportSafe(admin, {
      report_kind: 'digest',
      source_channel: 'cron',
      summary: `${title} (${t.review} review, ${t.overdue} overdue)`,
      payload: payload.tasks,
    });

    return res.status(200).json({ ok: true, mode, delivery, cloud_sync: cloudSync ? { total: cloudSync.total, ok: cloudSync.synced_ok } : null });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menjalankan cron digest.';
    return res.status(500).json({ error: message });
  }
}
