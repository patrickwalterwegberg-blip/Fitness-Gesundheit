import React,{useEffect,useRef,useState} from 'react';
import {Bell,CheckCheck,RefreshCw} from 'lucide-react';
import ScheduleDialog from './ScheduleDialog';
import {ScheduleSetup} from './TeamSchedule';
import {eventTime,scheduleError,scheduleRpc} from './schedule-model';
const notificationPageSize=25;
function validInboxMetadata(data){return Array.isArray(data?.items)&&Number.isSafeInteger(data.total)&&data.total>=0&&Number.isSafeInteger(data.unread)&&data.unread>=0&&data.unread<=data.total;}
const invalidInbox=()=>({localMessage:'Die Antwort auf deine Benachrichtigungsabfrage ist ungültig. Bitte aktualisiere erneut.'});
export default function TeamNotifications({client,profile,onTarget}){
 const [open,setOpen]=useState(false),[page,setPage]=useState(0),[reload,setReload]=useState(0),[state,setState]=useState({items:[],unread:0,total:0}),[loading,setLoading]=useState(true),[loadFailed,setLoadFailed]=useState(false),[error,setError]=useState(''),[missing,setMissing]=useState(false),[busy,setBusy]=useState(false);
 const operation=useRef(false),request=useRef(null),live=useRef(true);useEffect(()=>{live.current=true;return()=>{live.current=false;request.current?.abort();};},[]);
 useEffect(()=>{
  let controller,active=true;
  async function load(){
   controller?.abort();const current=controller=new AbortController();let changingPage=false;
   setLoading(true);setLoadFailed(false);setMissing(false);
   try{
    const data=await scheduleRpc(client,'team_notification_inbox',{p_offset:page*notificationPageSize,p_size:notificationPageSize},current.signal);
    if(!active||current.signal.aborted)return;
    if(!validInboxMetadata(data))throw invalidInbox();
    const lastPage=Math.max(0,Math.ceil(data.total/notificationPageSize)-1);
    if(page>lastPage){changingPage=true;setPage(lastPage);return;}
    const expected=Math.min(notificationPageSize,data.total-page*notificationPageSize);
    if(data.items.length!==expected||!data.items.every(item=>item&&typeof item==='object'&&!Array.isArray(item)&&Number.isSafeInteger(item.id)&&item.id>0))throw invalidInbox();
    setState(data);setError('');
   }catch(e){
    if(active&&!current.signal.aborted){setError(scheduleError(e));setLoadFailed(true);setMissing(['PGRST202','42P01','PGRST205'].includes(e?.code));if(e?.code==='42501')setState({items:[],unread:0,total:0});}
   }finally{
    // The corrected offset must finish before a page is presented as loaded.
    if(active&&!current.signal.aborted&&!changingPage)setLoading(false);
   }
  }
  const focus=()=>{if(document.visibilityState==='visible')void load();};void load();
  const timer=setInterval(focus,30000);window.addEventListener('focus',focus);window.addEventListener('team-notifications-changed',focus);document.addEventListener('visibilitychange',focus);
  return()=>{active=false;controller?.abort();clearInterval(timer);window.removeEventListener('focus',focus);window.removeEventListener('team-notifications-changed',focus);document.removeEventListener('visibilitychange',focus);};
 },[client,profile.id,page,reload,open]);
 async function mark(items,target){
  if(operation.current)return;
  operation.current=true;setBusy(true);setError('');
  const controller=request.current=new AbortController();
  try{
   const commit=target?await onTarget(target,controller.signal):null;
   if(!live.current||controller.signal.aborted)return;
   // Targets may opt into a context check around read confirmation. Existing
   // commit functions remain valid; an already saved read state is not undone.
   if(commit?.isCurrent&&!commit.isCurrent())throw {code:'42501'};
   const ids=items.filter(n=>!n.read_at).map(n=>n.id);
   if(ids.length)await scheduleRpc(client,'mark_team_notifications_read',{p_ids:ids},controller.signal);
   if(live.current&&!controller.signal.aborted){
    if(commit?.isCurrent&&!commit.isCurrent())throw {code:'42501'};
    if(target&&commit?.()===false)throw {code:'42501'};
    setReload(n=>n+1);if(target)setOpen(false);
   }
  }catch(e){if(live.current&&!controller.signal.aborted)setError(scheduleError(e));}
  finally{operation.current=false;if(live.current)setBusy(false);}
 }

 return <><button className="team-chat-bell" aria-label={`Benachrichtigungen: ${state.unread} ungelesen`} aria-haspopup="dialog" onClick={()=>{setPage(0);setOpen(true);}}><Bell size={21}/>{state.unread>0&&<b className="chat-count">{state.unread>99?'99+':state.unread}</b>}</button>{open&&<ScheduleDialog title="Benachrichtigungen" onClose={()=>setOpen(false)} busy={busy} error={error}><div className="notification-heading"><p>Neueste Meldungen zuerst. Gelesene Meldungen bleiben im Verlauf.</p><div className="button-group"><button className="button button-secondary" disabled={loading||busy} onClick={()=>setReload(n=>n+1)}><RefreshCw size={15}/>Aktualisieren</button><button className="button button-secondary" disabled={busy||loading||loadFailed||!state.items.some(n=>!n.read_at)} onClick={()=>mark(state.items)}><CheckCheck size={15}/>Angezeigte als gelesen</button></div><p className="small-muted">{loading?'Meldungen werden geladen …':loadFailed?'Meldungen konnten nicht geladen werden.':`${state.unread} ungelesen · ${state.total} Meldungen`}</p></div>{missing?<ScheduleSetup admin={profile.role==='admin'}/>:loading?<p role="status">Meldungen werden geladen …</p>:loadFailed?<p>Bitte versuche es über „Aktualisieren“ erneut.</p>:state.items.length?<div className="notification-list">{state.items.map(n=><article key={n.id} className={'notification-item'+(!n.read_at?' unread':'')}><Bell size={18}/><div><strong>{n.title}</strong><p>{n.body}</p><time dateTime={n.occurred_at}>{eventTime(n.occurred_at)} · {n.read_at?'Gelesen':'Ungelesen'}</time><div className="button-group"><button className="button button-secondary" disabled={busy} onClick={()=>mark([n],n)}>{({task:'Aufgabe öffnen',event:'Termin öffnen',chat:'Chat öffnen',feedback:'Feedback öffnen',learning:'Lernhub öffnen',onboarding:'Onboarding öffnen'})[n.kind]}</button>{!n.read_at&&<button className="text-link" disabled={busy} onClick={()=>mark([n])}>Als gelesen markieren</button>}</div></div></article>)}</div>:!error&&<p>Du hast noch keine Benachrichtigungen.</p>}<div className="team-pagination"><span>{loading?'Seite wird geladen …':loadFailed?'Seitenauswahl nicht verfügbar.':`Seite ${page+1} von ${Math.max(1,Math.ceil(state.total/notificationPageSize))}`}</span><div className="button-group"><button className="text-link" disabled={!page||loading||loadFailed||busy} onClick={()=>setPage(n=>n-1)}>Neuere</button><button className="text-link" disabled={(page+1)*notificationPageSize>=state.total||loading||loadFailed||busy} onClick={()=>setPage(n=>n+1)}>Ältere</button></div></div><p className="small-muted">Hinweise im Teamhub werden bei geöffneter Seite spätestens nach 30 Sekunden aktualisiert. E-Mail- und Push-Erinnerungen sind hier noch nicht aktiviert.</p></ScheduleDialog>}</>;
}
