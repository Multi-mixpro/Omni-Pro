import { describe, expect, it } from 'vitest';
import {
  getAllNavigableItems,
  getVisibleSubTabs,
  getWorkspaceForSection,
  resolveSection,
  WORKSPACES,
} from './sectionRouting';

describe('7-Workspace Creative Hub routing & legacy 15-section compatibility', () => {
  it('condenses sidebar into exactly 7 workspaces', () => {
    expect(WORKSPACES).toHaveLength(7);
  });

  it('preserves all 15 legacy ?section= links plus new ai hub', () => {
    const legacy = [
      'overview',
      'inbox',
      'decisions',
      'ideas',
      'studio',
      'work',
      'calendar',
      'routines',
      'assets',
      'campaigns',
      'ads',
      'accounts',
      'analytics',
      'team',
      'access',
      'ai',
    ] as const;

    for (const sec of legacy) {
      expect(resolveSection(sec, { isOwnerRole: true })).toBe(sec);
      expect(getWorkspaceForSection(sec)).toBeTruthy();
    }
  });

  it('falls back safely for non-admin accessing access section and mine=1 flag', () => {
    expect(resolveSection('access', { isOwnerRole: false })).toBe('team');
    expect(resolveSection(null, { isOwnerRole: false, mineFlag: true })).toBe('work');
    expect(resolveSection('unknown', { isOwnerRole: false })).toBe('overview');
  });

  it('hides admin-only access subtab for non-owners', () => {
    const teamWs = getWorkspaceForSection('team');
    expect(getVisibleSubTabs(teamWs, true).map((t) => t.id)).toEqual(['team', 'access']);
    expect(getVisibleSubTabs(teamWs, false).map((t) => t.id)).toEqual(['team']);
    expect(getAllNavigableItems(false).some((item) => item.id === 'access')).toBe(false);
  });
});
