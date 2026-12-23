import React, { useMemo, useState } from 'react';
import { CheckSquare, Square, Globe, EyeOff, X } from 'lucide-react';
import { notify } from './adminNotify';

/**
 * Bulk publishing for admin lists (articles, pages): status filter, checkboxes,
 * select all / deselect all, selected count, and Publish / Unpublish Selected with a
 * confirmation dialog. The actual update is done by the caller's `onApply`, which
 * changes only the published flag.
 */
export type StatusFilter = 'all' | 'published' | 'draft';

interface Item { id: string; title: string; published?: boolean }

export function useBulkSelection<T extends Item>(items: T[]) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const visible = useMemo(
    () => items.filter(i => filter === 'all' || (filter === 'published' ? i.published : !i.published)),
    [items, filter]
  );
  const visibleIds = useMemo(() => new Set(visible.map(i => i.id)), [visible]);
  // Only items currently shown can be selected; changing the filter drops hidden selections.
  const selectedVisible = useMemo(() => visible.filter(i => selected.has(i.id)), [visible, selected]);
  return {
    filter,
    setFilter: (f: StatusFilter) => { setFilter(f); setSelected(new Set()); },
    visible,
    selected: selectedVisible,
    isSelected: (id: string) => selected.has(id) && visibleIds.has(id),
    toggle: (id: string) => setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    }),
    selectAll: () => setSelected(new Set(visible.map(i => i.id))),
    clear: () => setSelected(new Set()),
    counts: {
      all: items.length,
      published: items.filter(i => i.published).length,
      draft: items.filter(i => !i.published).length,
    },
  };
}

type Selection<T extends Item> = ReturnType<typeof useBulkSelection<T>>;

interface ToolbarProps<T extends Item> {
  noun: { one: string; many: string };
  selection: Selection<T>;
  /** Performs the update; must change only the published flag. Returns the number changed. */
  onApply: (ids: string[], published: boolean) => Promise<{ updated: number }>;
  onDone: () => Promise<void> | void;
}

export function BulkPublishToolbar<T extends Item>({ noun, selection, onApply, onDone }: ToolbarProps<T>) {
  const [pending, setPending] = useState<null | boolean>(null);
  const [busy, setBusy] = useState(false);
  const count = selection.selected.length;
  const toPublish = selection.selected.filter(i => !i.published);
  const toUnpublish = selection.selected.filter(i => i.published);
  const targets = pending === null ? [] : pending ? toPublish : toUnpublish;

  const run = async () => {
    if (pending === null) return;
    setBusy(true);
    try {
      const res = await onApply(targets.map(t => t.id), pending);
      notify('success', `${res.updated} ${res.updated === 1 ? noun.one : noun.many} ${pending ? 'published' : 'unpublished'}.`);
      selection.clear();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'The bulk update failed. Nothing may have changed; reload and check.');
    } finally {
      setBusy(false);
      setPending(null);
      await onDone();
    }
  };

  const filterButton = (f: StatusFilter, label: string, n: number) => (
    <button
      key={f}
      type="button"
      onClick={() => selection.setFilter(f)}
      aria-pressed={selection.filter === f}
      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${selection.filter === f ? 'bg-brand-dark text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
    >
      {label} ({n})
    </button>
  );

  return (
    <div className="p-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
        {filterButton('all', 'All', selection.counts.all)}
        {filterButton('published', 'Published', selection.counts.published)}
        {filterButton('draft', 'Drafts', selection.counts.draft)}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={selection.selectAll} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-brand-blue">
          <CheckSquare className="w-3.5 h-3.5" /> Select all ({selection.visible.length})
        </button>
        <button type="button" onClick={selection.clear} disabled={count === 0} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-brand-blue disabled:opacity-40">
          <Square className="w-3.5 h-3.5" /> Deselect all
        </button>
        <span className="text-xs text-slate-500 px-1" aria-live="polite" data-testid="bulk-count">
          {count} selected
        </span>
        <button
          type="button"
          disabled={toPublish.length === 0 || busy}
          onClick={() => setPending(true)}
          className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold disabled:opacity-40"
        >
          <Globe className="w-3.5 h-3.5" /> Publish selected{toPublish.length ? ` (${toPublish.length})` : ''}
        </button>
        <button
          type="button"
          disabled={toUnpublish.length === 0 || busy}
          onClick={() => setPending(false)}
          className="inline-flex items-center gap-1.5 bg-slate-700 hover:bg-slate-800 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold disabled:opacity-40"
        >
          <EyeOff className="w-3.5 h-3.5" /> Unpublish selected{toUnpublish.length ? ` (${toUnpublish.length})` : ''}
        </button>
      </div>

      {pending !== null && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/60 p-4" role="dialog" aria-modal="true" aria-labelledby="bulk-confirm-title">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 p-5">
              <h2 id="bulk-confirm-title" className="font-serif text-lg font-bold text-brand-dark">
                {pending ? 'Publish' : 'Unpublish'} {targets.length} {targets.length === 1 ? noun.one : noun.many}?
              </h2>
              <button type="button" onClick={() => setPending(null)} aria-label="Cancel" className="p-1 text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-3 text-sm text-slate-700">
              <p>
                {pending
                  ? `These ${noun.many} will become visible on the website. Their dates, authors, content, addresses and SEO details stay exactly as they are.`
                  : `These ${noun.many} will be hidden from visitors. Nothing is deleted; you can publish them again at any time.`}
              </p>
              <ul className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1" data-testid="bulk-confirm-list">
                {targets.slice(0, 50).map(t => <li key={t.id}>{t.title}</li>)}
                {targets.length > 50 && <li className="italic">…and {targets.length - 50} more</li>}
              </ul>
              {pending && <p className="text-[11px] text-slate-500">The website updates immediately; search engines and link previews may take a few minutes.</p>}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
              <button type="button" onClick={() => setPending(null)} className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-brand-dark">Cancel</button>
              <button
                type="button"
                onClick={run}
                disabled={busy}
                className={`px-5 py-2 rounded-lg text-xs font-bold text-white ${pending ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-700 hover:bg-slate-800'} disabled:opacity-50`}
              >
                {busy ? 'Working…' : `${pending ? 'Publish' : 'Unpublish'} ${targets.length}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Checkbox cell for a row. */
export function SelectCell({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <td className="p-4 w-10">
      <input type="checkbox" checked={checked} onChange={onChange} aria-label={`Select ${label}`} className="rounded border-slate-300 text-brand-blue w-4 h-4" />
    </td>
  );
}
