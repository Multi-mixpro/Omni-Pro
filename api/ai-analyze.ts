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
  collectContentPerformanceDigest,
  formatContentPerformanceTelegramHtml,
} from '../server/contentPerformanceReport.js';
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
  draftArticleBriefWithGemini,
  draftProductSectionWithGemini,
  draftProductSpecWithGemini,
  generateVideoScript,
  researchContentTopicsWithGemini,
  scoreReferenceIdea,
  type PerformanceAnalysisResult,
  type ProductAiScope,
} from '../server/geminiCreative.js';
import { syncCloudAccounts } from '../server/socialSync.js';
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
        targetBrand: String(req.body?.target_brand ?? '').trim() || undefined,
        contentTheme: String(req.body?.content_theme ?? '').trim() || undefined,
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
      if (kind === 'alarm_escalation') {
        const rawAlarms = Array.isArray(req.body?.alarms) ? req.body.alarms.slice(0, 10) : [];
        if (rawAlarms.length === 0) {
          return res.status(400).json({ error: 'Pilih minimal 1 alarm untuk dieskalasi ke Telegram.' });
        }
        const criticalLines: string[] = [];
        const warningLines: string[] = [];
        const reviewTaskIds: Array<{ id: string; title: string }> = [];
        for (const item of rawAlarms as Array<{
          severity?: string;
          badgeLabel?: string;
          title?: string;
          body?: string;
          workspace?: string;
          taskId?: string;
        }>) {
          const line = `• <b>[${escapeHtml(String(item.badgeLabel ?? 'Alarm'))}]</b> ${escapeHtml(String(item.title ?? ''))}${item.body ? `\n   <i>${escapeHtml(String(item.body).slice(0, 140))}</i>` : ''}`;
          if (item.severity === 'critical') criticalLines.push(line);
          else warningLines.push(line);
          if (item.taskId && /review|approval/i.test(String(item.badgeLabel ?? ''))) {
            reviewTaskIds.push({ id: String(item.taskId), title: String(item.title ?? 'Tugas') });
          }
        }
        const noteText = String(req.body?.note ?? '').trim();
        const sections = [
          `🚨 <b>Eskalasi Alarm MIX-PRO</b> (${rawAlarms.length} item)`,
          noteText ? `📝 <i>${escapeHtml(noteText.slice(0, 200))}</i>` : '',
          criticalLines.length ? `\n🔴 <b>KRITIS (${criticalLines.length}):</b>\n${criticalLines.join('\n')}` : '',
          warningLines.length ? `\n🟠 <b>PERHATIAN (${warningLines.length}):</b>\n${warningLines.join('\n')}` : '',
        ].filter(Boolean);
        const delivery = await broadcastToAllowedChats(sections.join('\n'), {
          inlineKeyboard: reviewTaskIds.slice(0, 3).map((item) => [
            { text: `✅ ACC: ${item.title.slice(0, 20)}`, callback_data: `approve_task:${item.id}` },
            { text: '🔁 Revisi', callback_data: `revise_task:${item.id}` },
          ]),
        });
        await logAiReportSafe(caller.admin, {
          business_unit_id: req.body?.business_unit_id ? String(req.body.business_unit_id) : null,
          report_kind: 'digest',
          source_channel: 'web',
          summary: `Eskalasi Alarm ke Telegram (${rawAlarms.length} item)`,
          payload: { count: rawAlarms.length, critical: criticalLines.length, warning: warningLines.length },
        });
        return res.status(200).json({ ok: true, delivery });
      }
      if (kind === 'content_performance') {
        const unitId = req.body?.business_unit_id ? String(req.body.business_unit_id) : null;
        const windowHours = Number(req.body?.window_hours) || 6;
        if (req.body?.sync_first === true) {
          await syncCloudAccounts(caller.admin, { unitId, timeoutBudgetMs: 18_000 }).catch(() => null);
        }
        const digest = await collectContentPerformanceDigest(caller.admin, { unitId, windowHours });
        const html = formatContentPerformanceTelegramHtml(digest);
        const delivery = await broadcastToAllowedChats(html);
        await logAiReportSafe(caller.admin, {
          business_unit_id: unitId,
          report_kind: 'digest',
          source_channel: 'web',
          summary: `Laporan Performa Konten (${digest.totalPostsTracked} konten, ${digest.newUploadsInWindow.length} baru/${windowHours}j)`,
          payload: {
            totals: digest.totals,
            new_uploads: digest.newUploadsInWindow.length,
            window_hours: windowHours,
          },
        });
        return res.status(200).json({ ok: true, delivery, digest });
      }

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

    if (action === 'research_content') {
      const query = String(req.body?.query ?? '').trim();
      if (!query) {
        return res.status(400).json({ error: 'Isi topik, produk, atau kata kunci riset terlebih dahulu.' });
      }
      const platformRaw = String(req.body?.platform ?? 'all').trim().toLowerCase();
      const platform = (['tiktok', 'instagram', 'youtube', 'all'].includes(platformRaw)
        ? platformRaw
        : 'all') as 'tiktok' | 'instagram' | 'youtube' | 'all';
      const goalRaw = String(req.body?.goal ?? 'viral_reach').trim().toLowerCase();
      const goal = (['viral_reach', 'conversion', 'education', 'authority'].includes(goalRaw)
        ? goalRaw
        : 'viral_reach') as 'viral_reach' | 'conversion' | 'education' | 'authority';

      const result = await researchContentTopicsWithGemini({
        query: query.slice(0, 240),
        businessUnit: String(req.body?.business_unit ?? '').trim() || undefined,
        themeBlueprint: String(req.body?.theme_blueprint ?? '').trim() || undefined,
        platform,
        goal,
        existingReferenceUrl: String(req.body?.reference_url ?? '').trim() || undefined,
      });

      await logAiReportSafe(caller.admin, {
        report_kind: 'idea_score',
        source_channel: 'web',
        summary: `Riset Konten (${result.used_live_web_search ? 'Live Web + AI' : 'AI'}): ${query.slice(0, 90)}`,
        payload: {
          query,
          ideas_count: result.reference_ideas.length,
          sources_count: result.grounding_sources.length,
          used_live_web_search: result.used_live_web_search,
        },
        business_unit_id: req.body?.business_unit_id ? String(req.body.business_unit_id) : null,
      });

      return res.status(200).json({ ok: true, result });
    }

    if (action === 'draft_product_spec') {
      const articleName = String(req.body?.article_name ?? '').trim();
      if (!articleName) {
        return res.status(400).json({ error: 'Nama artikel wajib diisi.' });
      }
      const validScopes = new Set<ProductAiScope>([
        'recommendations',
        'colors',
        'materials',
        'size_chart',
        'sides',
        'pattern',
        'pricing',
        'sampling_qc',
        'full',
      ]);
      const rawScope = String(req.body?.scope ?? 'pattern').trim() as ProductAiScope;
      const scope: ProductAiScope = validScopes.has(rawScope) ? rawScope : 'pattern';

      const baseInput = {
        articleCode: String(req.body?.article_code ?? '').trim(),
        articleName,
        category: String(req.body?.category ?? 'T-Shirt / Shirt').trim(),
        subCategory: String(req.body?.sub_category ?? '').trim() || undefined,
        businessUnit: String(req.body?.business_unit ?? '').trim() || undefined,
        genderTarget: String(req.body?.gender_target ?? '').trim() || undefined,
        briefIntent: String(req.body?.brief_intent ?? '').trim() || undefined,
        targetUser: String(req.body?.target_user ?? '').trim() || undefined,
        materials: Array.isArray(req.body?.materials) ? req.body.materials.map(String) : undefined,
        colorways: Array.isArray(req.body?.colorways) ? req.body.colorways.map(String) : undefined,
        sizeSet: Array.isArray(req.body?.size_set) ? req.body.size_set.map(String) : undefined,
        sizeStandard: String(req.body?.size_standard ?? '').trim() || undefined,
      };

      const result =
        scope === 'full'
          ? await draftProductSpecWithGemini(baseInput)
          : await draftProductSectionWithGemini(baseInput, scope);

      // PATEN product spec drafts belong strictly to Product Launch OS — do not pollute Creative Hub AI history.
      return res.status(200).json({ ok: true, scope, result });
    }

    if (action === 'draft_article_brief') {
      const promptText = String(req.body?.prompt ?? '').trim();
      if (!promptText) {
        return res.status(400).json({ error: 'Isi ide atau deskripsi singkat produk terlebih dahulu.' });
      }
      const result = await draftArticleBriefWithGemini({
        prompt: promptText.slice(0, 600),
        businessUnit: String(req.body?.business_unit ?? '').trim() || undefined,
      });
      return res.status(200).json({ ok: true, result });
    }

    if (action === 'sync_article_to_creative') {
      if (!caller.canEdit) {
        return res.status(403).json({ error: 'Hanya operator/admin yang dapat menyinkronkan artikel ke Creative Hub.' });
      }
      const articleCode = String(req.body?.article_code ?? '').trim();
      const articleName = String(req.body?.article_name ?? '').trim();
      if (!articleName) {
        return res.status(400).json({ error: 'Nama artikel wajib diisi.' });
      }
      const unitLabel = String(req.body?.business_unit ?? '').trim().toLowerCase();
      const releaseDate = String(req.body?.target_release_date ?? '').trim() || null;
      const copywriting = String(req.body?.copywriting ?? '').trim();
      const patternSummary = String(req.body?.pattern_summary ?? '').trim();
      const sellingPoints = Array.isArray(req.body?.selling_points)
        ? req.body.selling_points.map(String).filter(Boolean)
        : [];
      const angles = Array.isArray(req.body?.content_angles)
        ? (req.body.content_angles as Array<{
            title?: string;
            platform?: string;
            hook?: string;
            brief?: string;
            deliverable?: string;
          }>)
        : [];

      // Resolve matching business_unit_id from business_units table
      const { data: units } = await caller.admin
        .from('business_units')
        .select('id, code, name')
        .limit(50);
      const matchedUnit = (units ?? []).find((u) => {
        const name = String(u.name ?? '').toLowerCase();
        const code = String(u.code ?? '').toLowerCase().replace(/_/g, ' ');
        return unitLabel && (name.includes(unitLabel) || unitLabel.includes(name) || code.includes(unitLabel));
      });
      const businessUnitId = (matchedUnit?.id as string | undefined) ?? null;

      const campaignName = `Launch: ${articleCode ? `[${articleCode}] ` : ''}${articleName}`.slice(0, 155);
      const objective = [
        copywriting,
        sellingPoints.length ? `Selling Points:\n- ${sellingPoints.join('\n- ')}` : '',
        patternSummary ? `Detail Pola & Model:\n${patternSummary}` : '',
      ]
        .filter(Boolean)
        .join('\n\n')
        .slice(0, 1950);

      // Reuse existing campaign with same name if already synced
      const { data: existingCamp } = await caller.admin
        .from('creative_campaigns')
        .select('id, name')
        .eq('name', campaignName)
        .limit(1)
        .maybeSingle();

      let campaignId: string;
      if (existingCamp) {
        campaignId = existingCamp.id as string;
      } else {
        const { data: createdCamp, error: campErr } = await caller.admin
          .from('creative_campaigns')
          .insert({
            name: campaignName,
            objective,
            status: 'active',
            ends_on: releaseDate && /^\d{4}-\d{2}-\d{2}$/.test(releaseDate) ? releaseDate : null,
            business_unit_id: businessUnitId,
            owner_id: caller.user.id,
          })
          .select('id, name')
          .single();
        if (campErr || !createdCamp) {
          throw new Error(`Gagal membuat kampanye Creative Hub: ${campErr?.message ?? 'unknown'}`);
        }
        campaignId = createdCamp.id as string;
      }

      const defaultAngles = angles.length
        ? angles
        : [
            {
              title: `[BTS Pola & Bahan] ${articleName}`,
              platform: 'tiktok',
              hook: `Lihat detail pola & bahan asli ${articleName} sebelum rilis!`,
              brief: `${patternSummary || 'Dokumentasikan proses pola, bahan, jahitan, dan QC sampel.'}\n\nSelling points: ${sellingPoints.join('; ')}`,
              deliverable: 'Video vertikal 30-45s BTS Pola & Bahan',
            },
            {
              title: `[Showcase Model & Fitting] ${articleName}`,
              platform: 'instagram',
              hook: `Detail siluet & jatuhnya ${articleName} saat dipakai.`,
              brief: `${copywriting || 'Tampilkan fitting model dari depan, samping, dan close-up jahitan/aksesori.'}`,
              deliverable: 'Reels / Video Fitting Showcase 30-45s',
            },
            {
              title: `[Launch CTA] ${articleName}`,
              platform: 'instagram',
              hook: `${articleName} resmi rilis! Stok batch awal terbatas.`,
              brief: `${copywriting}\n\nKeunggulan:\n- ${sellingPoints.join('\n- ')}`,
              deliverable: 'Video Launch + Carousel Katalog',
            },
          ];

      const validPlatforms = new Set(['instagram', 'tiktok', 'youtube', 'threads', 'x', 'facebook', 'marketplace']);
      const { data: existingTasks } = await caller.admin
        .from('creative_tasks')
        .select('id, title')
        .eq('campaign_id', campaignId)
        .neq('status', 'cancelled')
        .limit(100);
      const existingTitles = new Set(
        (existingTasks ?? []).map((t) => String(t.title ?? '').trim().toLowerCase()),
      );

      const taskRows = defaultAngles
        .slice(0, 6)
        .map((angle) => {
          const rawPlat = String(angle.platform ?? 'instagram').toLowerCase();
          const platform = validPlatforms.has(rawPlat) ? rawPlat : 'instagram';
          return {
            campaign_id: campaignId,
            business_unit_id: businessUnitId,
            title: String(angle.title ?? `Konten ${articleName}`).slice(0, 155),
            brief: [angle.hook ? `Hook 3s: ${angle.hook}` : '', angle.brief ?? ''].filter(Boolean).join('\n\n').slice(0, 1950),
            platform,
            status: 'todo',
            workstream: 'creative',
            output_type: 'video',
            deliverable: String(angle.deliverable ?? 'Video Konten Launch').slice(0, 240),
            publish_on: releaseDate && /^\d{4}-\d{2}-\d{2}$/.test(releaseDate) ? releaseDate : null,
          };
        })
        .filter((row) => !existingTitles.has(row.title.trim().toLowerCase()));

      let insertedTasks: Array<{ id: string; title: string; platform: string }> = [];
      if (taskRows.length > 0) {
        const { data, error: tasksErr } = await caller.admin
          .from('creative_tasks')
          .insert(taskRows)
          .select('id, title, platform');
        if (tasksErr) {
          throw new Error(`Kampanye dibuat, namun gagal membuat tugas konten: ${tasksErr.message}`);
        }
        insertedTasks = (data ?? []) as Array<{ id: string; title: string; platform: string }>;
      }

      return res.status(200).json({
        ok: true,
        campaign: { id: campaignId, name: campaignName },
        tasks_created: insertedTasks.length,
        tasks_skipped: defaultAngles.slice(0, 6).length - taskRows.length,
        tasks: insertedTasks,
        creative_url: '/launch/app/creative?section=campaigns',
      });
    }

    return res.status(400).json({
      error: 'Action tidak dikenal.',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan saat memanggil AI Gemini.';
    return res.status(500).json({ error: message });
  }
}
