/**
 * src/components/query/HistoryPanel.jsx
 *
 * Shows last 50 executions from Query_Log.
 * Click any row to reload that SQL into the editor.
 */
import { Clock, CheckCircle, XCircle, ShieldOff, RefreshCw } from 'lucide-react';

const STATUS_ICON = {
  success: <CheckCircle size={10} className="text-lime shrink-0" />,
  error:   <XCircle    size={10} className="text-rose-400 shrink-0" />,
  blocked: <ShieldOff  size={10} className="text-amber-400 shrink-0" />,
};

function relTime(ts) {
  const diff = Date.now() - new Date(ts).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60)   return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400)return `${Math.floor(s / 3600)}h ago`;
  return new Date(ts).toLocaleDateString();
}

export default function HistoryPanel({ history, loading, onLoad, onRefresh }) {
  if (loading) {
    return <div className="py-8 text-center text-sm text-slate-600 animate-pulse">Loading history…</div>;
  }
  if (!history?.length) {
    return <div className="py-8 text-center text-sm text-muted">No query history yet. Run a query to see it here.</div>;
  }

  return (
    <div>
      <div className="flex items-center justify-between px-1 pb-2">
        <span className="text-sm text-muted">Recent queries ({Number(history.length).toLocaleString()})</span>
        <button onClick={onRefresh}
          type="button" className="rounded-lg p-1 text-muted hover:text-ink transition"
          title="Refresh query history" aria-label="Refresh query history">
          <RefreshCw size={11} />
        </button>
      </div>

      <div className="space-y-1">
        {history.map(row => (
          <button
            key={row.log_id}
            onClick={() => onLoad(row.query_text)}
            title="Load query in editor" aria-label="Load this query in the editor"
            className="w-full text-left rounded-md px-3 py-2.5 hover:bg-white/[.05] transition group"
          >
            <div className="flex items-center gap-2 mb-1">
              {STATUS_ICON[row.status] ?? null}
              <span className={`text-sm font-semibold capitalize ${
                row.status === 'success' ? 'text-lime' :
                row.status === 'error'   ? 'text-rose-400' : 'text-amber-400'
              }`}>
                {row.status}
              </span>
              {row.rows_returned != null && (
                <span className="text-sm text-slate-600">
                  {Number(row.rows_returned).toLocaleString()} rows
                </span>
              )}
              {row.exec_time_ms != null && (
                <span className="ml-auto flex items-center gap-0.5 text-sm text-slate-600">
                  <Clock size={11} />{Number(row.exec_time_ms).toLocaleString()} ms
                </span>
              )}
            </div>
            <div className="font-mono text-sm text-slate-400 truncate group-hover:text-white transition">
              {row.query_text}
            </div>
            <div className="text-sm text-slate-600 mt-0.5">{relTime(row.executed_at)}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
