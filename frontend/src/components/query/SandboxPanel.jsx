import { ShieldCheck, Undo2, Clock } from 'lucide-react';

export default function SandboxPanel({result}){
  if(!result)return null;
  const {affectedRows,changedRows,insertId,triggerEffects,execTimeMs,message}=result;
  return <section className="overflow-hidden rounded-md border border-line bg-surface">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-registration-bg px-4 py-3"><h2 className="flex items-center gap-2 text-sm font-bold text-registration"><ShieldCheck size={17}/>Simulation rolled back; no data was changed</h2><span className="flex items-center gap-1 text-sm text-registration"><Clock size={13}/>{Number(execTimeMs||0).toLocaleString()} ms</span></div>
    <div className="space-y-4 p-4"><p className="flex items-center gap-2 text-sm"><Undo2 size={15}/>{message}</p><dl className="grid grid-cols-2 gap-3 sm:grid-cols-3"><div className="rounded-md border border-line p-3"><dt className="text-sm text-muted">Affected rows</dt><dd className="mt-1 font-display text-xl font-bold">{Number(affectedRows||0).toLocaleString()}</dd></div><div className="rounded-md border border-line p-3"><dt className="text-sm text-muted">Changed rows</dt><dd className="mt-1 font-display text-xl font-bold">{Number(changedRows||0).toLocaleString()}</dd></div>{insertId&&<div className="rounded-md border border-line p-3"><dt className="text-sm text-muted">Generated ID (rolled back)</dt><dd className="mt-1 font-display text-xl font-bold">{Number(insertId).toLocaleString()}</dd></div>}</dl>
      {triggerEffects?.length>0&&<div className="rounded-md border border-line p-3"><h3 className="mb-2 text-sm font-semibold">Trigger effects captured</h3><ul className="space-y-2">{triggerEffects.map((effect,index)=><li key={index} className="rounded border border-line bg-bg p-2 text-sm"><div className="font-semibold">{effect.action} · {effect.entity_name}<span className="ml-2 text-sm font-normal text-muted">Record {effect.entity_id}</span></div>{effect.old_values&&<div className="mt-1 truncate text-sm text-muted">Previous values: {effect.old_values}</div>}</li>)}</ul></div>}
    </div>
  </section>;
}
