import { useState, type FormEvent } from 'react';
import { Link2, Plus } from 'lucide-react';
import { useWorkspaceUnits } from '../data/businessWorkspace';
import { errorText, field, primary } from './CreativeForms';
import { getLinkPreview } from './linkPreview';
import { extractLinks, sourceLabel } from './references';
import { safeOutputUrl, saveIdea } from './repository';

const UNIT_KEY = 'creative_idea_quick_unit';
// Judul halaman yang tidak memberi informasi apa pun tentang isinya.
const GENERIC_TITLE = /^(tiktok|instagram|threads|youtube|facebook|x|log ?in|sign ?up|just a moment)\b/i;

function readUnit() {
  try { return localStorage.getItem(UNIT_KEY) ?? ''; } catch { return ''; }
}

/** Judul dari halaman tautan; menyerah setelah 2,5 detik agar simpan tetap cepat. */
async function titleFor(url: string): Promise<string> {
  const preview = await Promise.race([
    getLinkPreview(url),
    new Promise<null>(resolve => setTimeout(() => resolve(null), 2500)),
  ]);
  const title = preview?.title?.trim() ?? '';
  return title && !GENERIC_TITLE.test(title) ? title : `Referensi ${sourceLabel(url)}`;
}

/** Simpan ide hanya dengan menempel tautan; rinciannya dilengkapi belakangan. */
export function IdeaQuickAdd({ unit, onSaved }: { unit: string; onSaved: (title: string) => void }) {
  const units = useWorkspaceUnits();
  const fixedUnit = unit !== 'all' && unit !== 'unassigned' ? unit : '';
  const [links, setLinks] = useState('');
  const [title, setTitle] = useState('');
  const [chosenUnit, setChosenUnit] = useState(readUnit);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const activeUnits = units.data?.filter(row => row.is_active) ?? [];
  const unitId = fixedUnit
    || (activeUnits.some(row => row.id === chosenUnit) ? chosenUnit : activeUnits.length === 1 ? activeUnits[0].id : '');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const urls = [...new Set(extractLinks(links).map(safeOutputUrl).filter(Boolean))];
    if (!urls.length) return setError('Tempel minimal satu tautan http atau https.');
    if (urls.length > 5) return setError('Maksimal 5 tautan per ide.');
    if (urls.some(url => url.length > 1024)) return setError('Ada tautan yang lebih panjang dari 1024 karakter.');
    if (!unitId) return setError('Pilih unit bisnis untuk ide ini.');
    setBusy(true);
    setError('');
    try {
      const finalTitle = (title.trim() || await titleFor(urls[0])).slice(0, 160);
      await saveIdea({
        title: finalTitle, brief: '', platform: 'internal', additional_platforms: [],
        reference_urls: urls, prioritized: false, queue_state: 'candidate', business_unit_id: unitId,
      });
      try { localStorage.setItem(UNIT_KEY, unitId); } catch { /* pilihan hanya tidak diingat */ }
      setLinks('');
      setTitle('');
      onSaved(finalTitle);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label="Tambah ide cepat" aria-busy={busy} className="rounded-2xl border border-indigo-200/80 bg-indigo-50/50 p-2.5 dark:border-indigo-500/20 dark:bg-indigo-500/5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-[2]">
          <Link2 size={14} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={`${field} !pl-8`} value={links} onChange={event => setLinks(event.target.value)} aria-label="Tautan referensi" placeholder="Tempel link TikTok, Threads, Instagram… lalu Enter" />
        </div>
        <input className={`${field} min-w-[130px] flex-1`} value={title} maxLength={160} onChange={event => setTitle(event.target.value)} aria-label="Judul ide (opsional)" placeholder="Judul (opsional)" />
        {!fixedUnit && (
          <select className={`${field} !w-auto`} value={unitId} onChange={event => setChosenUnit(event.target.value)} aria-label="Unit bisnis ide">
            <option value="">Pilih unit</option>
            {activeUnits.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select>
        )}
        <button type="submit" className={`${primary} inline-flex items-center gap-1.5`} disabled={busy || !links.trim()}>
          <Plus size={15} aria-hidden="true" />{busy ? 'Menyimpan…' : 'Simpan ide'}
        </button>
      </div>
      {error && <p role="alert" className="mt-1.5 text-xs font-semibold text-red-700">{error}</p>}
    </form>
  );
}
