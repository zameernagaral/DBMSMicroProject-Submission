import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Search, ChevronDown, ChevronUp } from 'lucide-react';
import { del, get, post, put } from '../lib/api';
import { Button, Empty, ErrorNote, Loading, Panel } from './Panel';
import RecordCard from './RecordCard';
import ModalFrame from './ModalFrame';
import ConfirmDialog from './ConfirmDialog';
import Toast from './Toast';
import { useAuth } from '../context/AuthContext';

function friendlyName(row,related,config){const context=related[String(config.key(row))]||{};if(config.resource==='tournament_sponsors')return [context.sponsor?.name,context.tournament?.name].filter(Boolean).join(' · ')||'sponsorship agreement';if(config.resource==='matches')return `${context.tournament?.name?`${context.tournament.name} · `:''}Round ${row.round_number||'—'}, match ${row.match_number||'—'}`;return config.rowName(row)}

function RecordForm({ config, initial, onClose, onSave, lookups, related }) {
  const [form, setForm] = useState(() => Object.fromEntries(config.fields.map(field => { let value = initial?.[field.key] ?? field.defaultValue ?? ''; if (value instanceof Date) value = value.toISOString(); if (field.type === 'date' && typeof value === 'string' && value) value = value.slice(0, 10); if (field.type === 'datetime-local' && typeof value === 'string' && value) value = value.slice(0, 16).replace(' ', 'T'); return [field.key, value]; })));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  function update(key, value) { setForm(current => ({ ...current, [key]: value })); }
  async function submit(event) {
    event.preventDefault(); setError(''); setSaving(true);
    const payload = {};
    for (const field of config.fields) {
      const raw = form[field.key];
      if (raw === '' && field.optional) { payload[field.key] = null; continue; }
      if (raw === '' && !field.optional) { setError(`${field.label} is required.`); setSaving(false); return; }
      payload[field.key] = field.type === 'number' ? Number(raw) : field.type === 'datetime-local' ? raw.replace('T', ' ') : raw;
    }
    try { await onSave(payload); onClose(); } catch (err) { setError(`Could not save these changes. Check the fields and try again. ${err.message}`); }
    finally { setSaving(false); }
  }
  const formTitle=initial?`Edit ${friendlyName(initial,related,config)}`:`Add ${config.singular}`;
  return <ModalFrame title={formTitle} onClose={onClose}><form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        {config.fields.map((field,index) => <label key={field.key} className={field.wide ? 'sm:col-span-2' : ''}><span className="mb-1.5 block text-sm font-semibold text-muted">{field.label}{field.optional && <span className="ml-1 font-normal text-muted">optional</span>}</span>
          {(field.options||field.ref) ? <select required={!field.optional} data-initial-focus={index===0?'':undefined} value={form[field.key]} onChange={event => update(field.key, event.target.value)} className="field"><option value="">Select {field.label.toLowerCase()}…</option>{(field.options||lookups[field.ref]||[]).map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
            : <input required={!field.optional} data-initial-focus={index===0?'':undefined} type={field.type || 'text'} step={field.type === 'number' ? 'any' : undefined} value={form[field.key]} onChange={event => update(field.key, event.target.value)} placeholder={field.placeholder || ''} className="field" />}
        </label>)}
        <div className="sm:col-span-2"><ErrorNote message={error} /></div>
        <div className="mt-2 flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={onClose} className="rounded-md px-4 py-2.5 text-sm font-semibold text-muted hover:bg-bg">Cancel</button><Button disabled={saving}>{saving ? 'Saving…' : initial ? 'Save changes' : `Add ${config.singular}`}</Button></div>
      </form></ModalFrame>;
}

export default function EntityTable({ config }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState(config.defaultSort || '');
  const [page, setPage] = useState(1);
  const [record, setRecord] = useState(undefined);
  const [toast, setToast] = useState(null);
  const [related, setRelated] = useState({});
  const [lookups, setLookups] = useState({});
  const [filterOptions, setFilterOptions] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const deleteTrigger = useRef(null);
  const pageSize = 8;

  async function load() {
    setLoading(true); setError('');
    try {
      const clauses = filter !== 'all' && config.filterKey ? [{ field: config.filterKey, value: filter }] : [];
      const data = await get(`/analytics/records/${config.resource}?filters=${encodeURIComponent(JSON.stringify(clauses))}&sort=${encodeURIComponent(sort)}`);
      const records = data.rows || [];
      setRows(records);
      if (config.cardType === 'team' || config.cardType === 'player') {
        const [membersData, playersData, gamesData, coachesData, teamsData] = await Promise.all([
          get('/team_members?page=1&limit=100'), get('/players?page=1&limit=100'), get('/games?page=1&limit=100'), get('/coaches?page=1&limit=100'), get('/teams?page=1&limit=100')
        ]);
        const players = playersData.data || [];
        const members = membersData.data || [];
        const games = gamesData.data || [];
        const coaches = coachesData.data || [];
        const teams = teamsData.data || [];
        setLookups({games:games.map(item=>({value:item.game_id,label:item.name})),coaches:coaches.map(item=>({value:item.coach_id,label:item.full_name}))});
        const enriched = {};
        if (config.cardType === 'team') for (const team of records) {
          const roster = members.filter(m => Number(m.team_id) === Number(team.team_id) && !m.leave_date).map(m => ({ ...m, player: players.find(p => Number(p.player_id) === Number(m.player_id)) }));
          enriched[team.team_id] = { roster, game: games.find(g => Number(g.game_id) === Number(team.game_id)), coach: coaches.find(c => Number(c.coach_id) === Number(team.coach_id)) };
        }
        else for (const player of records) {
          const memberships = members.filter(m => Number(m.player_id) === Number(player.player_id) && !m.leave_date).map(m => ({ ...m, team: teams.find(t => Number(t.team_id) === Number(m.team_id)) }));
          enriched[player.player_id] = { memberships };
        }
        setRelated(enriched);
      } else if (config.resource === 'tournaments' || config.resource === 'matches' || config.resource === 'tournament_sponsors') {
        const [gamesData, venuesData, teamsData, tournamentsData, sponsorsData, participantsData, resultsData] = await Promise.all([
          get('/games?page=1&limit=100'), get('/venues?page=1&limit=100'), get('/teams?page=1&limit=100'), get('/tournaments?page=1&limit=100'), get('/sponsors?page=1&limit=100'), ...(config.resource==='matches'?[get('/match_teams?page=1&limit=100'),get('/match_results?page=1&limit=100')]:[Promise.resolve({data:[]}),Promise.resolve({data:[]})])
        ]);
        const byId=(items,key)=>Object.fromEntries((items||[]).map(item=>[String(item[key]),item]));
        const games=byId(gamesData.data,'game_id'),venues=byId(venuesData.data,'venue_id'),teams=byId(teamsData.data,'team_id'),tournaments=byId(tournamentsData.data,'tournament_id'),sponsors=byId(sponsorsData.data,'sponsor_id');
        setLookups({games:(gamesData.data||[]).map(item=>({value:item.game_id,label:item.name})),venues:(venuesData.data||[]).map(item=>({value:item.venue_id,label:item.name})),teams:(teamsData.data||[]).map(item=>({value:item.team_id,label:item.name})),tournaments:(tournamentsData.data||[]).map(item=>({value:item.tournament_id,label:item.name})),sponsors:(sponsorsData.data||[]).map(item=>({value:item.sponsor_id,label:item.name}))});
        const participants=participantsData.data||[],results=resultsData.data||[];
        setRelated(Object.fromEntries(records.map(row=>[String(config.key(row)),{
          game:games[String(row.game_id)],venue:venues[String(row.venue_id)],team:teams[String(row.team_id)],tournament:tournaments[String(row.tournament_id)],sponsor:sponsors[String(row.sponsor_id)],
          matchTeams:participants.filter(item=>String(item.match_id)===String(row.match_id)).sort((a,b)=>a.slot_number-b.slot_number).map(item=>({name:teams[String(item.team_id)]?.name||'Team',result:results.find(result=>String(result.match_id)===String(row.match_id)&&String(result.team_id)===String(item.team_id))}))
        }])));
      }
    }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [config.resource, filter, sort]);
  useEffect(() => {
    if (!config.filterKey) { setFilterOptions([]); return; }
    get(`/analytics/records/${config.resource}/filters/${config.filterKey}`).then(result => setFilterOptions((result.values || []).map(String))).catch(() => setFilterOptions([]));
  }, [config.resource, config.filterKey]);
  const filtered = useMemo(() => rows.filter(row => {
    const matchesSearch = !search || Object.values(row).some(value => String(value ?? '').toLowerCase().includes(search.toLowerCase()));
    const matchesFilter = filter === 'all' || String(row[config.filterKey]) === filter;
    return matchesSearch && matchesFilter;
  }), [rows, search, filter, config.filterKey]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  useEffect(() => setPage(1), [search, filter]);

  async function save(payload) {
    const entity=config.singular[0].toUpperCase()+config.singular.slice(1);
    if (record) {
      const before=Object.fromEntries(config.fields.map(field=>[field.key,record[field.key]??null]));
      await put(`/${config.resource}/${config.key(record)}`, payload);
      const label=friendlyName(record,related,config);
      setToast({message:`${entity} updated.`,actionLabel:'Undo',onAction:async()=>{try{await put(`/${config.resource}/${config.key(record)}`,before);setToast({message:`Changes to ${label} were undone.`});await load()}catch(err){setToast({message:`Could not undo these changes. ${err.message}`})}}});
    } else {
      const result=await post(`/${config.resource}`, payload);
      const keyField={teams:'team_id',players:'player_id',tournaments:'tournament_id',matches:'match_id',sponsors:'sponsor_id'}[config.resource];
      const created={...payload,...(keyField&&result?.id?{[keyField]:result.id}:{})};
      const label=friendlyName(created,related,config);
      setToast({message:`${entity} added.`,actionLabel:'Undo',onAction:async()=>{try{await del(`/${config.resource}/${config.key(created)}`);setToast({message:`${entity} ${label} removed.`});await load()}catch(err){setToast({message:`Could not undo this addition. ${err.message}`})}}});
    }
    await load();
  }
  async function remove(row) {
    setDeleteBusy(true);setDeleteError('');
    try { await del(`/${config.resource}/${config.key(row)}`); setToast({message:`${config.singular[0].toUpperCase()+config.singular.slice(1)} ${friendlyName(row,related,config)} deleted.`}); await load(); setDeleting(null); }
    catch (err) { setDeleteError(`Could not delete this ${config.singular}. Resolve any related records and try again. ${err.message}`); }
    finally{setDeleteBusy(false)}
  }
  function askDelete(row,event){event?.stopPropagation?.();deleteTrigger.current=event?.currentTarget||null;setDeleteError('');setDeleting(row);}

  return <>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-panel p-2">
        <div className="relative"><Search size={14} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input aria-label={`Search ${config.title.toLowerCase()}`} value={search} onChange={event => setSearch(event.target.value)} placeholder={`Search ${config.title.toLowerCase()}…`} className="w-64 rounded-md border border-line bg-panel py-2.5 pl-9 pr-3 text-sm text-ink outline-none placeholder:text-slate-600 focus:border-accent max-sm:w-48" /></div>
        {config.filterKey && <select aria-label={`Filter ${config.title.toLowerCase()} by ${config.filterLabel||'group'}`} value={filter} onChange={event => setFilter(event.target.value)} className="field w-auto max-w-48"><option value="all">All {config.filterLabel || 'groups'}</option>{filterOptions.map(value => <option key={value} value={value}>{config.filterKey==='status'?value[0].toUpperCase()+value.slice(1):value}</option>)}</select>}
        {config.sortOptions?.length > 0 && <select aria-label={`Sort ${config.title}`} value={sort} onChange={event => setSort(event.target.value)} className="max-w-52 rounded-md border border-line bg-panel px-3 py-2.5 text-[15px] text-slate-300 outline-none">{config.sortOptions.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>}
      </div>
      <div className="flex items-center gap-3"><span className="text-xs text-muted">{filtered.length} {filtered.length===1?'record':'records'}</span>{isAdmin && <Button onClick={() => setRecord(null)}><Plus size={14} /> Add {config.singular}</Button>}</div>
    </div>
    <Toast message={toast?.message} actionLabel={toast?.actionLabel} onAction={toast?.onAction} onDismiss={()=>setToast(null)}/>
    <ErrorNote message={error} />
    {config.cardType ? loading ? <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{Array.from({length:6},(_,i)=><div key={i} className="h-52 animate-pulse rounded-md border border-line bg-panel" />)}</div> : visible.length === 0 ? <Panel><Empty message={search || filter !== 'all' ? `No ${config.title.toLowerCase()} match the active filters.` : `No ${config.title.toLowerCase()} found.`} /></Panel> : <><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {visible.map(row => {
        const details = related[row[config.cardType === 'team' ? 'team_id' : 'player_id']] || {};
        const isExpanded = expanded === config.key(row);
        if (config.cardType === 'team') return <Panel key={config.key(row)} className="overflow-hidden">
          <div className="flex items-start gap-3 border-b border-line p-4"><div aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-accent-wash font-semibold text-ink">{String(row.name || 'T').slice(0,2).toUpperCase()}</div><div className="min-w-0 flex-1"><div className="break-words text-base font-bold">{row.name||'Unnamed team'}</div><div className="mt-1 text-sm text-muted">{row.region&&<span>Region: {row.region}</span>}{row.region&&details.game?.name&&<span> · </span>}{details.game?.name&&<span>Game: {details.game.name}</span>}</div></div></div>
          <div className="flex gap-8 border-b border-line px-4 py-3"><div><div className="font-display text-2xl font-bold">{Number(row.points||0).toLocaleString()}</div><div className="text-xs text-muted">Points</div></div><div><div className="font-display text-2xl font-bold">{details.roster?.length ?? 0}</div><div className="text-xs text-muted">Players</div></div></div>
          <div className="p-4">{details.roster?.length ? <div className="space-y-2">{(isExpanded?details.roster:details.roster.slice(0,2)).map(member=><div key={member.team_member_id} className="flex items-center justify-between text-sm"><span className="font-medium">{member.player?.gamer_tag || 'Player'}</span>{member.role&&<span className="text-xs text-muted">{member.role}</span>}</div>)}</div> : <div className="text-sm text-muted">No active players.</div>}
            {isExpanded&&details.coach?.full_name&&<div className="mt-3 border-t border-line pt-3 text-sm"><span className="text-muted">Coach</span><span className="float-right font-medium">{details.coach.full_name}</span></div>}
            <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5">{isAdmin && <div className="flex gap-3"><button type="button" aria-label={`Edit ${row.name}`} title={`Edit ${row.name}`} onClick={()=>setRecord(row)} className="text-sm font-semibold text-ink">Edit</button><button type="button" aria-label={`Delete ${row.name}`} title={`Delete ${row.name}`} onClick={event=>askDelete(row,event)} className="text-sm font-semibold text-danger-text">Delete</button></div>}{details.roster?.length>2&&<button type="button" aria-expanded={isExpanded} onClick={()=>setExpanded(isExpanded?null:config.key(row))} className="ml-auto inline-flex items-center gap-1 text-sm font-semibold text-ink">{isExpanded?'Show fewer players':'Show full roster'} {isExpanded?<ChevronUp size={15}/>:<ChevronDown size={15}/>}</button>}</div></div>
        </Panel>;
        if (config.cardType === 'player') return <Panel key={config.key(row)} className="overflow-hidden"><div className="flex items-center gap-3 border-b border-line p-4"><div className="grid h-10 w-10 place-items-center rounded-md bg-accent-wash font-semibold text-ink">{String(row.gamer_tag||'P').slice(0,1).toUpperCase()}</div><div className="min-w-0"><div className="break-words text-base font-bold">{row.gamer_tag}</div>{row.country&&<div className="text-sm text-muted">{row.country}</div>}</div></div><div className="space-y-3 p-4"><div className="text-sm"><span className="text-muted">Team</span><span className="float-right font-semibold">{details.memberships?.map(m=>m.team?.name).filter(Boolean).join(', ')||'Free agent'}</span></div>{expanded===config.key(row)&&<div className="space-y-2 border-t border-line pt-3 text-sm">{row.email&&<div><span className="text-muted">Email</span><span className="float-right">{row.email}</span></div>}{row.date_of_birth&&<div><span className="text-muted">Date of birth</span><span className="float-right">{new Intl.DateTimeFormat(undefined,{dateStyle:'medium'}).format(new Date(`${row.date_of_birth.slice(0,10)}T12:00:00`))}</span></div>}</div>}<div className="flex items-center justify-between border-t border-line pt-3">{isAdmin&&<div className="flex gap-3"><button type="button" aria-label={`Edit ${row.gamer_tag}`} title={`Edit ${row.gamer_tag}`} onClick={()=>setRecord(row)} className="text-sm font-semibold text-accent">Edit</button><button type="button" aria-label={`Delete ${row.gamer_tag}`} title={`Delete ${row.gamer_tag}`} onClick={event=>askDelete(row,event)} className="text-sm font-semibold text-danger-text">Delete</button></div>}<button type="button" aria-expanded={expanded===config.key(row)} onClick={()=>setExpanded(expanded===config.key(row)?null:config.key(row))} className="ml-auto text-sm font-semibold text-accent">{expanded===config.key(row)?'Hide details':'More details'}</button></div></div></Panel>;
        const context=related[String(config.key(row))]||{};
        const displayRow={...row};
        if(context.game)displayRow.game=context.game.name;
        if(context.venue)displayRow.venue=context.venue.name;
        if(context.tournament)displayRow.tournament=context.tournament.name;
        if(context.team)displayRow.team=context.team.name;
        if(context.sponsor)displayRow.sponsor=context.sponsor.name;
        return <RecordCard key={config.key(row)} row={displayRow} matchTeams={context.matchTeams} title={row.name||row.team_name||row.sponsor_name||friendlyName(row,related,config)} isAdmin={isAdmin} onEdit={()=>setRecord(row)} onDelete={event=>askDelete(row,event)} />;
      })}
    </div><div className="flex items-center justify-between border-t border-line px-1 py-2"><span className="font-mono tabular-nums text-[13px] text-muted">{Math.min((page - 1) * pageSize + 1, filtered.length)}–{Math.min(page * pageSize, filtered.length)} / {filtered.length}</span><div className="flex items-center gap-1"><button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded p-1.5 text-slate-400 hover:bg-white/5 disabled:opacity-30"><ChevronLeft size={15}/></button><span className="px-2 font-mono tabular-nums text-[15px] text-slate-400">{page} / {pageCount}</span><button disabled={page >= pageCount} onClick={() => setPage(page + 1)} className="rounded p-1.5 text-slate-400 hover:bg-white/5 disabled:opacity-30"><ChevronRight size={15}/></button></div></div></> : null}
    {record !== undefined && <RecordForm config={config} initial={record} lookups={lookups} related={related} onClose={() => setRecord(undefined)} onSave={save} />}
    {deleting && <ConfirmDialog title={`Delete ${config.singular} ${friendlyName(deleting,related,config)}?`} body={`This permanently deletes this ${config.singular} record. Any associated data that depends on it may also be removed.`} error={deleteError} busy={deleteBusy} confirmLabel={`Delete ${config.singular}`} triggerRef={deleteTrigger} onClose={()=>{setDeleting(null);setDeleteError('')}} onConfirm={()=>remove(deleting)} />}
  </>;
}
