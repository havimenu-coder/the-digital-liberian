import React, { useState, useEffect } from 'react';
import { Plus, Edit, Trash2, ExternalLink, ArrowRight, Search, AlertTriangle } from 'lucide-react';
import { dataStore, normalizeRedirectSource } from '../lib/storage';
import { adminSave } from './components/adminNotify';
import { Redirect } from '../types';

const STATUS_LABELS: Record<number, string> = {
  301: '301 Permanent (recommended)',
  302: '302 Temporary',
  307: '307 Temporary (keeps method)',
  308: '308 Permanent (keeps method)',
};

export const AdminRedirects: React.FC = () => {
  const [redirects, setRedirects] = useState<Redirect[]>([]);
  const [editing, setEditing] = useState<Redirect | null>(null);
  const [search, setSearch] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = async () => {
    try {
      setRedirects(await dataStore.getRedirects());
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load redirects.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreateNew = () => {
    setEditing({ id: crypto.randomUUID(), source_path: '', target: '', status_code: 301, is_active: true, note: '' });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!(await adminSave(() => dataStore.saveRedirect(editing), 'Redirect saved'))) return;
    await load();
    setEditing(null);
  };

  const handleDelete = async (r: Redirect) => {
    if (!confirm(`Delete the redirect from ${r.source_path}?\n\nVisitors and search engines will then get "page not found" at that old address.`)) return;
    if (!(await adminSave(() => dataStore.deleteRedirect(r.id), 'Redirect deleted'))) return;
    await load();
  };

  const handleToggle = async (r: Redirect) => {
    if (r.is_active && !confirm(`Switch off the redirect from ${r.source_path}?`)) return;
    if (!(await adminSave(() => dataStore.saveRedirect({ ...r, is_active: !r.is_active }), r.is_active ? 'Redirect switched off' : 'Redirect switched on'))) return;
    await load();
  };

  const preview = editing ? normalizeRedirectSource(editing.source_path) : '';
  const q = search.trim().toLowerCase();
  const shown = redirects.filter(r => !q || r.source_path.includes(q) || r.target.toLowerCase().includes(q) || (r.note || '').toLowerCase().includes(q));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-brand-dark">Redirects</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Send visitors and search engines from an old address to its new page. Old WordPress article addresses
            (<code>/article-slug/</code>) are redirected to <code>/blog/article-slug</code> automatically once the article is published,
            so they don&apos;t need an entry here. Changes apply within about 5 minutes.
          </p>
        </div>
        <button
          onClick={handleCreateNew}
          className="inline-flex items-center gap-2 bg-brand-blue hover:bg-brand-blue-hover text-white px-5 py-2.5 rounded-lg text-xs font-bold transition-all shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Add Redirect</span>
        </button>
      </div>

      {loadError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2" role="alert">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <div>Redirects could not be loaded: {loadError}</div>
        </div>
      )}

      {editing && (
        <form onSubmit={handleSave} className="bg-white p-6 rounded-2xl border-2 border-brand-dark shadow-xl space-y-4">
          <h2 className="font-serif text-xl font-bold text-brand-dark border-b border-slate-200 pb-2">
            {redirects.some(r => r.id === editing.id) ? 'Edit Redirect' : 'New Redirect'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="redirect-source" className="block text-xs font-semibold text-slate-700 mb-1">Old address *</label>
              <input
                id="redirect-source"
                type="text"
                required
                value={editing.source_path}
                onChange={e => setEditing({ ...editing, source_path: e.target.value })}
                placeholder="/old-page/ or https://thedigital-librarian.com/old-page/"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                {editing.source_path ? (preview ? <>Saved as <code>{preview}</code> (any letter case, with or without the final slash).</> : <span className="text-rose-600">Enter a path starting with &quot;/&quot; on this site (not /admin or /api).</span>) : 'Paste the old address.'}
              </p>
            </div>
            <div>
              <label htmlFor="redirect-target" className="block text-xs font-semibold text-slate-700 mb-1">New address *</label>
              <input
                id="redirect-target"
                type="text"
                required
                value={editing.target}
                onChange={e => setEditing({ ...editing, target: e.target.value })}
                placeholder="/blog/new-article or https://…"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded"
              />
              <p className="text-[11px] text-slate-500 mt-1">A page on this site (<code>/…</code>) or a full <code>https://</code> address.</p>
            </div>
            <div>
              <label htmlFor="redirect-status" className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
              <select
                id="redirect-status"
                value={editing.status_code}
                onChange={e => setEditing({ ...editing, status_code: Number(e.target.value) as Redirect['status_code'] })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded bg-white"
              >
                {[301, 302, 307, 308].map(c => <option key={c} value={c}>{STATUS_LABELS[c]}</option>)}
              </select>
            </div>
            <div className="flex items-end">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.is_active}
                  onChange={e => setEditing({ ...editing, is_active: e.target.checked })}
                  className="rounded border-slate-300 text-brand-blue w-4 h-4"
                />
                <span>Active</span>
              </label>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="redirect-note" className="block text-xs font-semibold text-slate-700 mb-1">Note (optional)</label>
              <input
                id="redirect-note"
                type="text"
                value={editing.note || ''}
                onChange={e => setEditing({ ...editing, note: e.target.value })}
                placeholder="Why this redirect exists"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-brand-dark">Cancel</button>
            <button type="submit" className="bg-brand-dark hover:bg-brand-blue text-white px-6 py-2 rounded-lg text-xs font-bold">Save Redirect</button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            {redirects.length} redirect{redirects.length === 1 ? '' : 's'} · {redirects.filter(r => r.is_active).length} active
          </div>
          <div className="relative sm:w-72">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Search redirects"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search old or new address…"
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 tracking-wider">
              <tr>
                <th className="p-3">Old address</th>
                <th className="p-3"></th>
                <th className="p-3">New address</th>
                <th className="p-3">Type</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map(r => (
                <tr key={r.id} className={r.is_active ? '' : 'opacity-60'}>
                  <td className="p-3 font-mono text-slate-800" title={r.note || undefined}>{r.source_path}</td>
                  <td className="p-3 text-slate-400"><ArrowRight className="w-3.5 h-3.5" /></td>
                  <td className="p-3 font-mono text-brand-blue break-all">{r.target}</td>
                  <td className="p-3 text-slate-600">{r.status_code}</td>
                  <td className="p-3">
                    <button
                      type="button"
                      onClick={() => handleToggle(r)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${r.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}
                      title={r.is_active ? 'Click to switch off' : 'Click to switch on'}
                    >
                      {r.is_active ? 'Active' : 'Off'}
                    </button>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center justify-end gap-1">
                      <a
                        href={r.source_path}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 text-slate-400 hover:text-brand-blue rounded"
                        aria-label={`Test ${r.source_path} in a new tab`}
                        title="Test in a new tab"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                      <button type="button" onClick={() => setEditing({ ...r })} className="p-1.5 text-slate-400 hover:text-brand-blue rounded" aria-label={`Edit ${r.source_path}`}>
                        <Edit className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => handleDelete(r)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded" aria-label={`Delete ${r.source_path}`}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {shown.length === 0 && !loadError && (
                <tr><td colSpan={6} className="p-8 text-center text-slate-500">{q ? 'No redirects match your search.' : 'No redirects yet.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
