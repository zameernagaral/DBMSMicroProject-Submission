import { Clock, AlertTriangle } from 'lucide-react';
import { Empty } from '../Panel';

function formatCell(column,value){
  if(value===null||value===undefined||value==='')return '—';
  if(/date|_at$/i.test(column)){const raw=String(value),date=/^\d{4}-\d{2}-\d{2}$/.test(raw)?new Date(`${raw}T12:00:00`):new Date(raw);if(!Number.isNaN(+date))return new Intl.DateTimeFormat(undefined,{dateStyle:'medium',...(column.endsWith('_at')?{timeStyle:'short'}:{})}).format(date)}
  if(/amount|prize_pool|funding/i.test(column)&&!Number.isNaN(Number(value)))return new Intl.NumberFormat(undefined,{style:'currency',currency:'USD',maximumFractionDigits:0}).format(Number(value));
  if(typeof value==='number')return value.toLocaleString();
  if(typeof value==='object')return JSON.stringify(value);
  return String(value);
}
export default function ResultTable({result,compact=false}){
  if(!result)return null;
  const rows=result.rows||[],columns=result.columns||Object.keys(rows[0]||{}),rowCount=result.rowCount??rows.length;
  return <section className="overflow-hidden rounded-md border border-line bg-surface">
    {!compact&&<div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3"><h2 className="text-lg font-semibold">Query results</h2><span className="text-sm text-muted">{Number(rowCount).toLocaleString()} {rowCount===1?'row':'rows'}</span>{result.execTimeMs!=null&&<span className="ml-auto flex items-center gap-1 text-sm text-muted"><Clock size={15}/>{Number(result.execTimeMs).toLocaleString()} ms</span>}</div>}
    {result.truncated&&<div role="status" className="flex items-center gap-2 border-b border-line bg-registration/10 px-4 py-2 text-sm text-registration"><AlertTriangle size={14}/>Results stop at 500 rows. Add a LIMIT clause to narrow the output.</div>}
    {!rows.length?<Empty message="The query returned no rows. Review the filters or SQL and run it again."/>:<div className="max-h-[520px] overflow-auto"><table className="w-full min-w-max text-left text-base"><caption className="sr-only">Query results, {rowCount} rows</caption><thead className="sticky top-0 bg-bg"><tr>{columns.map(column=><th scope="col" key={column} className="whitespace-nowrap border-b border-line px-4 py-3 font-semibold">{column.replaceAll('_',' ')}</th>)}</tr></thead><tbody>{rows.map((row,index)=><tr key={index} className="hover:bg-bg">{columns.map(column=><td key={column} className="max-w-96 whitespace-nowrap px-4 py-3 tabular-nums">{formatCell(column,row[column])}</td>)}</tr>)}</tbody></table></div>}
  </section>;
}
