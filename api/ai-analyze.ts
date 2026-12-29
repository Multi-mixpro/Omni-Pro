/**
 * Authenticated AI Gemini, Telegram Push & Render Queue endpoint for MIX-PRO Creative Hub.
 * Supports:
 *   - action: "score_idea"          (oEmbed auto-title + strict S-Tier scoring + Stealth Twist options)
 *   - action: "generate_script"     (35-55s video script JSON for Studio & Remotion)
 *   - action: "analyze_performance" (executive AI report from full multi-account Supabase snapshot)
 *   - action: "list_reports"        (read unified AI/Telegram/Cron history from creative_ai_reports)
 *   - action: "push_telegram"       (send AI analysis or daily status directly to Telegram from Web)
 *   - action: "enqueue_render"      (create creative_render_jobs record for Local Remotion Worker)
 *   - action: "list_render_jobs"    (read creative_render_jobs tracker)
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  authorizeCreativeCaller,
  collectCreativeSnapshot,
  createRenderJobRecord,
  listAiReports,
  listRenderJobs,
  logAiReportSafe,
  saveScoredIdeaToBank,
} from '../server/creativeAutomation.js';
import {
  analyzeChannelPerformance,
  generateVideoScript,
  scoreReferenceIdea,
  type PerformanceAnalysisResult,
} from '../server/geminiCreative.js';
import { broadcastToAllowedChats, escapeHtml } from '../server/telegramBot.js';
import { resolveVideoReferenceMetadata } from '../server/urlMetadata.js';

export const config = { maxDuration: 60 };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const caller = await authorizeCreativeCaller(req, res);
  if (!caller) return;

  const action = String(req.body?.action ?? '').trim();

  try {
    if (action === 'score_idea') {
      const rawUrl = String(req.body?.url ?? '').trim() || undefined;
      const meta = rawUrl ? await resolveVideoReferenceMetadata(rawUrl) : null;
      const rawTitle = String(req.body?.title ?? '').trim();
      const title = rawTitle || meta?.title || rawUrl || 'Referensi Video';
      if (!title) {
        return res.status(400).json({ error: 'Isi minimal judul atau URL referensi.' });
      }
      const result = await scoreReferenceIdea({
        title,
        author: meta?.author ?? undefined,
        url: meta?.url ?? rawUrl,
        notes: String(req.body?.notes ?? '').trim() || undefined,
        targetBrand: String(req.body?.target_brand ?? '').trim() || undefined,
        channelNiche: String(req.body?.channel_niche ?? '').trim() || undefined,
      });

      let savedIdea: { id: string; title: string; duplicated?: boolean } | null = null;
      if (req.body?.save_to_bank === true && caller.canEdit && result.verdict !== 'REJECT') {
        savedIdea = await saveScoredIdeaToBank(caller.admin, {
          url: meta?.url ?? rawUrl,
          title,
          scoreResult: result,
          businessUnitId: req.body?.business_unit_id ? String(req.body.business_unit_id) : null,
        });
      }

      await logAiReportSafe(caller.admin, {
        report_kind: 'idea_score',
        source_channel: 'web',
        summary: `[${result.verdict} ${result.score}] ${title}`,
        payload: { ...result, resolved_meta: meta },
        business_unit_id: req.body?.business_unit_id ? String(req.body.business_unit_id) : null,
      });

      return res.status(200).json({ ok: true, result, resolved_meta: meta, saved_idea: savedIdea });
    }

    if (action === 'generate_script') {
      const rawUrl = String(req.body?.source_url ?? '').trim() || undefined;
      const meta = rawUrl ? await resolveVideoReferenceMetadata(rawUrl) : null;
      const topicOrTitle = String(req.body?.topic ?? req.body?.title ?? '').trim() || meta?.title || '';
      if (!topicOrTitle) {
        return res.status(400).json({ error: 'Isi topik atau judul cerita terlebih dahulu.' });
      }
      const modeRaw = String(req.body?.mode ?? 'bakso_ujo_stealth').trim();
      const mode = (['bakso_ujo_stealth', 'alur_film', 'edukasi_3d', 'motivasi_story'].includes(modeRaw)
        ? modeRaw
        : 'bakso_ujo_stealth') as 'bakso_ujo_stealth' | 'alur_film' | 'edukasi_3d' | 'motivasi_story';

      const result = await generateVideoScript({
        topicOrTitle,
        sourceUrl: meta?.url ?? rawUrl,
        sourceAuthor: meta?.author ?? undefined,
        mode,
        twistAngle: String(req.body?.twist_angle ?? '').trim() || undefined,
        voiceGender: req.body?.voice_gender === 'female' ? 'female' : 'male',
        durationTargetSec: Number(req.body?.duration_target_sec) || 42,
      });

      await logAiReportSafe(caller.admin, {
        report_kind: 'video_script',
        source_channel: 'web',
        summary: `Script ${mode}: ${result.title}`,
        payload: result,
        business_unit_id: req.body?.business_unit_id ? String(req.body.business_unit_id) : null,
      });

      return res.status(200).json({ ok: true, result });
    }

    if (action === 'analyze_performance') {
      const unitId = req.body?.business_unit_id ? String(req.body.business_unit_id) : null;
      const { payload } = await collectCreativeSnapshot(caller.admin, unitId);
      const analysis = await analyzeChannelPerformance(payload);

      await logAiReportSafe(caller.admin, {
        report_kind: 'performance_analysis',
        source_channel: 'web',
        summary: `[${analysis.health_status}] ${analysis.headline}`,
        payload: {
          metrics: {
            tasks: payload.tasks,
            accounts_count: payload.accounts.length,
            ideas_backlog: payload.ideasBacklog,
          },
          analysis,
        },
        business_unit_id: unitId,
      });

      return res.status(200).json({ ok: true, snapshot: payload, analysis });
    }

    if (action === 'list_reports') {
      const unitId = req.body?.business_unit_id ? String(req.body.business_unit_id) : null;
      const kind = req.body?.kind ? String(req.body.kind) : null;
      const limit = Number(req.body?.limit) || 20;
      const reports = await listAiReports(caller.admin, { unitId, kind, limit });
      return res.status(200).json({ ok: true, reports });
    }

    if (action === 'list_render_jobs') {
      const unitId = req.body?.business_unit_id ? String(req.body.business_unit_id) : null;
      const status = req.body?.status ? String(req.body.status) : null;
      const limit = Number(req.body?.limit) || 25;
      const jobs = await listRenderJobs(caller.admin, { unitId, status, limit });
      return res.status(200).json({ ok: true, jobs });
    }

    if (action === 'enqueue_render') {
      if (!caller.canEdit) {
        return res.status(403).json({ error: 'Hanya operator/admin yang dapat memasukkan antrean render.' });
      }
      const modeRaw = String(req.body?.mode ?? 'bakso_ujo_stealth').trim();
      const mode = (['bakso_ujo_stealth', 'alur_film', 'edukasi_3d', 'motivasi_story'].includes(modeRaw)
        ? modeRaw
        : 'bakso_ujo_stealth') as 'bakso_ujo_stealth' | 'alur_film' | 'edukasi_3d' | 'motivasi_story';

      const job = await createRenderJobRecord(caller.admin, {
        taskId: req.body?.task_id ? String(req.body.task_id) : null,
        createTaskTitle: String(req.body?.title ?? req.body?.script_payload?.title ?? 'Produksi Video AI').trim(),
        businessUnitId: req.body?.business_unit_id ? String(req.body.business_unit_id) : null,
        sourceUrl: String(req.body?.source_url ?? '').trim() || undefined,
        mode,
        voiceId: String(req.body?.voice_id ?? req.body?.script_payload?.recommended_voice ?? 'Daniel').trim(),
        twistAngle: String(req.body?.twist_angle ?? req.body?.script_payload?.twist_angle ?? '').trim(),
        scriptPayload: (req.body?.script_payload ?? {}) as Record<string, unknown>,
        requestedBy: caller.user.id,
      });

      return res.status(200).json({ ok: true, job });
    }

    if (action === 'push_telegram') {
      if (!caller.canEdit) {
        return res.status(403).json({ error: 'Hanya operator/admin yang dapat mengirim laporan ke Telegram.' });
      }
      const kind = String(req.body?.kind ?? 'digest').trim();
      if (kind === 'performance' && req.body?.analysis) {
        const analysis = req.body.analysis as PerformanceAnalysisResult;
        const lines = [
          `<b>🧠 Laporan AI Gemini (dari Web MIX-PRO) — ${escapeHtml(analysis.health_status)}</b>`,
          `<i>${escapeHtml(analysis.headline)}</i>`,
          '',
          '<b>🏆 Pemenang:</b>',
          ...(analysis.top_wins ?? []).map((x) => `• ${escapeHtml(x)}`),
          '',
          '<b>⚠️ Hambatan:</b>',
          ...(analysis.bottlenecks ?? []).map((x) => `• ${escapeHtml(x)}`),
          '',
          '<b>🎯 3 Prioritas:</b>',
          ...(analysis.next_3_priorities ?? []).map((x, idx) => `${idx + 1}. ${escapeHtml(x)}`),
        ];
        const delivery = await broadcastToAllowedChats(lines.join('\n'));
        return res.status(200).json({ ok: true, delivery });
      }

      const unitId = req.body?.business_unit_id ? String(req.body.business_unit_id) : null;
      const { payload, reviewTasks } = await collectCreativeSnapshot(caller.admin, unitId);
      const t = payload.tasks;
      const html = [
        `<b>📊 Ringkasan MIX-PRO (${escapeHtml(payload.scopeLabel)})</b>`,
        `• Tugas: ${t.total} (Review: <b>${t.review}</b> · Siap Tayang: <b>${t.ready}</b> · Terlambat: <b>${t.overdue}</b>)`,
        `• Akun Aktif: <b>${payload.accounts.length}</b> · Antrean Render: <b>${payload.renderJobs.queued}</b>`,
        `• Ide Prioritas S-Tier: <b>${payload.ideasBacklog.prioritized}</b> / ${payload.ideasBacklog.total}`,
      ].join('\n');
      const delivery = await broadcastToAllowedChats(html, {
        inlineKeyboard: reviewTasks.slice(0, 2).map((item) => [
          { text: `✅ ACC: ${item.title.slice(0, 20)}`, callback_data: `approve_task:${item.id}` },
          { text: '🔁 Revisi', callback_data: `revise_task:${item.id}` },
        ]),
      });
      return res.status(200).json({ ok: true, delivery });
    }

    return res.status(400).json({
      error: 'Action tidak dikenal.',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan saat memanggil AI Gemini.';
    return res.status(500).json({ error: message });
  }
}
