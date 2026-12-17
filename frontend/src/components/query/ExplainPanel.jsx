import { Zap, AlertCircle, Info, Sparkles } from 'lucide-react';

const hints = {
  'Index Scan': 'Efficient B-tree index lookup directly on matching rows.',
  'Index Only Scan': 'Answered directly from the index without reading the table heap.',
  'Bitmap Index Scan': 'Scans the index into a bitmap for bulk heap lookup.',
  'Bitmap Heap Scan': 'Reads matching table pages collected from a bitmap index scan.',
  'Seq Scan': 'Sequential table scan (reads all rows; normal for small tables or unindexed filters).',
  'Hash Join': 'Builds an in-memory hash table on one side to join rows quickly.',
  'Nested Loop': 'Joins rows iteratively — very fast when the inner side uses an index.',
  'Merge Join': 'Joins two already-sorted streams in linear order.',
  'Sort': 'Orders rows in memory to satisfy ORDER BY or GROUP BY.',
  'Aggregate': 'Computes aggregate functions (COUNT, SUM, AVG, etc.).',
  'Limit': 'Stops scanning as soon as the requested row limit is reached.',
  'Hash': 'Hashes input rows for a parent Hash Join.',
  'Subquery Scan': 'Reads rows produced by a view or subquery.',
  system: 'Single-row system table lookup.',
  const: 'Single row found through a unique key.',
  eq_ref: 'Efficient one-to-one indexed join.',
  ref: 'Indexed lookup may return several rows.',
  range: 'Index scan limited to a range.',
  index: 'The database scans the index.',
  ALL: 'The database scans every row. Add an index to frequently filtered or joined columns.',
};

export default function ExplainPanel({ explain }) {
  if (!explain) return null;
  const { classic, tree } = explain;
  const rows = classic?.rows || [];
  const isSeqScan = (t) => ['ALL', 'SEQ SCAN'].includes(String(t ?? '').toUpperCase());
  const hasIndexScan = rows.some((row) => /index/i.test(String(row.type ?? row.Type ?? '')));
  const hasFullScan = rows.some((row) => isSeqScan(row.type ?? row.Type));
  const hasSort = rows.some((row) => /sort/i.test(String(row.type ?? row.Type ?? '')) || (row.Extra ?? row.extra ?? '').includes('Using filesort'));
  return (
    <section className="overflow-hidden rounded-md border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Zap size={16} />Query plan</h2>
        <span className="text-sm text-muted">PostgreSQL EXPLAIN execution plan</span>
      </div>
      <div className="flex flex-wrap gap-3 border-b border-line bg-bg px-4 py-3 text-sm">
        {hasIndexScan ? (
          <span className="flex items-center gap-2 text-completed"><Sparkles size={15} />Plan uses indexed lookups.</span>
        ) : hasFullScan ? (
          <span className="flex items-center gap-2 text-registration"><AlertCircle size={15} />Sequential scan used (expected for small tables or unfiltered queries).</span>
        ) : (
          <span className="flex items-center gap-2 text-completed"><Sparkles size={15} />Query plan generated.</span>
        )}
        {hasSort && <span className="status-badge status-registration">Includes Sort step</span>}
      </div>
      {rows.length > 0 && (
        <div className="max-h-80 overflow-auto">
          <table className="w-full min-w-max text-left text-sm">
            <caption className="sr-only">Database query plan</caption>
            <thead className="sticky top-0 bg-bg">
              <tr>
                {['Table / Node', 'Operation', 'Est. rows', 'Index', 'Cost & notes'].map((label) => (
                  <th key={label} scope="col" className="border-b border-line px-4 py-3 font-semibold">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const table = row.table ?? row.Table ?? '—';
                const type = row.type ?? row.Type ?? '—';
                const hint = hints[type] || 'PostgreSQL planner execution step.';
                return (
                  <tr key={`${table}-${index}`} className="align-top">
                    <td className="px-4 py-3 font-medium">{table}</td>
                    <td className="px-4 py-3">
                      <span className={`status-badge ${isSeqScan(type) ? 'status-registration' : 'status-completed'}`}>{type}</span>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{Number(row.rows ?? row.Rows_examined ?? 0).toLocaleString()}</td>
                    <td className="px-4 py-3 font-mono text-xs">{row.key ?? row.possible_keys ?? '—'}</td>
                    <td className="max-w-lg px-4 py-3 text-muted">
                      <div className="font-mono text-xs">{row.Extra ?? row.extra ?? '—'}</div>
                      <div className="mt-1 text-sm">{hint}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {tree && (
        <details open className="border-t border-line">
          <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-semibold">
            <Info size={15} className="text-muted" />PostgreSQL execution tree
          </summary>
          <pre className="max-h-56 overflow-auto border-t border-line bg-bg px-4 py-3 font-mono text-sm leading-relaxed">{tree}</pre>
        </details>
      )}
    </section>
  );
}
