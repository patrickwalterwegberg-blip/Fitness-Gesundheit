import {useEffect,useRef,useState} from 'react';
import {scopeValue} from './task-draft';
export const teamPages={dashboard:'Eigene Übersicht',tasks:'Aufgaben',calendar:'Kalender',learning:'Lernhub',knowledge:'Wissenshub',chat:'Chat',feedback:'Feedback',files:'Dateien',modules:'Eigene Module',builder:'Modulbaukasten',controlling:'Controlling',access:'Mitarbeiterzugänge'};
export const standardPages=['dashboard','tasks','calendar','learning','knowledge','chat','feedback'];
export const defaultPages=role=>role==='admin'?Object.keys(teamPages):role==='studio_manager'?[...standardPages,'files','modules','builder']:[...standardPages];
export const feedbackCategories={organisation:'Organisation & Abläufe',geraete:'Geräte & Sicherheit',technik:'Technik & IT',marketing:'Marketing',idee:'Idee & Verbesserung',sonstiges:'Sonstiges'};
export const feedbackStatuses={open:'Offen',in_progress:'In Bearbeitung',done:'Erledigt'};
export const communicationMigration='https://github.com/patrickwalterwegberg-blip/Fitness-Gesundheit/blob/main/backend/supabase/007_chat_feedback_access.sql';
export function communicationError(error){
 if(['PGRST202','PGRST205','42P01'].includes(error?.code)||error?.status===404)return 'Die Erweiterung 007 für Chat, Feedback und Bereichsrechte ist noch nicht eingerichtet.';
 if(error?.code==='42501')return 'Dieser Bereich oder Vorgang ist für dein Konto nicht freigegeben. Bitte wende dich an Patrick Walter.';
 if(error?.code==='40001')return 'Der Stand wurde inzwischen geändert. Bitte aktualisieren und die Änderung erneut prüfen.';
 if(error?.message?.includes('Wait one second'))return 'Bitte warte eine Sekunde vor der nächsten Nachricht.';
 if(error?.code==='23514')return 'Bitte prüfe deine Eingaben und die gewählten Studios oder Zuständigkeiten.';
 return error?.localMessage||'Die Serverabfrage oder Speicherung konnte nicht bestätigt werden. Bitte erneut versuchen.';
}
export async function communicationRpc(client,name,args,signal){const query=client.rpc(name,args);const result=await(signal?query.abortSignal(signal):query);if(result.error)throw {...result.error,status:result.status};return result.data;}
const validChatInbox=data=>Array.isArray(data?.channels)&&Number.isSafeInteger(data.unread)&&data.unread>=0;
export async function chatNotificationTarget(client,id,signal){
 let data;
 try{data=await communicationRpc(client,'team_chat_inbox',{},signal);}
 catch(error){if(['PGRST202','PGRST205','42P01'].includes(error?.code)||error?.status===404)throw {localMessage:'Für den direkten Chatlink fehlt noch Erweiterung 007. Bitte wende dich an Patrick Walter.'};throw error;}
 if(!validChatInbox(data))throw new Error('Invalid inbox');
 if(!id||!data.channels.some(channel=>channel.id===id))throw {localMessage:'Dieser Chatkanal ist nicht mehr verfügbar. Aktualisiere deine Benachrichtigungen.'};
 return data;
}
// A notification must resolve its exact source before it can be marked read.
export async function feedbackDetail(client,id,signal){
 let ticket;
 try{ticket=await communicationRpc(client,'team_feedback_detail',{p_feedback:id},signal);}
 catch(error){if(error?.code==='PGRST202')throw {localMessage:'Für den direkten Feedbacklink fehlt noch Erweiterung 019. Bitte wende dich an Patrick Walter.'};throw error;}
 if(!ticket||ticket.id!==id)throw {code:'FEEDBACK_UNAVAILABLE',localMessage:'Dieses Feedback ist nicht mehr verfügbar. Aktualisiere deine Benachrichtigungen.'};
 return ticket;
}
export function useTeamScope(client,profile,observations){
 const key=profile?`${profile.id}|${profile.role}`:'';const[state,setState]=useState(null),[reload,setReload]=useState(0);
 const observer=useRef(observations);observer.current=observations;
 const contextRef=useRef(null);if(contextRef.current?.client!==client||contextRef.current?.key!==key)contextRef.current={client,key,request:0};const context=contextRef.current;
 useEffect(()=>{
  if(!client||!profile){setState(null);return;}let controller,live=true;
  async function load(){
   controller?.abort();const current=controller=new AbortController(),number=++context.request,token=observer.current?.begin();
   const active=()=>live&&!current.signal.aborted&&contextRef.current===context&&number===context.request;
   try{
    const result=await client.rpc('team_access_context',{}).abortSignal(current.signal);
    if(!active())return;
    if(result.error)throw {...result.error,status:result.status};
    const value=scopeValue(result.data);if(!value)throw {status:200,message:'Invalid access context'};
    if(observer.current?.result(token,{data:result.data,status:result.status})===false)return;
    setState({context,...value,missing:false,error:'',source:'rpc'});
   }catch(e){
    if(!active())return;
    if(observer.current?.result(token,{error:e,status:e.status})===false)return;
    if(e.status===404||['PGRST202','PGRST205'].includes(e.code))setState({context,pages:defaultPages(profile.role),capabilities:[],canDesign:profile.role==='admin',missing:true,error:'',source:'fallback'});
    else setState({context,pages:[],capabilities:[],canDesign:false,missing:false,error:communicationError(e),source:'error'});
   }
  }
  const focus=()=>{if(document.visibilityState==='visible')void load();};void load();const timer=setInterval(focus,30000);window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus);
  return()=>{live=false;controller?.abort();clearInterval(timer);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);};
 },[client,key,reload]);
 return {...(state?.context===context?state:{pages:[],capabilities:[],canDesign:false,missing:false,error:'',source:'unknown'}),loading:!!profile&&state?.context!==context,refresh:()=>setReload(n=>n+1),accept:(data,{fallback=false,profileId=profile?.id}={})=>{const value=scopeValue(data),target=contextRef.current;if(!value||target.client!==client||target!==context&&target.key.split('|')[0]!==profileId)return false;setState({context:target,...value,missing:fallback,error:'',source:fallback?'fallback':'rpc'});return true;}};
}
export function useTeamChatInbox(client,profile,enabled){
 const key=profile?.id||'';const[state,setState]=useState(null),[reload,setReload]=useState(0);
 const contextRef=useRef(null),contextKey=enabled?key:'';
 if(contextRef.current?.key!==contextKey)contextRef.current={key:contextKey,version:0,controller:null,snapshot:null,failure:null,checkpoint:null};
 const context=contextRef.current;
 useEffect(()=>{
  if(!client||!key||!enabled){setState(null);return;}let controller,live=true;
  async function load(){
   controller?.abort();const current=controller=new AbortController(),version=++context.version;context.controller=current;
   const latest=()=>live&&!current.signal.aborted&&contextRef.current===context&&context.version===version;
   try{
    const data=await communicationRpc(client,'team_chat_inbox',{},current.signal);
    if(!validChatInbox(data))throw new Error('Invalid inbox');
    if(latest()){context.snapshot={version,data};context.failure=null;setState({key,...data,error:''});}
   }catch(e){
    if(latest()){
     context.failure={version,error:e};
     // A denied source is authoritative. A transport failure proves no removal.
     if(e.code==='42501')context.snapshot={version,data:{channels:[],unread:0}};
     setState(previous=>({key,channels:e.code==='42501'?[]:previous?.key===key?previous.channels:[],unread:e.code==='42501'?0:previous?.key===key?previous.unread:0,error:communicationError(e)}));
    }
   }
  }
  const focus=()=>{if(document.visibilityState==='visible')void load();};void load();const timer=setInterval(focus,15000);window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus);
  return()=>{live=false;controller?.abort();clearInterval(timer);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);};
 },[client,key,enabled,reload]);
 function checkpoint(){
  if(!enabled||contextRef.current!==context)return null;
  // Number the request boundary before the preflight starts. Only older hook
  // requests are invalidated; later requests must keep running and keep priority.
  const point={version:++context.version};context.checkpoint=point;context.controller?.abort();return point;
 }
 function isTargetCurrent(point,id){
  if(!enabled||contextRef.current!==context||!point||context.checkpoint!==point)return false;
  return !context.snapshot||context.snapshot.version<=point.version||context.snapshot.data.channels.some(channel=>channel.id===id);
 }
 function accept(data,point,id){
  if(!validChatInbox(data)||!isTargetCurrent(point,id))return false;
  // Preserve the whole newer result, including titles and unread counters.
  if(context.snapshot?.version>point.version)return true;
  context.snapshot={version:point.version,data};
  const error=context.failure?.version>point.version?communicationError(context.failure.error):'';
  setState({key,...data,error});return true;
 }
 return {...(state?.key===key&&enabled?state:{channels:[],unread:0,error:''}),loading:enabled&&state?.key!==key,refresh:()=>setReload(n=>n+1),checkpoint,isTargetCurrent,accept};
}
