/**
 * src/components/query/SavedPanel.jsx
 *
 * Shows user-saved queries from Saved_Queries table.
 * Features:
 *   - Click name  → load SQL into editor
 *   - Save current SQL with a custom name (from parent)
 *   - Delete a saved query
 *   - Rename (inline edit)
 */
import { useState } from 'react';
import { Bookmark, Trash2, Pencil, Check, X, RefreshCw } from 'lucide-react';
import { del, put, post } from '../../lib/api';
import Toast from '../Toast';

export default function SavedPanel({ saved, loading, onLoad, onRun, onRefresh, onDelete }) {
  const [renaming, setRenaming] = useState(null);   // { id, name }
  const [renameErr, setRenameErr] = useState('');
  const [toast,setToast]=useState(null);
  const [deleteErr,setDeleteErr]=useState('');

  async function commitRename(id) {
    const name = renaming?.name?.trim();
    if (!name) { setRenaming(null); return; }
    const previousName=renaming.originalName;
    try {
      await put(`/query/saved/${id}`, { name });
      setRenaming(null);
      setRenameErr('');
      setToast({message:`Query renamed to “${name}”.`,undo:async()=>{try{await put(`/query/saved/${id}`,{name:previousName});setToast({message:`Query name restored to “${previousName}”.`});onRefresh()}catch(error){setToast({message:`Could not undo the rename. ${error.message}`})}}});
      onRefresh();
    } catch (e) {
      setRenameErr(`Could not rename this query. Use a shorter, unique name and try again. ${e.message}`);
    }
  }

  async function handleDelete(item) {
    try {
      await del(`/query/saved/${item.saved_id}`);
      onDelete(item.saved_id);
      setDeleteErr('');
      setToast({message:`“${item.name}” deleted.`,undo:async()=>{try{await post('/query/saved',{name:item.name,sql:item.query_text});setToast(null);onRefresh()}catch(error){setToast({message:`Could not restore “${item.name}”. ${error.message}`})}}});
    } catch (e) {
      setDeleteErr(`Could not delete “${item.name}”. ${e.message}`);
    }
  }

  if (loading) {
    return <div className="py-8 text-center text-sm text-slate-600 animate-pulse">Loading saved…</div>;
  }
  if (!saved?.length) {
    return (
      <><div className="py-8 text-center text-sm text-muted">No saved queries yet. Save one from the SQL editor to run it here.</div><Toast message={toast?.message} actionLabel={toast?.undo?'Undo':undefined} onAction={toast?.undo} onDismiss={()=>setToast(null)}/></>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between px-1 pb-2">
        <span className="text-sm text-muted">{saved.length} {saved.length===1?'saved query':'saved queries'}</span>
        <button onClick={onRefresh}
          className="rounded-lg p-1 text-muted hover:text-ink transition"
          title="Refresh saved queries" aria-label="Refresh saved queries">
          <RefreshCw size={11} />
        </button>
      </div>

      {(renameErr||deleteErr) && (
        <div role="alert" className="mb-2 rounded-lg bg-danger-bg px-2 py-1 text-sm text-danger-text">
          {renameErr||deleteErr}
        </div>
      )}

      <div className="space-y-1">
        {saved.map(item => (
          <div key={item.saved_id}
            className="group flex items-center gap-1 rounded-md px-2 py-2 hover:bg-white/[.04] transition">
            <Bookmark size={10} className="text-muted shrink-0" />

            {renaming?.id === item.saved_id ? (
              /* Inline rename input */
              <div className="flex flex-1 items-center gap-1 min-w-0">
                <input
                  autoFocus
                  value={renaming.name}
                  onChange={e => setRenaming(r => ({ ...r, name: e.target.value }))}
                  onKeyDown={e => {
                    if (e.key === 'Enter') commitRename(item.saved_id);
                    if (e.key === 'Escape') { setRenaming(null); setRenameErr(''); }
                  }}
                  className="flex-1 min-w-0 rounded-lg bg-bg border border-line px-2 py-0.5
                    text-sm text-ink outline-none font-mono focus:border-accent"
                />
                <button type="button" aria-label={`Save name for ${item.name}`} title="Save name" onClick={() => commitRename(item.saved_id)}
                  className="rounded p-0.5 text-accent hover:bg-accent-wash">
                  <Check size={11} />
                </button>
                <button type="button" aria-label="Cancel renaming" title="Cancel renaming" onClick={() => { setRenaming(null); setRenameErr(''); }}
                  className="rounded p-0.5 text-muted hover:bg-bg">
                  <X size={11} />
                </button>
              </div>
            ) : (
              /* Normal row */
              <>
                  <button type="button" aria-label={`Load ${item.name} into the editor`} title={`Load ${item.name} into the editor`}
                    onClick={() => onLoad(item.query_text)}
                  className="flex-1 min-w-0 text-left"
                >
                  <div className="text-sm font-bold text-slate-300 group-hover:text-white truncate transition">
                    {item.name}
                  </div>
                  <div className="font-mono text-sm text-muted truncate">
                    {item.query_text}
                  </div>
                </button>
                {/* Action icons */}
                <div className="flex items-center gap-2 transition shrink-0">
                  <button type="button" aria-label={`Run ${item.name}`} title={`Run ${item.name}`} onClick={()=>onRun(item.query_text)} className="text-sm font-semibold text-accent">Run</button>
                  <button
                    type="button" title={`Rename ${item.name}`} aria-label={`Rename ${item.name}`}
                    onClick={() => { setRenameErr(''); setRenaming({ id: item.saved_id, name: item.name, originalName:item.name }); }}
                    className="rounded-lg p-1 text-muted hover:text-accent hover:bg-accent-wash transition">
                    <Pencil size={10} />
                  </button>
                  <button
                    title={`Delete ${item.name}`} aria-label={`Delete ${item.name}`}
                    onClick={() => handleDelete(item)}
                    className="rounded-lg p-1 text-muted hover:text-danger-text hover:bg-danger-bg transition">
                    <Trash2 size={10} />
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>
      <Toast message={toast?.message} actionLabel={toast?.undo?'Undo':undefined} onAction={toast?.undo} onDismiss={()=>setToast(null)}/>
    </div>
  );
}
