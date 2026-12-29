/**
 * Video Render Job Queue Bridge (MIX-PRO Web <-> Local Remotion + ElevenLabs v4 Worker).
 * Supports:
 *   - GET   /api/render-jobs  (authenticated Creative user OR Bearer RENDER_WORKER_SECRET)
 *   - POST  /api/render-jobs  (enqueue new render job from MIX-PRO Web)
 *   - PATCH /api/render-jobs  (update job status, cancel/retry, or worker completion -> Telegram review alert)
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  authorizeCreativeCaller,
  createRenderJobRecord,
  getSupabaseAdmin,
  listRenderJobs,
} from '../server/creativeAutomation.js';
import { broadcastToAllowedChats, escapeHtml, safeSecretEqual } from '../server/telegramBot.js';
import { sanitizeHttpUrl } from '../server/urlMetadata.js';

export const config = { maxDuration: 60 };

const VALID_STATUSES = new Set(['queued', 'rendering', 'uploading', 'completed', 'failed', 'cancelled']);

function isWorkerAuth(req: VercelRequest): boolean {
  const secret = (process.env.RENDER_WORKER_SECRET ?? process.env.CRON_SECRET ?? '').trim();
  if (!secret) return false;
  const auth = String(req.headers.authorization ?? '').trim();
  return safeSecretEqual(auth, `Bearer ${secret}`);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  const workerAuthorized = isWorkerAuth(req);
  let admin = workerAuthorized ? getSupabaseAdmin() : null;
  let userId: string | null = null;
  let canEdit = workerAuthorized;

  if (!workerAuthorized) {
    const caller = await authorizeCreativeCaller(req, res);
    if (!caller) return;
    admin = caller.admin;
    userId = caller.user.id;
    canEdit = caller.canEdit;
  }

  if (!admin) {
    return res.status(500).json({ error: 'Supabase admin client tidak tersedia.' });
  }

  try {
    if (req.method === 'GET') {
      const unitId = req.query?.unit_id ? String(req.query.unit_id) : null;
      const status = req.query?.status ? String(req.query.status) : null;
      const limit = Number(req.query?.limit) || 25;
      const jobs = await listRenderJobs(admin, { unitId, status, limit });
      return res.status(200).json({ ok: true, jobs });
    }

    if (req.method === 'POST') {
      if (!canEdit) return res.status(403).json({ error: 'Tidak memiliki izin membuat antrean render.' });
      const modeRaw = String(req.body?.mode ?? 'bakso_ujo_stealth').trim();
      const mode = (['bakso_ujo_stealth', 'alur_film', 'edukasi_3d', 'motivasi_story'].includes(modeRaw)
        ? modeRaw
        : 'bakso_ujo_stealth') as 'bakso_ujo_stealth' | 'alur_film' | 'edukasi_3d' | 'motivasi_story';

      const job = await createRenderJobRecord(admin, {
        taskId: req.body?.task_id ? String(req.body.task_id) : null,
        createTaskTitle: String(req.body?.title ?? req.body?.script_payload?.title ?? 'Produksi Video AI').trim(),
        businessUnitId: req.body?.business_unit_id ? String(req.body.business_unit_id) : null,
        sourceUrl: String(req.body?.source_url ?? '').trim() || undefined,
        mode,
        voiceId: String(req.body?.voice_id ?? 'Daniel').trim(),
        twistAngle: String(req.body?.twist_angle ?? '').trim(),
        scriptPayload: (req.body?.script_payload ?? {}) as Record<string, unknown>,
        requestedBy: userId,
      });
      return res.status(200).json({ ok: true, job });
    }

    if (req.method === 'PATCH') {
      if (!canEdit) return res.status(403).json({ error: 'Tidak memiliki izin mengubah antrean render.' });
      const jobId = String(req.body?.job_id ?? '').trim();
      const nextStatus = String(req.body?.status ?? '').trim();
      if (!jobId || !VALID_STATUSES.has(nextStatus)) {
        return res.status(400).json({ error: 'job_id atau status render tidak valid.' });
      }

      const patch: Record<string, unknown> = { status: nextStatus };
      if (req.body?.output_video_url !== undefined) {
        const cleanUrl = sanitizeHttpUrl(String(req.body.output_video_url ?? ''));
        patch.output_video_url = cleanUrl ?? '';
      }
      if (req.body?.error_message !== undefined) {
        patch.error_message = String(req.body.error_message ?? '').slice(0, 1000);
      }

      const { data: updated, error } = await admin
        .from('creative_render_jobs')
        .update(patch)
        .eq('id', jobId)
        .select('id, task_id, status, output_video_url, mode, voice_id')
        .single();
      if (error || !updated) {
        return res.status(404).json({ error: error?.message ?? 'Job render tidak ditemukan.' });
      }

      // On completion with video URL: sync output_url to task & alert Telegram for instant ACC
      if (nextStatus === 'completed' && updated.output_video_url && updated.task_id) {
        const { data: taskRow } = await admin
          .from('creative_tasks')
          .select('id, title, status')
          .eq('id', updated.task_id)
          .maybeSingle();

        if (taskRow) {
          await admin
            .from('creative_tasks')
            .update({
              output_url: updated.output_video_url,
              status: taskRow.status === 'todo' || taskRow.status === 'doing' ? 'review' : taskRow.status,
            })
            .eq('id', taskRow.id);

          await broadcastToAllowedChats(
            [
              '<b>🎬 Render Video Selesai!</b>',
              `<b>${escapeHtml(taskRow.title as string)}</b>`,
              `Mode: <code>${escapeHtml(updated.mode as string)}</code> · VO: ${escapeHtml(updated.voice_id as string)}`,
              `🔗 <a href="${escapeHtml(updated.output_video_url as string)}">Lihat Hasil Video</a>`,
            ].join('\n'),
            {
              inlineKeyboard: [[
                { text: '✅ ACC Siap Tayang', callback_data: `approve_task:${taskRow.id}` },
                { text: '🔁 Revisi', callback_data: `revise_task:${taskRow.id}` },
              ]],
            },
          ).catch(() => {});
        }
      }

      return res.status(200).json({ ok: true, job: updated });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memproses antrean render.';
    return res.status(500).json({ error: message });
  }
}
