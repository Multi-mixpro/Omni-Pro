/**
 * Product Launch OS 3.0 - Files and Documents Panel
 * Hybrid Free-Tier Storage:
 *  - Gambar (PNG/JPG/WebP) -> Auto-compressed WebP ke Cloudinary Free (hemat kuota 25 credits/bln)
 *  - Dokumen Tech Pack PDF, Pola DXF/AI/CDR, Excel Size Chart & Video -> Link Google Drive (Rp 0)
 */

import React, { ChangeEvent, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  HardDrive,
  Link2,
  Loader2,
  Plus,
  Upload,
} from 'lucide-react';
import { Article, ArticleFile } from '../../../types';
import { MIXPRO_DRIVE_FOLDERS } from '@/modules/launch/shared/driveArchive';
import {
  deleteArticleMedia,
  uploadArticleMedia,
} from '../../../services/media';
import { ConfirmDeleteButton } from '../../shared/ConfirmDeleteButton';
import { compressImageForUpload, isCloudinaryUploadUrl } from '../../../utils/cloudinary';

interface FilesPanelProps {
  article: Article;
  onUpdateArticle: (updated: Article) => void;
}

function formatBytes(bytes: number) {
  if (!bytes) return 'Tautan Google Drive / Eksternal';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const FilesPanel: React.FC<FilesPanelProps> = ({
  article,
  onUpdateArticle,
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [showDriveForm, setShowDriveForm] = useState(false);
  const [driveName, setDriveName] = useState('');
  const [driveUrl, setDriveUrl] = useState('');
  const [driveKind, setDriveKind] = useState<ArticleFile['kind']>('TECH_PACK');

  const files = article.files || [];

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || []);
    event.target.value = '';
    if (!selected.length) return;

    setIsUploading(true);
    setMediaError(null);
    try {
      const uploaded: ArticleFile[] = [];
      for (const file of selected) {
        if (!file.type.startsWith('image/')) {
          throw new Error(
            `${file.name}: Dokumen PDF/XLSX/DXF/Video gunakan tombol "Link Google Drive" agar kuota Cloudinary Free tetap aman.`,
          );
        }
        const payload = await compressImageForUpload(file);
        uploaded.push(await uploadArticleMedia(article.id, payload, 'REFERENCE'));
      }
      onUpdateArticle({
        ...article,
        files: [...uploaded, ...files],
        lastUpdated: new Date().toISOString(),
      });
    } catch (reason) {
      setMediaError(
        reason instanceof Error ? reason.message : 'Upload gambar gagal.',
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddDriveLink = (e: React.FormEvent) => {
    e.preventDefault();
    setMediaError(null);
    const cleanName = driveName.trim();
    const cleanUrl = driveUrl.trim();
    if (!cleanName || !/^https?:\/\//i.test(cleanUrl)) {
      setMediaError('Masukkan nama dokumen dan tautan HTTPS (mis. Google Drive) yang valid.');
      return;
    }
    const newEntry: ArticleFile = {
      id: `gdrive-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      url: cleanUrl,
      kind: driveKind,
      mimeType: 'application/vnd.google-apps.file',
      bytes: 0,
      uploadedAt: new Date().toISOString(),
    };
    onUpdateArticle({
      ...article,
      files: [newEntry, ...files],
      lastUpdated: new Date().toISOString(),
    });
    setDriveName('');
    setDriveUrl('');
    setShowDriveForm(false);
  };

  const handleDelete = async (file: ArticleFile) => {
    setDeletingId(file.id);
    setMediaError(null);
    try {
      if (isCloudinaryUploadUrl(file.url)) {
        await deleteArticleMedia(file.id);
      }
      onUpdateArticle({
        ...article,
        files: files.filter((item) => item.id !== file.id),
        lastUpdated: new Date().toISOString(),
      });
    } catch (reason) {
      setMediaError(
        reason instanceof Error ? reason.message : 'Media belum dapat dihapus.',
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4 text-xs text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#087E79]" />
          <span className="font-bold text-slate-900">File Tech Pack, Pola &amp; Dokumen</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={MIXPRO_DRIVE_FOLDERS.patenTechPacks}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-100 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 text-indigo-600" />
            <span>Folder Drive 5 TB</span>
          </a>
          <button
            type="button"
            onClick={() => setShowDriveForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700 transition-colors"
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>Link Google Drive (PDF/Pola)</span>
          </button>
          <label
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[#087E79] font-bold transition-colors ${
              isUploading ? 'cursor-wait opacity-70' : 'cursor-pointer hover:bg-slate-50'
            }`}
          >
            {isUploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
            <span>{isUploading ? 'Mengunggah…' : 'Upload Foto WebP'}</span>
            <input
              type="file"
              multiple
              disabled={isUploading}
              accept=".png,.jpg,.jpeg,.webp"
              onChange={(event) => void handleUpload(event)}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {showDriveForm && (
        <form onSubmit={handleAddDriveLink} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto_auto] gap-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
          <input
            type="text"
            required
            value={driveName}
            onChange={(e) => setDriveName(e.target.value)}
            placeholder="Nama file (mis. Tech Pack & Pola V1.pdf)"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="url"
            required
            value={driveUrl}
            onChange={(e) => setDriveUrl(e.target.value)}
            placeholder="https://drive.google.com/file/d/..."
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
          <select
            value={driveKind}
            onChange={(e) => setDriveKind(e.target.value as ArticleFile['kind'])}
            className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-semibold text-slate-800"
          >
            <option value="TECH_PACK">Tech Pack / Pola</option>
            <option value="SIZE_CHART">Size Chart</option>
            <option value="SAMPLE_EVIDENCE">Bukti Sampel</option>
            <option value="REFERENCE">Referensi</option>
            <option value="OTHER">Lainnya</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            <Plus className="w-3.5 h-3.5" /> Simpan
          </button>
        </form>
      )}

      {mediaError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-800">
          {mediaError}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {files.length ? files.map((file) => {
          const isDrive = file.url.includes('drive.google.com') || file.bytes === 0;
          return (
            <div
              key={file.id}
              className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-3"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                {isDrive ? (
                  <Link2 className="w-5 h-5 shrink-0 text-indigo-600" />
                ) : (
                  <FileText className={`w-5 h-5 shrink-0 ${file.kind === 'SIZE_CHART' ? 'text-indigo-600' : 'text-[#087E79]'}`} />
                )}
                <div className="min-w-0">
                  <h5 className="truncate font-bold text-slate-900">{file.name}</h5>
                  <span className="text-[10px] text-slate-500">
                    {file.kind.replace(/_/g, ' ')} · {formatBytes(file.bytes)}
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <a
                  href={file.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Buka ${file.name}`}
                  className="p-1.5 text-slate-500 hover:text-[#087E79] transition-colors"
                >
                  {isDrive || file.mimeType.startsWith('image/') ? <ExternalLink className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                </a>
                {deletingId === file.id ? (
                  <button type="button" disabled className="p-1.5 text-slate-400 disabled:opacity-50">
                    <Loader2 className="w-4 h-4 animate-spin" />
                  </button>
                ) : (
                  <ConfirmDeleteButton
                    onConfirm={() => void handleDelete(file)}
                    label={`Hapus ${file.name}`}
                    className="p-1.5 text-slate-400 hover:text-rose-600 disabled:opacity-50 transition-colors"
                  />
                )}
              </div>
            </div>
          );
        }) : (
          <div className="sm:col-span-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-7 text-center">
            <FileText className="mx-auto h-6 w-6 text-slate-300" />
            <p className="mt-2 font-bold text-slate-600">Belum ada dokumen tersimpan</p>
            <p className="mt-1 text-[10px] text-slate-500">
              Gunakan <strong>Upload Foto WebP</strong> untuk gambar referensi, dan <strong>Link Google Drive</strong> untuk PDF Tech Pack, file pola DXF/AI/CDR, atau video.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
