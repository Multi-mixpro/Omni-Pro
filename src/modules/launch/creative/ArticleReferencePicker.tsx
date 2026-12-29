import { useMemo, useState } from 'react';
import { ArrowUpRight, Copy, Check, Package, Search, X } from 'lucide-react';
import {
  formatArticleReferenceSnippet,
  useArticleReferenceCards,
  type ArticleReferenceCard,
} from '../shared/articleReferenceRepository';

export function ArticleReferenceCardPreview({
  card,
  canOpenPaten = false,
  onCopyToBrief,
  onClear,
  compact = false,
}: {
  card: ArticleReferenceCard;
  canOpenPaten?: boolean;
  onCopyToBrief?: (snippet: string) => void;
  onClear?: () => void;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const snippet = formatArticleReferenceSnippet(card);
    if (onCopyToBrief) {
      onCopyToBrief(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      return;
    }
    void navigator.clipboard?.writeText(snippet).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="rounded-xl border border-teal-200/80 bg-teal-50/40 p-3 text-xs dark:border-teal-500/30 dark:bg-teal-950/25">
      <div className="flex items-start gap-2.5">
        {card.thumbnail_url ? (
          <img
            src={card.thumbnail_url}
            alt={card.name}
            className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 bg-white object-cover dark:border-slate-700"
          />
        ) : (
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-lg border border-teal-200 bg-teal-100 text-teal-700 dark:border-teal-700 dark:bg-teal-900/50 dark:text-teal-300">
            <Package size={18} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="rounded bg-teal-700 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                {card.code}
              </span>
              <span className="truncate font-bold text-slate-900 dark:text-white">{card.name}</span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-teal-800 border border-teal-200 dark:bg-slate-800 dark:text-teal-300 dark:border-teal-700">
                {card.stage}
              </span>
            </div>
            {onClear && (
              <button
                type="button"
                onClick={onClear}
                aria-label="Lepas referensi artikel"
                className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
            {card.business_unit_name && <span>Unit: <strong>{card.business_unit_name}</strong></span>}
            {card.target_release_date && <span>Rilis: <strong className="font-mono">{card.target_release_date}</strong></span>}
            {card.target_msrp ? <span>MSRP: <strong className="font-mono">Rp {card.target_msrp.toLocaleString('id-ID')}</strong></span> : null}
          </div>

          {card.colorways.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {card.colorways.slice(0, 6).map((c, idx) => (
                <span
                  key={`${c.name}-${idx}`}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <span className="h-2.5 w-2.5 rounded-full border border-slate-300" style={{ backgroundColor: c.hex }} />
                  {c.name}
                </span>
              ))}
            </div>
          )}

          {!compact && card.selling_points.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                Lihat Copywriting &amp; {card.selling_points.length} Keunggulan (USP)
              </summary>
              <div className="mt-1.5 space-y-1 rounded-lg border border-teal-200/70 bg-white p-2 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                {card.copywriting && <p className="whitespace-pre-wrap">{card.copywriting}</p>}
                <ul className="list-disc pl-4 space-y-0.5">
                  {card.selling_points.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
              </div>
            </details>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-teal-800"
            >
              {copied ? <Check size={12} /> : <Copy size={12} />}
              <span>{copied ? 'Tersalin!' : onCopyToBrief ? '+ Salin USP & Copy ke Brief' : 'Salin USP & Copy'}</span>
            </button>
            {canOpenPaten && (
              <>
                <a
                  href={`/launch/app/projects/${encodeURIComponent(card.id)}?view=brief`}
                  className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-50 dark:border-teal-700 dark:bg-slate-900 dark:text-teal-300"
                >
                  Brief Produk <ArrowUpRight size={11} />
                </a>
                <a
                  href={`/launch/app/projects/${encodeURIComponent(card.id)}?view=detail`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Techpack <ArrowUpRight size={11} />
                </a>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ArticleReferencePicker({
  value,
  onChange,
  unitId,
  canOpenPaten = false,
  onCopyToBrief,
}: {
  value: string;
  onChange: (articleId: string) => void;
  unitId?: string | null;
  canOpenPaten?: boolean;
  onCopyToBrief?: (snippet: string) => void;
}) {
  const [showAllUnits, setShowAllUnits] = useState(false);
  const [query, setQuery] = useState('');
  const cardsQuery = useArticleReferenceCards(showAllUnits ? null : unitId, true);
  const cards = cardsQuery.data ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.business_unit_name.toLowerCase().includes(q),
    );
  }, [cards, query]);

  const selectedCard = useMemo(
    () => cards.find((c) => c.id === value) ?? null,
    [cards, value],
  );

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Package size={14} className="text-teal-600 dark:text-teal-400" />
          <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
            Referensi Artikel PATEN (Opsional)
          </span>
        </div>
        {unitId && unitId !== 'all' && unitId !== 'unassigned' && (
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={showAllUnits}
              onChange={(e) => setShowAllUnits(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Tampilkan semua unit</span>
          </label>
        )}
      </div>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Tautkan hanya bila konten ini mempromosikan produk/artikel tertentu (tidak mencampur daftar produksi pabrik ke antrean konten).
      </p>

      <div className="grid gap-2 sm:grid-cols-[1fr_1.4fr]">
        <div className="relative">
          <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari kode / nama artikel..."
            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        <select
          name="ref_article_id"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          <option value="">-- Tanpa referensi artikel PATEN --</option>
          {filtered.map((card) => (
            <option key={card.id} value={card.id}>
              [{card.code}] {card.name} · {card.stage}{card.target_release_date ? ` · Rilis ${card.target_release_date}` : ''}
            </option>
          ))}
        </select>
      </div>

      {selectedCard && (
        <ArticleReferenceCardPreview
          card={selectedCard}
          canOpenPaten={canOpenPaten}
          onCopyToBrief={onCopyToBrief}
          onClear={() => onChange('')}
        />
      )}
    </div>
  );
}
