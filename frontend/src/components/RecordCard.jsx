import { Pencil, Trash2 } from 'lucide-react';
import { Panel } from './Panel';

const statusClass=value=>`status-badge status-${String(value??'planned').toLowerCase()}`;
const prettyKey=key=>key.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
function parseDate(value){return /^\d{4}-\d{2}-\d{2}$/.test(String(value))?new Date(`${value}T12:00:00`):new Date(value)}
function dateRange(start,end){const a=parseDate(start),b=parseDate(end);if(Number.isNaN(+a)||Number.isNaN(+b))return `${start} – ${end}`;const monthDay=new Intl.DateTimeFormat(undefined,{day:'numeric',month:'short'});const endLabel=new Intl.DateTimeFormat(undefined,{day:'numeric',month:'short',year:'numeric'});return a.getFullYear()!==b.getFullYear()?`${monthDay.format(a)} ${a.getFullYear()} – ${endLabel.format(b)}`:`${monthDay.format(a)} – ${endLabel.format(b)}`}
function humanValue(key,value){
  if(value===null||value===undefined||value==='')return '—';
  if(/date|scheduled_at/i.test(key)){const date=parseDate(value);return Number.isNaN(+date)?String(value):new Intl.DateTimeFormat(undefined,{day:'numeric',month:'short',year:'numeric',hour:/at/.test(key)?'numeric':undefined,minute:/at/.test(key)?'2-digit':undefined}).format(date)}
  if(/amount|prize_pool|funding|sponsorship_total/i.test(key))return new Intl.NumberFormat(undefined,{style:'currency',currency:'USD',maximumFractionDigits:0}).format(Number(value));
  if(typeof value==='number')return value.toLocaleString();
  if(typeof value==='boolean')return value?'Yes':'No';
  return String(value);
}

export default function RecordCard({row,title,className='',rank,isAdmin=false,onEdit,onDelete,onFilter,matchTeams}){
  const heading=title||row.name||row.team_name||row.gamer_tag||row.tournament_name||row.sponsor_name||'Record';
  const idKey=Object.keys(row).find(key=>/_id$/.test(key));
  const entries=Object.entries(row).filter(([key])=>!/_id$/.test(key)&&!['status','created_at','updated_at','viva_explanation','round_number','match_number','tournament','sponsor','game'].includes(key));
  const rankValue=rank??row.game_rank??row.standing;
  return <Panel className={`flex min-w-0 flex-col overflow-hidden ${className}`}>
    <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3"><h3 className="min-w-0 break-words text-lg font-semibold">{heading}</h3>{row.status&&<span className={statusClass(row.status)}>{row.status}</span>}{rankValue!=null&&<span className="font-display text-xl font-bold">#{Number(rankValue).toLocaleString()}</span>}</div>
    <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3 p-4">
      {matchTeams?.length>0&&<div className="col-span-2 grid gap-2">{matchTeams.map((side,index)=><div key={index} className="flex items-center justify-between border-b border-line pb-2 text-sm"><span className={side.result?.is_winner?'font-bold text-ink':'text-muted'}>{side.name}</span><span className="font-display text-2xl font-bold tabular-nums">{side.result?.score??'—'}</span></div>)}</div>}
      {row.start_date&&row.end_date?<div className="col-span-2"><div className="text-xs text-muted">Event dates</div><div className="mt-1 font-semibold">{dateRange(row.start_date,row.end_date)}</div><div className="text-xs text-muted">{Math.max(1,Math.round((parseDate(row.end_date)-parseDate(row.start_date))/86400000)+1)} days{(()=>{const start=parseDate(row.start_date),today=new Date();today.setHours(12,0,0,0);const days=Math.round((start-today)/86400000);return days>0?` · starts in ${days} ${days===1?'day':'days'}`:''})()}</div></div>:null}
      {entries.filter(([key])=>!(row.start_date&&row.end_date&&['start_date','end_date'].includes(key))).slice(0,6).map(([key,value])=>{
        if(value==null||value==='')return null;
        if(key==='name'&&String(value)===String(heading))return null;
        return <div key={key} className="min-w-0"><div className="text-xs text-muted">{prettyKey(key)}</div><div className="mt-0.5 break-words text-sm font-medium">{humanValue(key,value)}</div></div>;
      })}
      {row.viva_explanation&&<p className="col-span-2 text-sm leading-relaxed text-muted">{row.viva_explanation}</p>}
    </div>
    {(onFilter||isAdmin)&&<div className="flex items-center gap-3 border-t border-line px-4 py-2.5">
      {onFilter&&row.game_name&&<button type="button" onClick={()=>onFilter('game_name',row.game_name)} className="text-xs font-semibold text-accent">Filter {row.game_name}</button>}
      {onFilter&&row.team_name&&<button type="button" onClick={()=>onFilter('team_name',row.team_name)} className="text-xs font-semibold text-accent">Filter this team</button>}
      {idKey&&<span className="mr-auto text-xs text-muted">ID {row[idKey]}</span>}
      {isAdmin&&<><button type="button" aria-label={`Edit ${heading}`} title={`Edit ${heading}`} onClick={onEdit} className="text-sm font-semibold text-ink">Edit</button><button type="button" aria-label={`Delete ${heading}`} title={`Delete ${heading}`} onClick={onDelete} className="text-sm font-semibold text-danger-text">Delete</button></>}
    </div>}
  </Panel>;
}
