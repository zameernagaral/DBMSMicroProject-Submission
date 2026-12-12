import { Zap, AlertCircle, Info, Sparkles } from 'lucide-react';

const hints={
  system:'Single-row system table lookup.',const:'Single row found through a unique key.',eq_ref:'Efficient one-to-one indexed join.',ref:'Indexed lookup may return several rows.',range:'Index scan limited to a range.',index:'The database scans the index.',ALL:'The database scans every row. Add an index to frequently filtered or joined columns.'
};
export default function ExplainPanel({explain}){
  if(!explain)return null;
  const {classic,tree}=explain,rows=classic?.rows||[];
  const hasFullScan=rows.some(row=>(row.type??row.Type??'').toUpperCase()==='ALL');
  const hasFilesort=rows.some(row=>(row.Extra??row.extra??'').includes('Using filesort'));
  const hasTempTable=rows.some(row=>(row.Extra??row.extra??'').includes('Using temporary'));
  return <section className="overflow-hidden rounded-md border border-line bg-surface">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3"><h2 className="flex items-center gap-2 text-lg font-semibold"><Zap size={16}/>Query plan</h2><span className="text-sm text-muted">How the database will read your data</span></div>
    <div className="flex flex-wrap gap-3 border-b border-line bg-bg px-4 py-3 text-sm">{hasFullScan?<span className="flex items-center gap-2 text-registration"><AlertCircle size={15}/>Full table scan. Consider indexing columns used in filters or joins.</span>:<span className="flex items-center gap-2 text-completed"><Sparkles size={15}/>The plan uses indexed lookups.</span>}{hasFilesort&&<span className="status-badge status-registration">Sorts extra rows</span>}{hasTempTable&&<span className="status-badge status-registration">Uses a temporary table</span>}</div>
    {rows.length>0&&<div className="max-h-80 overflow-auto"><table className="w-full min-w-max text-left text-sm"><caption className="sr-only">Database query plan</caption><thead className="sticky top-0 bg-bg"><tr>{['Table','Access','Rows examined','Index','Notes'].map(label=><th key={label} scope="col" className="border-b border-line px-4 py-3 font-semibold">{label}</th>)}</tr></thead><tbody>{rows.map((row,index)=>{const table=row.table??row.Table??'—',type=row.type??row.Type??'—',hint=hints[type]||'Standard database lookup.';return <tr key={`${table}-${index}`} className="align-top"><td className="px-4 py-3 font-medium">{table}</td><td className="px-4 py-3"><span className={`status-badge ${String(type).toUpperCase()==='ALL'?'status-registration':'status-completed'}`}>{type}</span></td><td className="px-4 py-3 tabular-nums">{Number(row.rows??row.Rows_examined??0).toLocaleString()}</td><td className="px-4 py-3">{row.key??row.possible_keys??'—'}</td><td className="max-w-lg px-4 py-3 text-muted"><div>{row.Extra??row.extra??'—'}</div><div className="mt-1 text-sm">{hint}</div></td></tr>})}</tbody></table></div>}
    {tree&&<details className="border-t border-line"><summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-semibold"><Info size={15} className="text-muted"/>Show execution tree</summary><pre className="max-h-56 overflow-auto border-t border-line bg-bg px-4 py-3 font-mono text-sm leading-relaxed">{tree}</pre></details>}
  </section>;
}
