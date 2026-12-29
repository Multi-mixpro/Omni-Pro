/**
 * Authenticated AI Gemini endpoint for MIX-PRO Creative Hub.
 * Supports:
 *   - action: "score_idea"          (strict S-Tier scoring + Stealth Twist options)
 *   - action: "generate_script"     (35-55s video script JSON for Studio & Remotion)
 *   - action: "analyze_performance" (executive AI report from live Supabase metrics)
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  authorizeCreativeCaller,
  collectCreativeSnapshot,
  logAiReportSafe,
  saveScoredIdeaToBank,
} from '../server/creativeAutomation.js';
import {
  analyzeChannelPerformance,
  generateVideoScript,
  scoreReferenceIdea,
} from '../server/geminiCreative.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const caller = await authorizeCreativeCaller(req, res);
  if (!caller) return;

  const action = String(req.body?.action ?? '').trim();

  try {
    if (action === 'score_idea') {
      const title = String(req.body?.title ?? '').trim();
      const url = String(req.body?.url ?? '').trim() || undefined;
      if (!title && !url) {
        return res.status(400).json({ error: 'Isi minimal judul atau URL referensi.' });
      }
      const result = await scoreReferenceIdea({
        title: title || url || 'Referensi Video',
        url,
        notes: String(req.body?.notes ?? '').trim() || undefined,
        targetBrand: String(req.body?.target_brand ?? '').trim() || undefined,
        channelNiche: String(req.body?.channel_niche ?? '').trim() || undefined,
      });

      let savedIdea: { id: string; title: string } | null = null;
      if (req.body?.save_to_bank === true && caller.canEdit && result.verdict !== 'REJECT') {
        savedIdea = await saveScoredIdeaToBank(caller.admin, {
          url,
          title: title || url || 'Ide Referensi AI',
          scoreResult: result,
          businessUnitId: req.body?.business_unit_id ? String(req.body.business_unit_id) : null,
        });
      }

      await logAiReportSafe(caller.admin, {
        report_kind: 'idea_score',
        source_channel: 'web',
        summary: `[${result.verdict} ${result.score}] ${title || url}`,
        payload: result,
        business_unit_id: req.body?.business_unit_id ? String(req.body.business_unit_id) : null,
      });

      return res.status(200).json({ ok: true, result, saved_idea: savedIdea });
    }

    if (action === 'generate_script') {
      const topicOrTitle = String(req.body?.topic ?? req.body?.title ?? '').trim();
      if (!topicOrTitle) {
        return res.status(400).json({ error: 'Isi topik atau judul cerita terlebih dahulu.' });
      }
      const modeRaw = String(req.body?.mode ?? 'bakso_ujo_stealth').trim();
      const mode = (['bakso_ujo_stealth', 'alur_film', 'edukasi_3d', 'motivasi_story'].includes(modeRaw)
        ? modeRaw
        : 'bakso_ujo_stealth') as 'bakso_ujo_stealth' | 'alur_film' | 'edukasi_3d' | 'motivasi_story';

      const result = await generateVideoScript({
        topicOrTitle,
        sourceUrl: String(req.body?.source_url ?? '').trim() || undefined,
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
        payload: { snapshot: payload, analysis },
        business_unit_id: unitId,
      });

      return res.status(200).json({ ok: true, snapshot: payload, analysis });
    }

    return res.status(400).json({
      error: 'Action tidak dikenal. Gunakan score_idea, generate_script, atau analyze_performance.',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan saat memanggil AI Gemini.';
    return res.status(500).json({ error: message });
  }
}
