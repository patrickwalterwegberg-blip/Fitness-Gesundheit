// Ephemeral new-task drafts. Nothing in this module writes browser storage.
const strings=value=>Array.isArray(value)&&value.every(x=>typeof x==='string');
const ids=items=>items.map(x=>x.id);
const lost=(before,after)=>before.some(value=>!after.includes(value));
export const deniedAccess=error=>error?.code==='42501'||[401,403].includes(error?.status);
export function accessFailure(error){
 if(deniedAccess(error))return 'denied';
 if(error?.status===404||['PGRST202','PGRST205','42P01'].includes(error?.code))return 'missing';
 if(error?.status>=500&&error.status<=599||error?.status===0&&!error?.code&&/fetch|network|connection/i.test(error?.message||''))return 'temporary';
 return 'invalid';
}
export function scopeValue(data){
 if(!Number.isSafeInteger(data?.version)||data.version<7||!strings(data.pages)||typeof data.can_design!=='boolean'||data.version>=9&&!strings(data.capabilities))return null;
 return {version:data.version,pages:[...new Set(data.pages)].sort(),capabilities:[...new Set(data.capabilities||[])].sort(),canDesign:data.can_design,strict:data.version>=10};
}
const rowId=row=>row&&typeof row.id==='string'&&!!row.id;
export function validFact(kind,data,userId){
 if(kind==='scope')return !!scopeValue(data);
 if(kind==='profile')return rowId(data)&&data.id===userId&&typeof data.full_name==='string'&&typeof data.active==='boolean'&&['admin','studio_manager','employee'].includes(data.role);
 if(!Array.isArray(data))return false;
 if(kind==='sites')return data.every(row=>rowId(row)&&typeof row.name==='string');
 if(kind==='people')return data.every(row=>rowId(row)&&typeof row.full_name==='string'&&typeof row.active==='boolean'&&['admin','studio_manager','employee'].includes(row.role));
 if(kind==='memberships')return data.every(row=>typeof row?.user_id==='string'&&typeof row.studio_id==='string');
 return false;
}
export function eligiblePeople(fields,bundle){
 const assign=!fields.private&&bundle.scope.capabilities.includes('tasks.assign');
 return bundle.people.filter(p=>p.active&&(fields.private||!assign?p.id===bundle.profile.id:true)&&(p.role==='admin'||bundle.memberships.some(m=>m.user_id===p.id&&m.studio_id===fields.studio_id)));
}
export function validDraftSelection(fields,bundle){
 const caps=bundle.scope.capabilities;
 return bundle.scope.strict&&bundle.scope.pages.includes('tasks')&&caps.includes(fields.private?'tasks.private':'tasks.create')&&bundle.sites.some(s=>s.id===fields.studio_id)&&eligiblePeople(fields,bundle).some(p=>p.id===fields.assignee_id)&&(fields.repeat_unit==='none'||caps.includes('tasks.repeat'));
}
export function newTaskFields(initial,bundle,day){
 const fields={private:!!initial.private,title:initial.title??'',description:initial.description??'',studio_id:initial.studio_id??bundle.sites[0]?.id??'',assignee_id:initial.assignee_id??'',due_date:initial.due_date??day,priority:initial.priority??'normal',repeat_unit:initial.repeat_unit??'none',repeat_every:String(initial.repeat_every??1)};
 if(!fields.assignee_id)fields.assignee_id=eligiblePeople(fields,bundle)[0]?.id||'';
 return fields;
}
export function validVideoDraft(draft,bundle){
 if(!draft||!bundle?.profile.active||bundle.profile.id!==draft.userId||bundle.profile.role!==draft.role||bundle.scope.version<11||!bundle.scope.pages.includes('learning')||!bundle.scope.capabilities.includes('learning.videos'))return false;
 if(!draft.studioId)return bundle.profile.role==='admin';
 return bundle.sites.some(site=>site.id===draft.studioId)&&(bundle.profile.role==='admin'||bundle.memberships.some(m=>m.user_id===draft.userId&&m.studio_id===draft.studioId));
}
export function createTaskAuthority(client,userId){
 const state={client,userId,epoch:0,sequence:0,latest:{},confirmed:{},facts:{},baseline:null,blocked:false,reason:'',draft:null,form:null,videoDraft:null};
 state.begin=()=>({authority:state,epoch:state.epoch,sequence:++state.sequence});
 state.current=token=>token?.authority===state&&token.epoch===state.epoch;
 state.clear=(reason='denied')=>{state.epoch++;state.blocked=true;state.reason=reason;state.draft=null;state.form=null;state.videoDraft=null;state.facts={};state.baseline=null;};
 state.suspend=reason=>{state.epoch++;state.blocked=true;state.reason=reason;state.facts={};state.form=null;if(state.draft)state.draft.phase='paused';if(state.videoDraft){if(reason==='temporary')state.videoDraft.phase='paused';else state.videoDraft=null;}};
 state.bundle=()=>['profile','scope','sites','people','memberships'].every(key=>state.facts[key])?state.facts:null;
 state.observe=(token,kind,result)=>{
  if(token?.authority!==state)return false;
  const stale=token.sequence<(state.latest[kind]||0),superseded=token.sequence<(state.confirmed[kind]||0);
  const deny=(reason='denied')=>{if(superseded)return false;state.latest[kind]=Math.max(token.sequence,state.latest[kind]||0);state.confirmed[kind]=token.sequence;state.clear(reason);return true;};
  const error=result.error?{...result.error,status:result.status??result.error.status}:null,data=result.data;
  if(error){
   const failure=accessFailure(error);
   if(failure==='denied')return deny();
   if(stale)return false;state.latest[kind]=token.sequence;
   if(failure==='missing'&&kind==='scope'&&!state.draft&&!state.videoDraft&&(!state.blocked||token.allowLegacy)){
    if(state.facts.scope){state.epoch++;state.form=null;}
    state.facts={...state.facts,scope:null};return true;
   }
   state.suspend(failure);
   return true;
  }
  if(kind==='profile'&&!data)return deny('inactive');
  if(!validFact(kind,data,userId)){if(stale)return false;state.latest[kind]=token.sequence;state.suspend('invalid');return true;}
  const value=kind==='scope'?scopeValue(data):data,before=state.baseline,fields=state.draft?.fields;
  // A newer transport failure cannot supersede a confirmed negative fact.
  // Only a newer valid fact (or denial) can supersede an older denial.
  const removed=kind==='profile'&&(!data.active||before&&before.profile.role!==data.role)
   ||kind==='scope'&&before&&(lost(before.scope.pages,value.pages)||lost(before.scope.capabilities,value.capabilities))
   ||kind==='sites'&&before&&lost(ids(before.sites),ids(data))
   ||kind==='people'&&fields&&!data.some(p=>p.id===fields.assignee_id&&p.active)
   ||kind==='memberships'&&fields&&before?.people.find(p=>p.id===fields.assignee_id)?.role!=='admin'&&!data.some(m=>m.user_id===fields.assignee_id&&m.studio_id===fields.studio_id)
   ||kind==='memberships'&&state.videoDraft?.studioId&&state.videoDraft.role!=='admin'&&!data.some(m=>m.user_id===state.videoDraft.userId&&m.studio_id===state.videoDraft.studioId);
  if(removed)return deny(kind==='profile'&&!data.active?'inactive':'changed');
  if(stale||!state.current(token))return false;
  state.latest[kind]=token.sequence;state.confirmed[kind]=token.sequence;
  state.facts={...state.facts,[kind]:value};
  const bundle=state.bundle();
  if(bundle&&!state.blocked){state.baseline=bundle;if(fields&&!validDraftSelection(fields,bundle))state.clear();if(state.videoDraft&&!validVideoDraft(state.videoDraft,bundle))state.videoDraft=null;}
  return true;
 };
 return state;
}
