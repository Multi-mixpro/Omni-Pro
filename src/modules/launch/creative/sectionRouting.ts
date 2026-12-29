/**
 * Minimalist 7-Workspace Navigation & Legacy 15-Section URL Compatibility.
 * Keeps every existing `?section=...` deep link and Telegram/Notification target working seamlessly
 * while compressing the sidebar from 15 noisy links into 7 focused workspaces + inline sub-tabs.
 */

export type CreativeSection =
  | 'overview'
  | 'inbox'
  | 'decisions'
  | 'ideas'
  | 'research'
  | 'studio'
  | 'work'
  | 'calendar'
  | 'routines'
  | 'assets'
  | 'campaigns'
  | 'ads'
  | 'accounts'
  | 'monitor'
  | 'analytics'
  | 'ai'
  | 'team'
  | 'access';

export type WorkspaceKey = 'home' | 'ideas' | 'production' | 'campaigns' | 'channels' | 'ai' | 'team';

export interface WorkspaceSubTab {
  id: CreativeSection;
  label: string;
  adminOnly?: boolean;
}

export interface WorkspaceDefinition {
  key: WorkspaceKey;
  label: string;
  defaultSection: CreativeSection;
  footer?: boolean;
  subTabs: WorkspaceSubTab[];
}

export const WORKSPACES: readonly WorkspaceDefinition[] = [
  {
    key: 'home',
    label: 'Beranda',
    defaultSection: 'overview',
    subTabs: [
      { id: 'overview', label: 'Ringkasan' },
      { id: 'inbox', label: 'Kotak Tindakan' },
      { id: 'decisions', label: 'Review & ACC' },
    ],
  },
  {
    key: 'ideas',
    label: 'Bank Ide',
    defaultSection: 'ideas',
    subTabs: [
      { id: 'ideas', label: 'Ide & Copy' },
      { id: 'research', label: 'Riset & Tema AI' },
      { id: 'studio', label: 'Studio Brief' },
    ],
  },
  {
    key: 'production',
    label: 'Produksi Konten',
    defaultSection: 'work',
    subTabs: [
      { id: 'work', label: 'Worksheet & Kanban' },
      { id: 'calendar', label: 'Kalender' },
      { id: 'routines', label: 'Rutinitas' },
      { id: 'assets', label: 'Aset' },
    ],
  },
  {
    key: 'campaigns',
    label: 'Kampanye',
    defaultSection: 'campaigns',
    subTabs: [
      { id: 'campaigns', label: 'Portofolio' },
      { id: 'ads', label: 'Iklan & Evaluasi' },
    ],
  },
  {
    key: 'channels',
    label: 'Kanal & Akun',
    defaultSection: 'accounts',
    subTabs: [
      { id: 'accounts', label: 'Multi-Akun & Sync' },
      { id: 'monitor', label: 'Monitor Konten' },
      { id: 'analytics', label: 'Analitik & Anggaran' },
    ],
  },
  {
    key: 'ai',
    label: 'AI & Render',
    defaultSection: 'ai',
    subTabs: [{ id: 'ai', label: 'Gemini, Telegram & Render' }],
  },
  {
    key: 'team',
    label: 'Tim & Akses',
    defaultSection: 'team',
    footer: true,
    subTabs: [
      { id: 'team', label: 'Tim & PIC' },
      { id: 'access', label: 'Hak Akses', adminOnly: true },
    ],
  },
] as const;

export const SECTION_DESCRIPTIONS: Record<CreativeSection, string> = {
  overview: 'Target mingguan, jadwal utama, dan prioritas tim.',
  inbox: 'Hambatan, keterlambatan, dan tindak lanjut diskusi.',
  decisions: 'Tugas yang menunggu ACC review atau persetujuan Anda.',
  ideas: 'Kumpulkan ide, skrip, dan referensi lalu ubah menjadi tugas.',
  research: 'Pustaka jenis tema referensi & riset konten viral live langsung dari AI Gemini.',
  studio: 'Kelola brief dan versi naskah dari tugas produksi.',
  work: 'Kelola produksi konten dari brief hingga bukti tayang.',
  calendar: 'Jadwal deadline, publikasi, dan evaluasi kanal.',
  routines: 'Rutinitas harian dan optimasi operasional lintas platform.',
  assets: 'Pustaka tautan hasil produksi beserta tugas asalnya.',
  campaigns: 'Portofolio kampanye, PIC, progres mingguan, dan anggaran.',
  ads: 'Pantau aktivasi kanal, belanja iklan, dan evaluasi.',
  accounts: 'Worksheet multi-akun, auto-sync YouTube/IG/TikTok, dan performa.',
  monitor: 'Deteksi upload terbaru lintas platform, analitik ER%, auto-refresh 3/6 jam & laporan Telegram.',
  analytics: 'Ringkasan output produksi, publikasi aktual, dan anggaran.',
  ai: 'Kurasi ide AI Gemini, generator naskah 35-55s, laporan Telegram, dan antrean render.',
  team: 'Beban kerja tim dan daftar tugas per PIC.',
  access: 'Izin akun dan aturan akses ruang kerja Creative Hub.',
};

const VALID_SECTIONS = new Set<CreativeSection>(
  WORKSPACES.flatMap((ws) => ws.subTabs.map((t) => t.id)),
);

export function resolveSection(
  requested: string | null | undefined,
  options: { isOwnerRole: boolean; mineFlag?: boolean },
): CreativeSection {
  if (requested && VALID_SECTIONS.has(requested as CreativeSection)) {
    if (requested === 'access' && !options.isOwnerRole) return 'team';
    return requested as CreativeSection;
  }
  return options.mineFlag ? 'work' : 'overview';
}

export function getWorkspaceForSection(section: CreativeSection): WorkspaceDefinition {
  return (
    WORKSPACES.find((ws) => ws.subTabs.some((t) => t.id === section)) ?? WORKSPACES[0]
  );
}

export function getVisibleSubTabs(workspace: WorkspaceDefinition, isOwnerRole: boolean): WorkspaceSubTab[] {
  return workspace.subTabs.filter((tab) => !tab.adminOnly || isOwnerRole);
}

export function getAllNavigableItems(isOwnerRole: boolean): Array<{ id: CreativeSection; label: string; group: string }> {
  return WORKSPACES.flatMap((ws) =>
    getVisibleSubTabs(ws, isOwnerRole).map((tab) => ({
      id: tab.id,
      label: ws.subTabs.length === 1 ? ws.label : `${ws.label} — ${tab.label}`,
      group: ws.label,
    })),
  );
}
