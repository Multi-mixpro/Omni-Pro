import { ArticleStage } from '../types';

interface StageStyle {
  badge: string;
  dot: string;
}

const STAGE_STYLES: Record<ArticleStage, StageStyle> = {
  'Prospect': { badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200', dot: 'bg-slate-400' },
  'Specification': { badge: 'bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300', dot: 'bg-sky-500' },
  'Source & Pattern': { badge: 'bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300', dot: 'bg-violet-500' },
  'Sampling': { badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300', dot: 'bg-amber-500' },
  'Costing': { badge: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/50 dark:text-fuchsia-300', dot: 'bg-fuchsia-500' },
  'Production Plan': { badge: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300', dot: 'bg-indigo-500' },
  'Production': { badge: 'bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-300', dot: 'bg-orange-500' },
  'Launch': { badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300', dot: 'bg-emerald-500' },
};

export function stageBadgeClass(stage: ArticleStage): string {
  return STAGE_STYLES[stage]?.badge || 'bg-teal-100 text-[#087E79] dark:bg-teal-900/50 dark:text-teal-300';
}

export function stageDotClass(stage: ArticleStage): string {
  return STAGE_STYLES[stage]?.dot || 'bg-[#087E79]';
}
