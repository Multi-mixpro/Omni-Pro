import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface ArticleReferenceCard {
  id: string;
  code: string;
  name: string;
  category: string;
  stage: string;
  business_unit_id: string | null;
  business_unit_name: string;
  thumbnail_url: string;
  copywriting: string;
  selling_points: string[];
  colorways: Array<{ name: string; hex: string }>;
  target_release_date: string;
  target_msrp: number | null;
}

export async function listArticleReferenceCards(
  unitId?: string | null,
  signal?: AbortSignal,
): Promise<ArticleReferenceCard[]> {
  let req = supabase.rpc('list_article_reference_cards', {
    p_unit_id: unitId && unitId !== 'all' && unitId !== 'unassigned' ? unitId : null,
  });
  if (signal) req = req.abortSignal(signal);
  const { data, error } = await req;
  if (error) {
    // Graceful fallback if RPC not deployed yet
    if (error.code === 'PGRST202') return [];
    throw error;
  }
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id ?? ''),
    code: String(row.code ?? ''),
    name: String(row.name ?? ''),
    category: String(row.category ?? ''),
    stage: String(row.stage ?? 'Prospect'),
    business_unit_id: row.business_unit_id ? String(row.business_unit_id) : null,
    business_unit_name: String(row.business_unit_name ?? ''),
    thumbnail_url: String(row.thumbnail_url ?? ''),
    copywriting: String(row.copywriting ?? ''),
    selling_points: Array.isArray(row.selling_points) ? row.selling_points.map(String) : [],
    colorways: Array.isArray(row.colorways)
      ? (row.colorways as Array<Record<string, unknown>>).map((c) => ({
          name: String(c.name ?? ''),
          hex: String(c.hex ?? '#1e293b'),
        }))
      : [],
    target_release_date: String(row.target_release_date ?? ''),
    target_msrp: typeof row.target_msrp === 'number' ? row.target_msrp : row.target_msrp ? Number(row.target_msrp) : null,
  }));
}

export function useArticleReferenceCards(unitId?: string | null, enabled = true) {
  return useQuery({
    queryKey: ['paten-article-ref-cards', unitId ?? 'all'],
    queryFn: ({ signal }) => listArticleReferenceCards(unitId, signal),
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function formatArticleReferenceSnippet(card: ArticleReferenceCard): string {
  const parts = [
    `[Referensi Produk PATEN: ${card.code} — ${card.name}]`,
    card.category ? `Kategori: ${card.category} · Stage: ${card.stage}` : '',
    card.target_release_date ? `Target Rilis: ${card.target_release_date}` : '',
    card.target_msrp ? `Harga Retail (MSRP): Rp ${card.target_msrp.toLocaleString('id-ID')}` : '',
    card.colorways.length ? `Varian Warna: ${card.colorways.map((c) => c.name).join(', ')}` : '',
    card.copywriting ? `\nCopywriting:\n${card.copywriting}` : '',
    card.selling_points.length
      ? `\nKeunggulan Utama (USP):\n${card.selling_points.map((p, i) => `${i + 1}. ${p}`).join('\n')}`
      : '',
  ].filter(Boolean);
  return parts.join('\n');
}
