import { supabase } from '@/integrations/supabase/client';
import type { NotificationItem } from './useWorkspaceNotifications';

export interface AlarmEscalationPayload {
  alarms: Array<{
    severity: 'critical' | 'warning' | 'info';
    badgeLabel: string;
    title: string;
    body: string;
    workspace: 'creative' | 'launch';
    taskId?: string;
    dueDate?: string;
  }>;
  business_unit_id?: string | null;
  note?: string;
}

export interface AlarmEscalationResponse {
  ok: boolean;
  delivery: {
    sent: number;
    total: number;
  };
  error?: string;
}

export async function escalateAlarmsToTelegram(
  items: NotificationItem[],
  options?: { business_unit_id?: string | null; note?: string },
): Promise<AlarmEscalationResponse> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sesi login tidak ditemukan.');

  const payload: AlarmEscalationPayload = {
    alarms: items.slice(0, 10).map((item) => ({
      severity: item.severity ?? 'warning',
      badgeLabel: item.badgeLabel,
      title: item.title,
      body: item.body,
      workspace: item.workspace,
      taskId: item.taskId,
      dueDate: item.dueDate,
    })),
    business_unit_id: options?.business_unit_id ?? null,
    note: options?.note,
  };

  const res = await fetch('/api/ai-analyze', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      action: 'push_telegram',
      kind: 'alarm_escalation',
      ...payload,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as AlarmEscalationResponse;
  if (!res.ok) {
    throw new Error(body.error || `Gagal mengirim eskalasi alarm ke Telegram (${res.status}).`);
  }
  return body;
}
