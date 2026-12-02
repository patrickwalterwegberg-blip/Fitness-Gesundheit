import {test,expect} from '@playwright/test';
import {captureRequestCompletion,finishCapturedRequest} from './request-completion.js';
import {sharedBackend,sharedIds} from './shared-backend';
import catalog from '../src/function-catalog.json' with {type:'json'};
test.use({locale:'de-DE'});
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const target=id(83025),second=id(83026);
async function backend(page,{role='employee',missing=false,denied=false,failRead=false,failLookup=false,cancelled=false,privateEvent=false}={}){
 await sharedBackend(page,{role});
 const event={id:target,title:'Einweisung Empfang',description:'Genau dieser Termin wurde angekündigt.',location:'Besprechungsraum',studio_id:sharedIds.studio,private:privateEvent,created_by:privateEvent?sharedIds.user:sharedIds.colleague,starts_at:'2026-11-30T23:30:00Z',ends_at:'2026-12-01T00:30:00Z',cancelled,updated_at:'2026-11-29T10:00:00Z'};
 const state={missing,denied,failRead,failLookup,event,calls:[],read:new Set(),lookupGate:null,readGate:null,pages:['dashboard','tasks','calendar','learning','knowledge','chat','feedback'],capabilities:catalog.filter(c=>role==='admin'||c.roles.includes(role)).map(c=>c.key)};
 const records=Array.from({length:25},(_,i)=>({...event,id:id(83000+i),title:`Anderer Termin ${i+1}`})).concat([event,{...event,id:second,title:'Geräteeinweisung',description:'Zweiter Termin'}]);
 await page.route('https://teamhub-test.supabase.co/rest/v1/**',async route=>{
  const req=route.request(),url=new URL(req.url()),name=url.pathname.split('/').at(-1),body=req.postDataJSON();
  if(!['team_access_context','tasks','calendar_events','team_schedule_month','team_notification_inbox','mark_team_notifications_read'].includes(name))return route.fallback();
  state.calls.push({name,body,query:Object.fromEntries(url.searchParams),method:req.method()});
  const send=(data,status=200,extra={})=>route.fulfill({status,headers:{'content-type':'application/json','access-control-expose-headers':'content-range',...extra},body:JSON.stringify(data)});
  if(name==='team_access_context')return send({version:12,pages:state.pages,capabilities:state.capabilities,can_design:role==='admin'});
  if(name==='team_notification_inbox'){const items=[target,second].map((tid,i)=>({id:i+1,kind:'event',target_id:tid,title:cancelled?'Termin abgesagt':'Termin geändert',body:i?'Geräteeinweisung':event.title,occurred_at:'2026-11-29T10:00Z',read_at:state.read.has(i+1)?'2026-11-29T11:00Z':null}));return send({items,total:2,unread:2-state.read.size});}
  if(name==='mark_team_notifications_read'){if(state.readGate)await state.readGate;if(state.failRead)return send({code:'42501'},403);body.p_ids.forEach(n=>state.read.add(n));return send(null);}
  if(name==='team_schedule_month')return send({days:[]});
  if(name==='tasks')return send([],200,{'content-range':'0-0/0'});
  if(name==='calendar_events'){
   if(url.searchParams.has('id')){
    if(state.lookupGate)await state.lookupGate;
    if(state.denied)return send({code:'42501'},403);
    if(state.failLookup)return send({message:'Temporary network failure'},503);
    const rows=state.missing?[]:records.filter(e=>e.id===url.searchParams.get('id').slice(3));
    if(req.headers().accept?.includes('vnd.pgrst.object'))return rows.length?send(rows[0]):send({code:'PGRST116'},406);
    return send(rows);
   }
   const filtered=records.filter(e=>!e.cancelled&&(!url.searchParams.has('studio_id')||url.searchParams.get('studio_id')==='eq.'+e.studio_id));return send(filtered.slice(0,25),200,{'content-range':`0-24/${filtered.length}`});
  }
 });return state;
}
async function bell(page){await page.getByRole('button',{name:/^Benachrichtigungen: \d+ ungelesen$/}).click();return page.getByRole('dialog',{name:'Benachrichtigungen',exact:true});}
async function openTarget(page,index=0){const d=await bell(page);await d.locator('.notification-item').nth(index).getByRole('button',{name:'Termin öffnen',exact:true}).click();return d;}
const detail=page=>page.getByRole('dialog',{name:'Termin',exact:true});
test.beforeEach(async({page})=>{await page.clock.setFixedTime(new Date('2026-11-29T12:00:00Z'));});
for(const condition of ['missing','denied','failLookup','failRead'])test(`calendar target ${condition} stays unread and leaves the current area unchanged`,async({page})=>{
 const state=await backend(page,{[condition]:true});await page.goto('/tests/workspace.html');const d=await openTarget(page);await expect(d.getByRole('alert')).toContainText(condition==='missing'?'Termin ist nicht mehr verfügbar':condition==='failLookup'?'nicht bestätigt':'Freigabe',{timeout:condition==='failLookup'?15000:5000});await expect(detail(page)).toHaveCount(0);await expect(page.getByRole('heading',{name:'Kalender & Aufgaben',exact:true})).toHaveCount(0);expect(state.read.size).toBe(0);if(condition!=='failRead')expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(0);state[condition]=false;await d.locator('.notification-item').first().getByRole('button',{name:'Termin öffnen',exact:true}).click();await expect(detail(page)).toBeVisible();
});
test('an event notification opens its exact date in Berlin and the same read item can open again',async({page})=>{
 const state=await backend(page);await page.goto('/tests/workspace.html');await openTarget(page);await expect(detail(page)).toBeVisible();await expect(detail(page).getByLabel('Termintitel')).toHaveValue('Einweisung Empfang');await expect(detail(page).getByLabel('Beginn · Berliner Zeit')).toHaveValue('2026-12-01T00:30');await expect(page.getByText('Dezember 2026',{exact:true})).toBeVisible();await expect(detail(page).getByRole('button',{name:'Termin speichern',exact:true})).toHaveCount(0);await expect(detail(page).getByRole('button',{name:'Termin absagen',exact:true})).toHaveCount(0);expect(state.read.has(1)).toBe(true);await detail(page).getByRole('button',{name:'Fenster schließen',exact:true}).click();await openTarget(page);await expect(detail(page).getByLabel('Termintitel')).toHaveValue('Einweisung Empfang');expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(1);expect(state.calls.filter(c=>c.name==='calendar_events'&&c.method!=='GET')).toHaveLength(0);const lookups=state.calls.filter(c=>c.name==='calendar_events'&&c.query.id);expect(lookups).toHaveLength(2);expect(lookups.every(c=>c.query.id==='eq.'+target)).toBe(true);expect(state.calls.findIndex(c=>c.name==='calendar_events'&&c.query.id)).toBeLessThan(state.calls.findIndex(c=>c.name==='mark_team_notifications_read'));
});
test('an existing studio filter does not hide a targeted appointment or change the selected filter',async({page})=>{
 await backend(page,{role:'admin'});await page.goto('/tests/workspace.html?start=calendar');await page.getByLabel('Studio im Kalender').selectOption(sharedIds.otherStudio);await openTarget(page);await expect(detail(page).getByLabel('Termintitel')).toHaveValue('Einweisung Empfang');await expect(page.getByLabel('Studio im Kalender')).toHaveValue(sharedIds.otherStudio);await detail(page).getByRole('button',{name:'Fenster schließen',exact:true}).click();await openTarget(page,1);await expect(detail(page).getByLabel('Termintitel')).toHaveValue('Geräteeinweisung');
});
for(const settings of [{role:'studio_manager'},{privateEvent:true}])test(`event target keeps existing edit rights for ${settings.role||'private owner'}`,async({page})=>{
 await backend(page,settings);await page.goto('/tests/workspace.html');await openTarget(page);await expect(detail(page).getByLabel('Termintitel')).toBeEnabled();await expect(detail(page).getByRole('button',{name:'Termin speichern',exact:true})).toBeVisible();
});
test('a cancellation notification still opens the cancelled appointment without save or cancel actions',async({page})=>{
 await backend(page,{role:'studio_manager',cancelled:true});await page.goto('/tests/workspace.html');await openTarget(page);await expect(detail(page)).toContainText('Dieser Termin wurde abgesagt.');await expect(detail(page).getByRole('button',{name:'Termin speichern',exact:true})).toHaveCount(0);await expect(detail(page).getByRole('button',{name:'Termin absagen',exact:true})).toHaveCount(0);
});
test('revoked calendar access during the target request cannot navigate or mark read',async({page})=>{
 await page.clock.install({time:new Date('2026-11-29T12:00Z')});const state=await backend(page);let release;state.lookupGate=new Promise(r=>release=r);await page.goto('/tests/workspace.html');const old=captureRequestCompletion(page,r=>new URL(r.url()).pathname.endsWith('/calendar_events')&&new URL(r.url()).searchParams.has('id'));const d=await openTarget(page);await old;await expect.poll(()=>state.calls.filter(c=>c.name==='calendar_events'&&c.query.id).length).toBe(1);state.pages=['tasks'];await page.clock.fastForward(31000);await expect(d).toHaveCount(0);await expect(page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Aufgaben',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Kalender',exact:true})).toHaveCount(0);release();await finishCapturedRequest(page,old);await expect(d).toHaveCount(0);await expect(detail(page)).toHaveCount(0);expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(0);state.pages=['tasks','calendar'];await page.clock.fastForward(31000);await expect(page.getByRole('button',{name:'Kalender',exact:true})).toBeVisible();await openTarget(page);await expect(detail(page)).toBeVisible();expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(1);
});
test('a changed permission context during read confirmation cannot open the stale appointment',async({page})=>{
 await page.clock.install({time:new Date('2026-11-29T12:00Z')});const state=await backend(page);let release;state.readGate=new Promise(r=>release=r);await page.goto('/tests/workspace.html');const old=captureRequestCompletion(page,r=>r.url().endsWith('/rpc/mark_team_notifications_read'));const d=await openTarget(page);await old;state.pages=['tasks'];await page.clock.fastForward(31000);await expect(d).toHaveCount(0);await expect(page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Aufgaben',exact:true})).toBeVisible();release();await finishCapturedRequest(page,old);await expect(detail(page)).toHaveCount(0);await expect(page.getByRole('heading',{name:'Kalender & Aufgaben',exact:true})).toHaveCount(0);await expect.poll(()=>state.read.size).toBe(1);expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(1);
 state.pages=['tasks','calendar'];await page.clock.fastForward(31000);await expect(page.getByRole('button',{name:'Kalender',exact:true})).toBeVisible();const fresh=await bell(page);await expect(fresh.locator('.notification-item').first()).toContainText('Gelesen');await fresh.locator('.notification-item').first().getByRole('button',{name:'Termin öffnen',exact:true}).click();await expect(detail(page)).toBeVisible();expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(1);
});
test('a mobile calendar notification opens a readable dialog without horizontal overflow',async({page})=>{
 await page.setViewportSize({width:390,height:844});await backend(page);await page.goto('/tests/workspace.html');await openTarget(page);await expect(detail(page)).toBeVisible();expect(await detail(page).evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);await expect(detail(page).getByRole('button',{name:'Fenster schließen',exact:true})).toBeInViewport();await page.screenshot({path:'test-results/calendar-notification-mobile.png'});
});
