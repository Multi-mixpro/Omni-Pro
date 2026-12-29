import { useState, type FormEvent } from 'react';
import { Link2, Plus } from 'lucide-react';
import { useWorkspaceUnits } from '../data/businessWorkspace';
import { useContentThemes } from './contentThemeRepository';
import { errorText, field, primary } from './CreativeForms';
import { getLinkPreview } from './linkPreview';
import { parseProfileUrl } from './profileUrlParser';
import { extractLinks, sourceLabel } from './references';
import { safeOutputUrl, saveIdea, type Idea } from './repository';

const UNIT_KEY = 'creative_idea_quick_unit';
const GENERIC_TITLE = /^(tiktok|instagram|threads|youtube|facebook|x|log ?in|sign ?up|just a moment)\b/i;

function readUnit() {
  try { return localStorage.getItem(UNIT_KEY) ?? ''; } catch { return ''; }
}

async function titleFor(url: string): Promise<string> {
  const preview = await Promise.race([
    getLinkPreview(url),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
  ]);
  const title = preview?.title?.trim() ?? '';
  return title && !GENERIC_TITLE.test(title) ? title : `Referensi ${sourceLabel(url)}`;
}

function detectPlatformFromUrl(url: string): Idea['platform'] {
  const parsed = parseProfileUrl(url);
  if (parsed?.platform) return parsed.platform as Idea['platform'];
  const lower = url.toLowerCase();
  if (lower.includes('tiktok.com')) return 'tiktok';
  if (lower.includes('instagram.com')) return 'instagram';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
  if (lower.includes('threads.net') || lower.includes('threads.com')) return 'threads';
  if (lower.includes('x.com') || lower.includes('twitter.com')) return 'x';
  if (lower.includes('facebook.com') || lower.includes('fb.watch')) return 'facebook';
  return 'internal';
}

export function IdeaQuickAdd({ unit, onSaved }: { unit: string; onSaved: (title: string) => void }) {
  const units = useWorkspaceUnits();
  const fixedUnit = unit !== 'all' && unit !== 'unassigned' ? unit : '';
  const [links, setLinks] = useState('');
  const [title, setTitle] = useState('');
  const [theme, setTheme] = useState('');
  const [chosenUnit, setChosenUnit] = useState(readUnit);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const activeUnits = units.data?.filter((row) => row.is_active) ?? [];
  const unitId =
    fixedUnit ||
    (activeUnits.some((row) => row.id === chosenUnit) ? chosenUnit : activeUnits.length === 1 ? activeUnits[0].id : '');
  const themesQuery = useContentThemes(unitId || unit);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const rawInput = links.trim();
    const urls = [...new Set(extractLinks(rawInput).map(safeOutputUrl).filter(Boolean))];
    const textFallbackTitle = !urls.length ? rawInput : '';
    if (!urls.length && !title.trim() && !textFallbackTitle) {
      return setError('Tulis judul ide atau tempel tautan referensi (http/https).');
    }
    if (urls.length > 5) return setError('Maksimal 5 tautan per ide.');
    if (urls.some((url) => url.length > 1024)) return setError('Ada tautan yang lebih panjang dari 1024 karakter.');
    if (!unitId) return setError('Pilih unit bisnis untuk ide ini.');
    setBusy(true);
    setError('');
    try {
      const finalTitle = (
        title.trim() ||
        textFallbackTitle ||
        (urls[0] ? await titleFor(urls[0]) : 'Ide Konten Baru')
      ).slice(0, 160);
      await saveIdea({
        title: finalTitle,
        brief: textFallbackTitle && title.trim() ? textFallbackTitle : '',
        platform: urls[0] ? detectPlatformFromUrl(urls[0]) : 'tiktok',
        additional_platforms: [],
        content_theme: theme,
        reference_urls: urls,
        prioritized: false,
        queue_state: 'candidate',
        business_unit_id: unitId,
      });
      try { localStorage.setItem(UNIT_KEY, unitId); } catch { /* ignore */ }
      setLinks('');
      setTitle('');
      setTheme('');
      setExpanded(false);
      onSaved(finalTitle);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  }

  const showDetails = expanded || links.trim().length > 0;

  return (
    <form
      onSubmit={submit}
      aria-label="Tambah ide cepat"
      aria-busy={busy}
      className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-2.5 dark:border-indigo-500/20 dark:bg-indigo-500/5"
    >
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Link2 size={14} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            className={`${field} !h-9 !pl-8 !text-xs`}
            value={links}
            onFocus={() => setExpanded(true)}
            onChange={(event) => setLinks(event.target.value)}
            aria-label="Tautan referensi atau judul ide cepat"
            placeholder="Tempel link Shorts/TikTok/Reels ATAU ketik ide langsung… lalu Enter"
          />
        </div>
        <button type="submit" className={`${primary} !h-9 shrink-0 !px-3 !text-xs`} disabled={busy || (!links.trim() && !title.trim())}>
          <Plus size={14} aria-hidden="true" />
          <span>{busy ? 'Menyimpan…' : 'Simpan'}</span>
        </button>
      </div>

      {showDetails && (
        <div className={`mt-2 grid grid-cols-1 gap-2 ${fixedUnit ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
          <input
            className={`${field} !h-8 !py-1 !text-xs`}
            value={title}
            maxLength={160}
            onChange={(event) => setTitle(event.target.value)}
            aria-label="Judul ide (opsional)"
            placeholder="Judul (opsional, auto dari link/teks)"
          />
          <select
            className={`${field} !h-8 !py-1 !text-xs`}
            value={theme}
            onChange={(event) => setTheme(event.target.value)}
            aria-label="Tema konten ide"
          >
            <option value="">Tema / Gaya Video (opsional)</option>
            {(themesQuery.data ?? []).map((t) => (
              <option key={t.id} value={t.name}>{t.name}</option>
            ))}
          </select>
          {!fixedUnit && (
            <select
              className={`${field} !h-8 !py-1 !text-xs`}
              value={unitId}
              onChange={(event) => setChosenUnit(event.target.value)}
              aria-label="Unit bisnis ide"
            >
              <option value="">Pilih unit bisnis…</option>
              {activeUnits.map((row) => (
                <option key={row.id} value={row.id}>{row.name}</option>
              ))}
            </select>
          )}
        </div>
      )}
      {error && <p role="alert" className="mt-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">{error}</p>}
    </form>
  );
}
