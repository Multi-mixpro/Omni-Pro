import { useState } from 'react';
import { AtSign, ExternalLink, Facebook, Globe2, Instagram, Link2, MessageCircle, Music2, ShoppingBag, Users, Youtube } from 'lucide-react';
import type { WorkspaceUnit } from '../data/businessWorkspace';
import { channelPlatforms } from './channelRepository';
import type { SocialAccount } from './commandRepository';
import { safeOutputUrl } from './repository';

function XLogoIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

const icons = {
  instagram: Instagram,
  threads: AtSign,
  x: XLogoIcon,
  tiktok: Music2,
  youtube: Youtube,
  facebook: Facebook,
  whatsapp: MessageCircle,
  marketplace: ShoppingBag,
  website: Globe2,
  other: Link2,
};

const compactFmt = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });

export function PlatformIcon({ platform, size = 17 }: { platform: SocialAccount['platform']; size?: number }) {
  const Icon = icons[platform] ?? Link2;
  return (
    <span className="creative-platform-icon" data-platform={platform} aria-hidden="true">
      <Icon size={size} />
    </span>
  );
}

function shortProfileDisplay(url: string): string {
  try {
    const parsed = new URL(url);
    const cleanHost = parsed.hostname.replace(/^www\./i, '');
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return `${cleanHost}${cleanPath}`.slice(0, 44);
  } catch {
    return url.slice(0, 44);
  }
}

export function AccountIdentity({ account, unit }: { account: SocialAccount; unit?: WorkspaceUnit }) {
  const [failedLogo, setFailedLogo] = useState('');
  const [failedAvatar, setFailedAvatar] = useState('');

  const logo = safeOutputUrl(unit?.logo_url ?? '');
  const profileUrl = safeOutputUrl(account.profile_url ?? '');
  const avatarUrl = safeOutputUrl(account.sync_meta?.avatar_url ?? '');
  const displayName = account.sync_meta?.display_name || account.sync_meta?.channel_title || '';
  const followers =
    typeof account.sync_meta?.followers === 'number' && Number.isFinite(account.sync_meta.followers)
      ? account.sync_meta.followers
      : null;

  const initials =
    unit?.name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || '—';

  const Icon = icons[account.platform] ?? Link2;
  const showAvatar = Boolean(avatarUrl && avatarUrl !== failedAvatar);

  return (
    <div className="flex min-w-0 items-start gap-2.5">
      {showAvatar ? (
        <div className="relative h-10 w-10 shrink-0">
          <img
            src={avatarUrl}
            alt={account.handle}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setFailedAvatar(avatarUrl)}
            className="h-10 w-10 rounded-full border border-slate-200 object-cover dark:border-slate-700"
          />
          <span
            className="creative-platform-icon !absolute -bottom-0.5 -right-0.5 !h-4 !w-4 !rounded-full border border-white dark:border-slate-900"
            data-platform={account.platform}
            aria-hidden="true"
          >
            <Icon size={10} />
          </span>
        </div>
      ) : (
        <PlatformIcon platform={account.platform} />
      )}

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {profileUrl ? (
            <a
              href={profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex max-w-full items-center gap-1 truncate font-semibold text-slate-900 hover:text-indigo-600 hover:underline dark:text-slate-100 dark:hover:text-indigo-400"
              title={`Buka profil ${account.handle}`}
            >
              <span className="truncate">{account.handle}</span>
              <ExternalLink size={11} className="shrink-0 opacity-70" />
            </a>
          ) : (
            <h3 className="truncate font-semibold text-slate-900 dark:text-slate-100">{account.handle}</h3>
          )}
          {followers !== null && (
            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
              <Users size={10} />
              {compactFmt.format(followers)}
            </span>
          )}
        </div>

        {displayName && displayName.toLowerCase() !== account.handle.replace(/^@/, '').toLowerCase() && (
          <p className="truncate text-[11px] font-medium text-slate-600 dark:text-slate-300">{displayName}</p>
        )}

        {profileUrl && (
          <a
            href={profileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-0.5 block truncate font-mono text-[10px] text-indigo-600/90 hover:underline dark:text-indigo-400"
          >
            {shortProfileDisplay(profileUrl)}
          </a>
        )}

        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <span>{channelPlatforms[account.platform]}</span>
          <span className="creative-unit-chip text-[10px]">
            <span className="creative-unit-logo" aria-hidden="true">
              {logo.startsWith('https://') && logo !== failedLogo ? (
                <img src={logo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailedLogo(logo)} />
              ) : (
                initials
              )}
            </span>
            {unit?.name ?? 'Unit bisnis'}
          </span>
          {!account.is_active && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium dark:bg-slate-800">Nonaktif</span>
          )}
        </div>
      </div>
    </div>
  );
}
