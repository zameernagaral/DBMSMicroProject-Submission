/**
 * src/pages/QueryLab.jsx  — Phase 4
 *
 * Full Custom Query Studio with:
 *   - Preset tabs: Approved Queries & Viva Concept Presets (JOINs, GROUP BY, Window Funcs, etc.)
 *   - Free-form SQL Editor (CodeMirror 6, PostgreSQL dialect, Autocomplete)
 *   - Enhanced EXPLAIN visualizer with cost & performance hints
 *   - Sandbox Mode toggle for authorized accounts: executes INSERT / UPDATE / DELETE inside a transaction,
 *     records affected rows and trigger actions, and ALWAYS rolls back.
 *   - Schema browser, Query history, Saved queries, and CSV export.
 */
import { useEffect, useState, useCallback, useRef } from 'react';
import {
  Braces, CirclePlay, Database, Table2, Zap,
  Trash2, Copy, Eraser, ChevronRight,
  FlaskConical, Download, Bookmark, BookOpen,
  History, LayoutList, GraduationCap, ShieldAlert,
  HelpCircle,
} from 'lucide-react';
import { get, post } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Button, Empty, ErrorNote, Loading, Panel } from '../components/Panel';
import RecordCard from '../components/RecordCard';
import SqlEditor from '../components/query/SqlEditor';
import ResultTable from '../components/query/ResultTable';
import ExplainPanel from '../components/query/ExplainPanel';
import SchemaBrowser from '../components/query/SchemaBrowser';
import HistoryPanel from '../components/query/HistoryPanel';
import SavedPanel from '../components/query/SavedPanel';
import SandboxPanel from '../components/query/SandboxPanel';
import { conceptPresets } from '../data/conceptPresets';

function TabBtn({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-2.5 text-sm font-bold transition border-b-2 whitespace-nowrap ${
        active
          ? 'border-accent text-accent'
          : 'border-transparent text-muted hover:text-ink'
      }`}
    >
      {children}
    </button>
  );
}

function IconBtn({ onClick, disabled, title, children, variant = 'ghost' }) {
  const base =
    'inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-bold transition disabled:opacity-40 disabled:cursor-not-allowed';
  const styles = {
    ghost: 'text-muted hover:text-ink hover:bg-bg',
    primary: 'bg-accent text-button hover:bg-accent-hover hover:text-button',
    cyan: 'bg-surface text-ink hover:text-ink hover:bg-bg border border-line',
    lime: 'bg-surface text-ink hover:text-ink hover:bg-bg border border-line',
    amber: 'bg-registration/10 text-registration border border-registration/30 hover:bg-registration/20 hover:text-registration',
  };
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={title} aria-label={title} className={`${base} ${styles[variant]}`}>
      {children}
    </button>
  );
}

const SQL_KEYWORDS = [
  'SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN',
  'ON', 'AND', 'OR', 'NOT', 'IN', 'IS NULL', 'IS NOT NULL', 'ORDER BY', 'GROUP BY',
  'HAVING', 'LIMIT', 'OFFSET', 'UNION', 'ALL', 'DISTINCT', 'AS', 'WITH', 'EXPLAIN',
  'SHOW', 'DESCRIBE', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'CASE', 'WHEN', 'THEN',
  'ELSE', 'END', 'BETWEEN', 'LIKE', 'EXISTS', 'OVER', 'PARTITION BY', 'RANK',
  'ROW_NUMBER', 'DENSE_RANK', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
];

function formatSql(raw) {
  let s = raw.trim();
  for (const kw of SQL_KEYWORDS)
    s = s.replace(new RegExp(`\\b${kw}\\b`, 'gi'), kw);
  const breakers = [
    'FROM', 'WHERE', 'JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN',
    'ORDER BY', 'GROUP BY', 'HAVING', 'LIMIT', 'UNION', 'WITH', 'SET', 'VALUES',
  ];
  for (const kw of breakers)
    s = s.replace(new RegExp(`\\s+${kw}\\b`, 'g'), `\n${kw}`);
  return s;
}

function exportCsv(columns, rows) {
  const escape = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    columns.map(escape).join(','),
    ...rows.map(row => columns.map(c => escape(row[c])).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'query_result.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function SaveModal({ onSave, onCancel, saving, error }) {
  const [name, setName] = useState('');
  return (
    <form onSubmit={event=>{event.preventDefault();onSave(name)}} className="rounded-md border border-line bg-surface px-4 py-3 space-y-2">
      <h2 className="text-base font-semibold">Save this query</h2>
      <label htmlFor="saved-query-name" className="block text-sm font-medium">Query name</label><input
        id="saved-query-name"
        autoFocus
        value={name}
        onChange={e => setName(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') onSave(name);
          if (e.key === 'Escape') onCancel();
        }}
        placeholder="For example, Summer event results"
        className="field"
      />
      {error && <div role="alert" className="text-sm text-danger-text">{error}</div>}
      <div className="flex gap-2">
        <IconBtn variant="lime" onClick={() => onSave(name)} disabled={saving || !name.trim()}>
          <Bookmark size={11} /> {saving ? 'Saving…' : 'Save query'}
        </IconBtn>
        <IconBtn onClick={onCancel}>Cancel</IconBtn>
      </div>
    </form>
  );
}

export default function QueryLab({ initialTab = 'presets' } = {}) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  // ── Approved presets ──
  const [presets, setPresets] = useState([]);
  const [selectedPreset, setSelectedPreset] = useState('');
  const [presetResult, setPresetResult] = useState(null);
  const [presetLoading, setPresetLoading] = useState(false);
  const [presetError, setPresetError] = useState('');
  const [recordSets, setRecordSets] = useState([]);
  const [dataset, setDataset] = useState('teams');
  const [builderFilters, setBuilderFilters] = useState([]);
  const [filterOptions, setFilterOptions] = useState({});
  const [builderSort, setBuilderSort] = useState('');
  const [builderPreview, setBuilderPreview] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [builderRows, setBuilderRows] = useState(null);
  const [builderBusy, setBuilderBusy] = useState(false);
  const [builderError, setBuilderError] = useState('');

  // ── Navigation & Views ──
  const [leftTab, setLeftTab] = useState('approved'); // 'approved' | 'concepts'
  const [mainTab, setMainTab] = useState(initialTab === 'editor' && isAdmin ? 'editor' : 'presets'); // 'presets' | 'editor'
  const [rightTab, setRightTab] = useState(initialTab === 'editor' && isAdmin ? 'schema' : 'saved'); // 'schema' | 'history' | 'saved'

  // ── Editor state ──
  const [sql, setSql] = useState('SELECT * FROM Games LIMIT 20;');
  const [result, setResult] = useState(null);
  const [explain, setExplain] = useState(null);
  const [sandboxResult, setSandboxResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const [error, setError] = useState('');

  // ── Sandbox mode state ──
  const [sandboxMode, setSandboxMode] = useState(false);

  // ── Right rail state ──
  const [schema, setSchema] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [saved, setSaved] = useState([]);
  const [savedLoading, setSavedLoading] = useState(false);

  // ── Save modal ──
  const [showSave, setShowSave] = useState(false);
  const [saveErr, setSaveErr] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    get('/analytics/queries')
      .then(items => {
        setPresets(items);
        if (items.length) setSelectedPreset(items[0].key);
      })
      .catch(e => setPresetError(e.message));
  }, []);

  useEffect(() => { get('/analytics/records').then(data => setRecordSets(data.datasets || [])).catch(err => setBuilderError(err.message)); }, []);
  const selectedDataset = recordSets.find(item => item.key === dataset);
  useEffect(() => {
    setBuilderFilters([]); setBuilderRows(null); setBuilderSort('');
  }, [dataset]);
  useEffect(() => {
    if (!selectedDataset) return;
    selectedDataset.filters.forEach(field => {
      const key = `${dataset}:${field}`;
      if (filterOptions[key]) return;
      get(`/analytics/records/${dataset}/filters/${field}`).then(data => setFilterOptions(current => ({ ...current, [key]: data.values || [] }))).catch(() => {});
    });
  }, [dataset, selectedDataset, filterOptions]);

  function activeBuilderFilters() { return builderFilters.filter(item => item.field && item.value !== ''); }
  useEffect(() => {
    if (!previewOpen || !selectedDataset) return undefined;
    let active = true;
    const params = `filters=${encodeURIComponent(JSON.stringify(activeBuilderFilters()))}&sort=${encodeURIComponent(builderSort)}`;
    get(`/analytics/records/${dataset}/preview?${params}`)
      .then(query => { if (active) { setBuilderPreview(query); setBuilderError(''); } })
      .catch(err => { if (active) setBuilderError(err.message); });
    return () => { active = false; };
  }, [previewOpen, dataset, builderFilters, builderSort, selectedDataset]);
  function previewRecordQuery() { setPreviewOpen(true); }
  async function runRecordQuery() {
    setBuilderBusy(true); setBuilderError('');
    try {
      const params = `filters=${encodeURIComponent(JSON.stringify(activeBuilderFilters()))}&sort=${encodeURIComponent(builderSort)}`;
      const [preview, data] = await Promise.all([get(`/analytics/records/${dataset}/preview?${params}`), get(`/analytics/records/${dataset}?${params}`)]);
      setBuilderPreview(preview); setBuilderRows(data.rows || []);
    } catch (err) { setBuilderError(err.message); }
    finally { setBuilderBusy(false); }
  }

  useEffect(() => {
    if (!isAdmin) return;
    get('/query/schema').then(setSchema).catch(() => {});
  }, [isAdmin]);

  const loadHistory = useCallback(() => {
    if (!isAdmin) return;
    setHistoryLoading(true);
    get('/query/history')
      .then(d => setHistory(d.history ?? []))
      .catch(() => {})
      .finally(() => setHistoryLoading(false));
  }, [isAdmin]);

  const loadSaved = useCallback(() => {
    if (!isAdmin) return;
    setSavedLoading(true);
    get('/query/saved')
      .then(d => setSaved(d.saved ?? []))
      .catch(() => {})
      .finally(() => setSavedLoading(false));
  }, [isAdmin]);

  useEffect(() => {
    if (rightTab === 'history') loadHistory();
    if (rightTab === 'saved') loadSaved();
  }, [rightTab, loadHistory, loadSaved]);

  async function runPreset() {
    if (!selectedPreset) return;
    setPresetLoading(true);
    setPresetError('');
    setPresetResult(null);
    try {
      setPresetResult(await get(`/analytics/queries/${selectedPreset}`));
    } catch (e) {
      setPresetError(e.message);
    } finally {
      setPresetLoading(false);
    }
  }

  const runFreeForm = useCallback(async () => {
    if (running || !sql.trim()) return;
    setRunning(true);
    setError('');
    setResult(null);
    setExplain(null);
    setSandboxResult(null);

    const endpoint = sandboxMode ? '/query/sandbox' : '/query/execute';

    try {
      const res = await post(endpoint, { sql });
      if (sandboxMode) {
        setSandboxResult(res);
      } else {
        setResult(res);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setRunning(false);
      if (isAdmin) {
        get('/query/history').then(d => setHistory(d.history ?? [])).catch(() => {});
      }
    }
  }, [sql, running, sandboxMode, isAdmin]);

  async function runSavedQuery(query){
    if(running)return;
    setSql(query);setMainTab('editor');setSandboxMode(false);setRunning(true);setError('');setResult(null);setExplain(null);setSandboxResult(null);
    try{setResult(await post('/query/execute',{sql:query}))}catch(err){setError(`Could not run this saved query. Check the SQL and try again. ${err.message}`)}finally{setRunning(false);if(isAdmin)get('/query/history').then(data=>setHistory(data.history||[])).catch(()=>{})}
  }

  const runExplain = useCallback(async () => {
    if (explaining || !sql.trim()) return;
    setExplaining(true);
    setError('');
    setExplain(null);
    setResult(null);
    setSandboxResult(null);
    try {
      setExplain(await post('/query/explain', { sql }));
    } catch (e) {
      setError(e.message);
    } finally {
      setExplaining(false);
    }
  }, [sql, explaining]);

  function loadIntoEditor(newSql) {
    setSql(newSql);
    setMainTab('editor');
    setResult(null);
    setExplain(null);
    setSandboxResult(null);
    setError('');
  }

  function handleInsertTable(tableName) {
    setSql(prev => {
      const trimmed = prev.trimEnd();
      return trimmed ? `${trimmed} ${tableName}` : tableName;
    });
    setMainTab('editor');
  }

  function handlePreview(tableName) {
    loadIntoEditor(`SELECT * FROM ${tableName} LIMIT 10;`);
    setTimeout(() => {
      post('/query/execute', { sql: `SELECT * FROM ${tableName} LIMIT 10;` })
        .then(setResult)
        .catch(e => setError(e.message));
    }, 50);
  }

  async function handleSave(name) {
    if (!name?.trim()) return;
    setSaving(true);
    setSaveErr('');
    try {
      await post('/query/saved', { name: name.trim(), sql });
      setShowSave(false);
      loadSaved();
      setRightTab('saved');
    } catch (e) {
      setSaveErr(e.message);
    } finally {
      setSaving(false);
    }
  }

  function handleDeleteSaved(id) {
    setSaved(prev => prev.filter(s => s.saved_id !== id));
  }

  const presetItem = presets.find(p => p.key === selectedPreset);

  return (
    <div className={`grid ${isAdmin ? 'grid-cols-[250px_1fr_230px] max-xl:grid-cols-[230px_1fr]' : 'grid-cols-[230px_1fr] max-xl:grid-cols-[210px_1fr]'} gap-3 max-lg:grid-cols-1 items-start`}>
      {/* ══════════════ LEFT RAIL — Presets & Viva Concepts ══════════════ */}
      <Panel className="p-3 sticky top-4">
        {/* Rail tabs: Approved vs Viva Concepts */}
        <div className="flex border-b border-line mb-2">
          <button
            onClick={() => setLeftTab('approved')}
            className={`flex items-center gap-1.5 px-2 py-1.5 text-sm font-bold border-b-2 transition ${
              leftTab === 'approved' ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            <Database size={11} /> Approved
          </button>
          {isAdmin && <button
            onClick={() => setLeftTab('concepts')}
            className={`flex items-center gap-1.5 px-2 py-1.5 text-sm font-bold border-b-2 transition ${
              leftTab === 'concepts' ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            <GraduationCap size={12} /> DBMS concepts
          </button>}
        </div>

        {/* Tab A: Approved Presets */}
        {leftTab === 'approved' && (
          <div className="space-y-1">
            <div className="px-1 py-1 text-sm font-bold uppercase tracking-wider text-slate-500">
              Approved queries
            </div>
            {presets.map(item => (
              <div key={item.key} className="group relative">
                <button
                  onClick={() => {
                    setSelectedPreset(item.key);
                    setMainTab('presets');
                    setPresetResult(null);
                  }}
                  className={`w-full rounded-md px-3 py-2.5 text-left text-sm font-bold transition ${
                    selectedPreset === item.key && mainTab === 'presets'
                      ? 'bg-accent-wash text-ink'
                      : 'text-muted hover:bg-bg hover:text-ink'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Braces size={12} />
                    <span className="truncate">{item.title}</span>
                  </div>
                  <div className="mt-0.5 pl-5 font-mono text-sm text-slate-600">/{item.key}</div>
                </button>
                {isAdmin && item.sql && (
                  <button
                    onClick={() => loadIntoEditor(item.sql)}
                    title={`Load ${item.title} into SQL editor`}
                    aria-label={`Load ${item.title} into SQL editor`} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted hover:text-ink"
                  >
                    <ChevronRight size={12} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Tab B: Viva Concept Presets */}
        {isAdmin && leftTab === 'concepts' && (
          <div className="space-y-3 max-h-[calc(100vh-210px)] overflow-y-auto pr-1">
            <div className="px-1 text-sm font-semibold text-muted">
              DBMS concept presets
            </div>
            {conceptPresets.map(group => (
              <div key={group.topic} className="space-y-1">
                <div className="px-2 py-1 text-sm font-mono font-bold text-slate-400 bg-white/[.02] rounded-md">
                  {group.topic}
                </div>
                {group.items.map(item => (
                  <button
                    key={item.title}
                    onClick={() => loadIntoEditor(item.sql)}
                    className="w-full text-left rounded-md p-2 hover:bg-white/[.05] transition group border border-transparent hover:border-line/60"
                  >
                    <div className="text-sm font-semibold text-ink transition flex items-center justify-between">
                      <span>{item.title}</span>
                      <ChevronRight size={12} className="text-muted" />
                    </div>
                    <div className="text-sm text-slate-500 mt-0.5 line-clamp-2">
                      {item.description}
                    </div>
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* ══════════════ CENTRE — Main Work Area ══════════════ */}
      <div className="space-y-3 min-w-0">
        <Panel className="p-3.5">
          <div className="mb-3 flex items-baseline justify-between gap-3"><div><div className="text-sm font-semibold">Filtered data query</div><div className="mt-1 text-sm text-slate-500">Choose a dataset and filters. Values are bound as SQL parameters.</div></div></div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <label className="text-sm uppercase tracking-wider text-slate-500">Dataset<select value={dataset} onChange={event => setDataset(event.target.value)} className="mt-1 w-full rounded-md border border-line bg-ink px-2.5 py-2 text-sm text-slate-200">{recordSets.map(item => <option key={item.key} value={item.key}>{item.key}</option>)}</select></label>
            <label className="text-sm uppercase tracking-wider text-slate-500">Sort by<select value={builderSort} onChange={event => setBuilderSort(event.target.value)} className="mt-1 w-full rounded-md border border-line bg-ink px-2.5 py-2 text-sm text-slate-200"><option value="">Default</option>{[...(selectedDataset?.sorts || []), ...(selectedDataset ? [selectedDataset.keyField] : [])].map(field => <option key={`${field}_asc`} value={`${field}_asc`}>{field} · ascending</option>)}{[...(selectedDataset?.sorts || []), ...(selectedDataset ? [selectedDataset.keyField] : [])].map(field => <option key={`${field}_desc`} value={`${field}_desc`}>{field} · descending</option>)}</select></label>
            <div className="flex items-end gap-2 xl:col-span-2"><button type="button" disabled={!selectedDataset?.filters.length} onClick={() => setBuilderFilters(items => [...items, { field: selectedDataset?.filters[0] || '', value: '' }])} className="rounded-md border border-line px-3 py-2 text-sm text-ink hover:bg-bg disabled:opacity-40">Add filter</button><button type="button" disabled={builderBusy || !selectedDataset} onClick={previewRecordQuery} className="rounded-md border border-line px-3 py-2 text-sm text-ink hover:bg-bg disabled:opacity-40">Preview SQL</button><button type="button" disabled={builderBusy || !selectedDataset} onClick={runRecordQuery} className="rounded-md bg-accent px-3 py-2 text-sm font-semibold text-button hover:bg-accent-hover disabled:opacity-40">{builderBusy ? 'Running…' : 'Run query'}</button></div>
          </div>
          {builderFilters.length > 0 && <div className="mt-2 space-y-2">{builderFilters.map((item, index) => <div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2"><select aria-label="Filter field" value={item.field} onChange={event => setBuilderFilters(current => current.map((entry, i) => i === index ? { field: event.target.value, value: '' } : entry))} className="rounded-md border border-line bg-ink px-2.5 py-2 text-sm text-slate-200">{selectedDataset?.filters.map(field => <option key={field} value={field}>{field}</option>)}</select><select aria-label="Filter value" value={item.value} onChange={event => setBuilderFilters(current => current.map((entry, i) => i === index ? { ...entry, value: event.target.value } : entry))} className="min-w-0 rounded-md border border-line bg-ink px-2.5 py-2 text-sm text-slate-200"><option value="">All values</option>{(filterOptions[`${dataset}:${item.field}`] || []).map(value => <option key={String(value)} value={String(value)}>{String(value)}</option>)}</select><button onClick={() => setBuilderFilters(current => current.filter((_, i) => i !== index))} className="px-2 text-sm text-slate-500 hover:text-white" aria-label="Remove filter">×</button></div>)}</div>}
          {builderError && <ErrorNote message={builderError}/>}
          {previewOpen && builderPreview && <div className="mt-3 border-t border-line pt-3"><div className="mb-1 text-sm uppercase tracking-wider text-slate-500">Parameterized SQL preview</div><pre className="overflow-x-auto whitespace-pre-wrap break-all font-mono text-sm text-slate-300">{builderPreview.sql}</pre><div className="mt-1 font-mono tabular-nums text-sm text-slate-500">Parameters: {builderPreview.parameters.length ? JSON.stringify(builderPreview.parameters) : 'none'}</div></div>}
          {builderRows && <div className="mt-4 border-t border-line pt-3"><ResultTable compact result={{rows:builderRows,columns:Object.keys(builderRows[0]||{}),rowCount:builderRows.length}}/></div>}
        </Panel>
        {/* View Tabs */}
        <div className="flex border-b border-line">
          <TabBtn active={mainTab === 'presets'} onClick={() => setMainTab('presets')}>
            <LayoutList size={11} /> Presets Output
          </TabBtn>
          {isAdmin && <TabBtn active={mainTab === 'editor'} onClick={() => setMainTab('editor')}>
            <FlaskConical size={11} /> SQL Editor
          </TabBtn>}
        </div>

        {/* ── PRESETS TAB ── */}
        {mainTab === 'presets' && (
          <>
            <Panel className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <div className="flex items-center gap-2 text-sm font-extrabold">
                  <Braces size={14} className="text-cyan" />
                  {presetItem?.title || 'Approved SQL Statement'}
                </div>
                <Button onClick={runPreset} disabled={presetLoading}>
                  <CirclePlay size={14} />
                  {presetLoading ? 'Running…' : 'Run query'}
                </Button>
              </div>
              <pre className="overflow-x-auto p-5 font-mono text-sm leading-relaxed text-cyan whitespace-pre-wrap">
                {presetItem?.sql || 'Select an approved query from the left…'}
              </pre>
            </Panel>

            <ErrorNote message={presetError} />

            <Panel className="overflow-hidden">
              <div className="flex items-center gap-2 border-b border-line px-4 py-3">
                <Table2 size={14} className="text-lime" />
                <span className="text-sm font-extrabold">Result set</span>
                {presetResult && (
                  <span className="ml-auto font-mono text-sm text-muted">
                    {presetResult.rows?.length} ROWS
                  </span>
                )}
              </div>
              {presetLoading ? (
                <Loading label="Executing SQL…" />
              ) : !presetResult ? (
                <Empty message="Run an approved query to view its output." />
              ) : presetResult.rows?.length === 0 ? (
                <Empty message="The query returned no rows." />
              ) : (
                <div className="max-h-[520px] overflow-auto p-3"><ResultTable compact result={presetResult}/></div>
              )}
            </Panel>
          </>
        )}

        {/* ── FREE-FORM SQL EDITOR TAB ── */}
        {isAdmin && mainTab === 'editor' && (
          <>
              <>
                {/* Sandbox Warning Banner */}
                {sandboxMode && (
                  <div className="rounded-md border border-registration/30 bg-registration-bg px-4 py-2.5 flex items-center justify-between text-registration text-sm font-bold">
                    <div className="flex items-center gap-2">
                      <ShieldAlert size={16} />
                      <span>SANDBOX: INSERT / UPDATE / DELETE will be safely simulated and automatically ROLLED BACK.</span>
                    </div>
                    <span className="font-mono text-sm uppercase tracking-wider border border-registration/30 px-2 py-0.5 rounded">
                      Demo Safe
                    </span>
                  </div>
                )}

                {/* Editor Panel */}
                <Panel className="overflow-hidden">
                  {/* Toolbar */}
                  <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-3 py-2 bg-panel">
                    <Braces size={12} className="text-cyan shrink-0" />
                    <span className="text-sm font-bold text-slate-500 mr-auto">
                      {sandboxMode ? 'Simulation (changes roll back)' : 'SQL editor'}
                    </span>

                    {/* Sandbox Toggle */}
                    <button
                      onClick={() => {
                        setSandboxMode(m => !m);
                        setResult(null);
                        setExplain(null);
                        setSandboxResult(null);
                        setError('');
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-bold transition border ${
                        sandboxMode
                          ? 'bg-registration-bg border-line text-registration hover:bg-registration-bg hover:text-registration'
                          : 'bg-surface text-ink border-line hover:bg-bg hover:text-ink'
                      }`}
                      title="Simulate INSERT, UPDATE, or DELETE and roll back all changes"
                    >
                      <ShieldAlert size={14} className={sandboxMode ? 'text-registration' : ''} />
                      <span>Simulate changes</span>
                    </button>

                    <IconBtn title="Copy SQL" onClick={() => navigator.clipboard.writeText(sql)}>
                      <Copy size={11} /> Copy
                    </IconBtn>
                    <IconBtn title="Format SQL" onClick={() => setSql(formatSql(sql))}>
                      <Eraser size={11} /> Format SQL
                    </IconBtn>
                    <IconBtn
                      title="Save this query"
                      onClick={() => { setShowSave(s => !s); setSaveErr(''); }}
                      variant={showSave ? 'lime' : 'ghost'}
                    >
                      <Bookmark size={11} /> Save query
                    </IconBtn>
                    <IconBtn title="Clear the editor and results" onClick={() => { setSql(''); setResult(null); setExplain(null); setSandboxResult(null); setError(''); }}>
                      <Trash2 size={11} /> Clear editor
                    </IconBtn>

                    {!sandboxMode && (
                      <IconBtn
                        variant="cyan"
                        title="EXPLAIN this query"
                        disabled={explaining || running || !sql.trim()}
                        onClick={runExplain}
                      >
                        <Zap size={11} />
                        {explaining ? 'Explaining…' : 'Explain'}
                      </IconBtn>
                    )}

                    <IconBtn
                      variant={sandboxMode ? 'amber' : 'primary'}
                      title={sandboxMode ? 'Simulate execution and rollback' : 'Run query (Ctrl+Enter)'}
                      disabled={running || explaining || !sql.trim()}
                      onClick={runFreeForm}
                    >
                      <CirclePlay size={12} />
                      {running ? 'Running…' : sandboxMode ? 'Run simulation' : 'Run query'}
                    </IconBtn>
                  </div>

                  <SqlEditor
                    value={sql}
                    onChange={setSql}
                    onRun={runFreeForm}
                    schema={schema}
                  />

                  <div className="border-t border-line/50 px-4 py-1.5 text-sm text-slate-500 flex flex-wrap items-center justify-between">
                    <span>
                      {sandboxMode
                        ? 'Sandbox: INSERT / UPDATE / DELETE only · Automatic ROLLBACK · No data altered'
                        : 'Ctrl / ⌘ + Enter to run · SELECT / WITH / EXPLAIN / SHOW / DESCRIBE only · Max 500 rows · 5s timeout'}
                    </span>
                  </div>
                </Panel>

                {/* Inline save form */}
                {showSave && (
                  <SaveModal
                    onSave={handleSave}
                    onCancel={() => { setShowSave(false); setSaveErr(''); }}
                    saving={saving}
                    error={saveErr}
                  />
                )}

                {/* Error Panel */}
                {error && (
                  <div role="alert" className="rounded-md border border-danger/30 bg-danger-bg px-5 py-4">
                    <div className="text-sm font-bold text-danger-text mb-1">
                      {sandboxMode ? 'Sandbox query error' : 'Query error'}
                    </div>
                    <div className="font-mono text-sm text-danger-text leading-relaxed">{error} Check the SQL and try again.</div>
                  </div>
                )}

                {/* Loading State */}
                {(running || explaining) && !error && (
                  <Panel>
                    <Loading label={running ? (sandboxMode ? 'Simulating mutation & verifying triggers…' : 'Executing query…') : 'Running EXPLAIN…'} />
                  </Panel>
                )}

                {/* Regular Results */}
                {!running && !explaining && result && (
                  <>
                    <div className="flex justify-end">
                      <IconBtn
                        variant="ghost"
                        onClick={() => exportCsv(result.columns, result.rows)}
                        title="Export to CSV"
                      >
                        <Download size={11} /> Export CSV
                      </IconBtn>
                    </div>
                    <ResultTable result={result} />
                  </>
                )}

                {/* Sandbox Results */}
                {!running && sandboxResult && (
                  <SandboxPanel result={sandboxResult} />
                )}

                {/* Explain Plan */}
                {!explaining && explain && <ExplainPanel explain={explain} />}
              </>
          </>
        )}
      </div>

      {/* ══════════════ RIGHT RAIL — Schema / History / Saved ══════════════ */}
      {isAdmin && <Panel className="overflow-hidden sticky top-4 max-xl:hidden">
        <div className="flex border-b border-line overflow-x-auto">
          <TabBtn active={rightTab === 'schema'} onClick={() => setRightTab('schema')}>
            <Database size={10} /> Schema
          </TabBtn>
          <TabBtn active={rightTab === 'history'} onClick={() => setRightTab('history')}>
            <History size={10} /> History
          </TabBtn>
          <TabBtn active={rightTab === 'saved'} onClick={() => setRightTab('saved')}>
            <Bookmark size={10} /> Saved
          </TabBtn>
        </div>

        <div className="p-3 max-h-[calc(100vh-180px)] overflow-y-auto">
          {rightTab === 'schema' && <SchemaBrowser schema={schema} onInsertTable={handleInsertTable} onPreview={handlePreview}/>}

          {rightTab === 'history' && <HistoryPanel history={history} loading={historyLoading} onLoad={loadIntoEditor} onRefresh={loadHistory}/>}

          {rightTab === 'saved' && <SavedPanel saved={saved} loading={savedLoading} onLoad={loadIntoEditor} onRun={runSavedQuery} onRefresh={loadSaved} onDelete={handleDeleteSaved}/>}
        </div>
      </Panel>}
    </div>
  );
}
