import React, { useEffect, useMemo, useState } from 'react';
import { Eye, Save, Globe, EyeOff, History, RotateCcw, Plus, Trash2, AlertTriangle } from 'lucide-react';
import { adminSave } from './components/adminNotify';
import { ImageUploadField } from './components/ImageUploadField';
import {
  CONTENT_SECTIONS, ContentEntry, ContentRevision, getContentEntries, getContentHistory, publishContent,
  restoreRevision, saveContentDraft, sectionStatus, unpublishContent, SectionStatus,
} from '../lib/siteContent';
import { mergeSection, SectionDef } from '../content/registry';

const STATUS: Record<SectionStatus, { label: string; cls: string }> = {
  'built-in': { label: 'Built-in text', cls: 'bg-slate-100 text-slate-600' },
  draft: { label: 'Draft (not live)', cls: 'bg-amber-100 text-amber-800' },
  published: { label: 'Published', cls: 'bg-emerald-100 text-emerald-800' },
  'published-with-draft': { label: 'Published + unpublished changes', cls: 'bg-blue-100 text-blue-800' },
};

const ACTION_LABEL: Record<ContentRevision['action'], string> = {
  publish: 'Live version before publishing',
  unpublish: 'Version that was unpublished',
  restore: 'Draft before a restore',
  save_draft: 'Saved draft',
};

export const AdminWebsiteContent: React.FC = () => {
  const [entries, setEntries] = useState<Record<string, ContentEntry>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState(CONTENT_SECTIONS[0].key);
  const [form, setForm] = useState<Record<string, string | string[]>>({});
  const [history, setHistory] = useState<ContentRevision[] | null>(null);

  const def = CONTENT_SECTIONS.find(s => s.key === selectedKey) as SectionDef;
  const entry = entries[selectedKey];
  const status = sectionStatus(entry);
  const pages = useMemo(() => [...new Set(CONTENT_SECTIONS.map(s => s.page))], []);

  const load = async () => {
    try { setEntries(await getContentEntries()); setLoadError(null); }
    catch (e) { setLoadError(e instanceof Error ? e.message : 'Could not load website content.'); }
  };
  useEffect(() => { load(); }, []);
  // Editing starts from the draft, else the published version, else the built-in text.
  useEffect(() => {
    setForm(mergeSection(def, entry?.draft ?? entry?.published ?? null));
    setHistory(null);
  }, [selectedKey, entries]);

  const dirty = JSON.stringify(form) !== JSON.stringify(mergeSection(def, entry?.draft ?? entry?.published ?? null));

  const save = async () => { if (await adminSave(() => saveContentDraft(def.key, form), 'Draft saved (not live yet)')) await load(); };
  const publish = async () => {
    if (dirty) { alert('Save the draft first, then publish.'); return; }
    if (!confirm(`Publish "${def.page} – ${def.label}"? Visitors will see it immediately.`)) return;
    if (await adminSave(() => publishContent(def.key), 'Published: now live on the website')) await load();
  };
  const unpublish = async () => {
    if (!confirm(`Unpublish "${def.page} – ${def.label}"? Visitors will see the built-in text again. Your draft is kept.`)) return;
    if (await adminSave(() => unpublishContent(def.key), 'Unpublished: built-in text is shown again')) await load();
  };
  const showHistory = async () => {
    try { setHistory(await getContentHistory(def.key)); }
    catch (e) { alert(e instanceof Error ? e.message : 'Could not load history.'); }
  };
  const restore = async (rev: ContentRevision) => {
    if (!confirm('Copy this earlier version into the draft? Nothing changes on the website until you publish.')) return;
    if (await adminSave(() => restoreRevision(def.key, rev), 'Earlier version restored into the draft')) { await load(); await showHistory(); }
  };

  const setField = (name: string, value: string | string[]) => setForm(f => ({ ...f, [name]: value }));

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-brand-dark">Website Content</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-3xl">
          Edit the text, links and images of the website's pages. Changes are saved as a <strong>draft</strong> first;
          use <strong>Preview</strong> to see the page with your draft (only you can see it), then <strong>Publish</strong>.
          Every publish keeps the previous version in <strong>History</strong>.
        </p>
      </div>

      {loadError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex gap-2" role="alert">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" /> <span>{loadError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <nav className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm p-3 space-y-4" aria-label="Sections">
          {pages.map(page => (
            <div key={page}>
              <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">{page}</div>
              <ul className="mt-1 space-y-1">
                {CONTENT_SECTIONS.filter(s => s.page === page).map(s => {
                  const st = STATUS[sectionStatus(entries[s.key])];
                  return (
                    <li key={s.key}>
                      <button type="button" onClick={() => setSelectedKey(s.key)} aria-current={s.key === selectedKey}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 ${s.key === selectedKey ? 'bg-brand-dark text-white' : 'hover:bg-slate-50 text-slate-700'}`}>
                        <span className="font-semibold">{s.label}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${st.cls}`}>{st.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <section className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5" aria-label="Editor">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-serif text-xl font-bold text-brand-dark">{def.page} – {def.label}</h2>
              <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${STATUS[status].cls}`} data-testid="section-status">{STATUS[status].label}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={save} disabled={!dirty} className="inline-flex items-center gap-1.5 bg-brand-dark hover:bg-brand-blue text-white px-3.5 py-2 rounded-lg text-xs font-bold disabled:opacity-40"><Save className="w-3.5 h-3.5" /> Save draft</button>
              <a href={`${def.path}?preview=draft`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 px-3.5 py-2 rounded-lg text-xs font-bold"><Eye className="w-3.5 h-3.5" /> Preview</a>
              <button type="button" onClick={publish} disabled={!entry?.draft || status === 'published'} className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-lg text-xs font-bold disabled:opacity-40"><Globe className="w-3.5 h-3.5" /> Publish</button>
              <button type="button" onClick={unpublish} disabled={!entry?.published} className="inline-flex items-center gap-1.5 bg-slate-700 hover:bg-slate-800 text-white px-3.5 py-2 rounded-lg text-xs font-bold disabled:opacity-40"><EyeOff className="w-3.5 h-3.5" /> Unpublish</button>
              <button type="button" onClick={showHistory} className="inline-flex items-center gap-1.5 bg-white border border-slate-300 hover:border-brand-blue text-slate-700 px-3.5 py-2 rounded-lg text-xs font-bold"><History className="w-3.5 h-3.5" /> History</button>
            </div>
          </div>

          {dirty && <p className="text-[11px] text-amber-700">You have unsaved changes.</p>}

          <div className="space-y-4">
            {def.fields.map(f => {
              const id = `field-${def.key}-${f.name}`;
              const value = form[f.name];
              return (
                <div key={f.name}>
                  <label htmlFor={id} className="block text-xs font-semibold text-slate-700 mb-1">{f.label}</label>
                  {f.type === 'textarea' ? (
                    <textarea id={id} rows={3} value={String(value ?? '')} onChange={e => setField(f.name, e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-300 rounded" />
                  ) : f.type === 'image' ? (
                    <ImageUploadField label="" value={String(value ?? '')} onChange={url => setField(f.name, url)} />
                  ) : f.type === 'list' ? (
                    <div className="space-y-2">
                      {(Array.isArray(value) ? value : []).map((item, i) => (
                        <div key={i} className="flex gap-2">
                          <input aria-label={`${f.itemLabel || 'Item'} ${i + 1}`} value={item} onChange={e => setField(f.name, (value as string[]).map((x, j) => j === i ? e.target.value : x))} className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded" />
                          <button type="button" aria-label={`Remove ${f.itemLabel || 'item'} ${i + 1}`} onClick={() => setField(f.name, (value as string[]).filter((_, j) => j !== i))} className="p-2 text-slate-400 hover:text-rose-600"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      ))}
                      <button type="button" onClick={() => setField(f.name, [...(Array.isArray(value) ? value : []), ''])} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-blue"><Plus className="w-3.5 h-3.5" /> Add {f.itemLabel?.toLowerCase() || 'item'}</button>
                    </div>
                  ) : (
                    <input id={id} type="text" value={String(value ?? '')} onChange={e => setField(f.name, e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-300 rounded" />
                  )}
                  {f.help && <p className="text-[11px] text-slate-500 mt-1">{f.help}</p>}
                </div>
              );
            })}
          </div>

          {history && (
            <div className="border-t border-slate-100 pt-4">
              <h3 className="text-sm font-bold text-brand-dark mb-2">History</h3>
              {history.length === 0 ? <p className="text-xs text-slate-500">No earlier versions yet.</p> : (
                <ul className="space-y-2 text-xs">
                  {history.map(r => (
                    <li key={r.id} className="flex items-center justify-between gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                      <span><strong>{ACTION_LABEL[r.action]}</strong> · {new Date(r.created_at).toLocaleString()} {r.snapshot ? '' : '(built-in text)'}</span>
                      <button type="button" onClick={() => restore(r)} className="inline-flex items-center gap-1 font-semibold text-brand-blue"><RotateCcw className="w-3.5 h-3.5" /> Restore into draft</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
