import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, X } from 'lucide-react';

/**
 * Admin feedback: every save/delete in the dashboard reports success or a clear error
 * (never a silent failure). Messages are shown by <AdminToaster/> in AdminLayout.
 */
export type AdminNoticeKind = 'success' | 'error';
interface AdminNotice { id: number; kind: AdminNoticeKind; message: string }
const EVENT = 'thedl_admin_notice';
let seq = 0;

export function notify(kind: AdminNoticeKind, message: string) {
  window.dispatchEvent(new CustomEvent<AdminNotice>(EVENT, { detail: { id: ++seq, kind, message } }));
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

/**
 * Runs a dashboard save/delete. Shows `successMessage` on success, or the error on
 * failure, and returns whether it succeeded - so callers can keep an editor open
 * (and the editor's unsaved changes) when saving fails.
 */
export async function adminSave(action: () => Promise<unknown>, successMessage: string): Promise<boolean> {
  try {
    await action();
    notify('success', successMessage);
    return true;
  } catch (err) {
    console.error(err);
    notify('error', errorText(err));
    return false;
  }
}

export const AdminToaster: React.FC = () => {
  const [notices, setNotices] = useState<AdminNotice[]>([]);
  useEffect(() => {
    const onNotice = (e: Event) => {
      const n = (e as CustomEvent<AdminNotice>).detail;
      setNotices(list => [...list.slice(-3), n]);
      // Errors stay until dismissed; confirmations fade after a few seconds.
      if (n.kind === 'success') setTimeout(() => setNotices(list => list.filter(x => x.id !== n.id)), 4000);
    };
    window.addEventListener(EVENT, onNotice);
    return () => window.removeEventListener(EVENT, onNotice);
  }, []);

  if (!notices.length) return null;
  return (
    <div className="fixed bottom-4 right-4 z-[100] flex w-[min(26rem,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
      {notices.map(n => (
        <div
          key={n.id}
          role={n.kind === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm shadow-lg ${
            n.kind === 'error' ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {n.kind === 'error'
            ? <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
            : <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />}
          <span className="flex-1 break-words">{n.message}</span>
          <button
            type="button"
            onClick={() => setNotices(list => list.filter(x => x.id !== n.id))}
            className="rounded p-0.5 opacity-60 hover:opacity-100"
            aria-label="Dismiss message"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
