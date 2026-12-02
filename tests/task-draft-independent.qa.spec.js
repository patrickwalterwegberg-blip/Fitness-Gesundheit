// Independent 2A adversarial tests with synthetic backend fixtures.
// UI adapter labels were reviewed against the frozen handoff on 02.12.2026.
// Earlier four-case evidence predates the pageerror assertion below.
// Execute only against the agreed frozen candidate. No production debug hooks.
import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {sharedBackend,sharedIds} from './shared-backend';
import catalog from '../src/function-catalog.json' with {type:'json'};

const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const nextUser=id(99002), insertedTask=id(99003);
const oldTitle='QA 2A: noch nicht abgesendeter Entwurf';
const nextTitle='QA 2A: neuer eigener Entwurf';
const observations=new WeakMap();
const pageErrors=new WeakMap();
function deferred(){let release;const promise=new Promise(resolve=>release=resolve);return{promise,release};}

// Accessible UI adapter: confirm exact labels after implementation handoff.
const restore=page=>page.getByRole('button',{name:'Freigaben prüfen und Entwurf wieder öffnen',exact:true});
const retry=page=>page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true});
const form=page=>page.getByRole('dialog',{name:'Teamaufgabe erstellen',exact:true});
const title=page=>form(page).getByLabel('Titel der Teamaufgabe',{exact:true});
const tasksMenu=page=>page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Aufgaben',exact:true});
const inserts=state=>state.requests.filter(r=>r.path==='/rest/v1/tasks'&&r.method==='POST');

async function backend(page){
 await sharedBackend(page,{role:'studio_manager',pages:['tasks']});
 const state={userId:sharedIds.user,scopeMode:'allow',mixedBundle:false,
  heldScope:null,holdNextScope:false,heldInsert:null,expectedInsertCount:0,requests:[],responses:[],tasks:[]};
 observations.set(page,state);
 const profile=userId=>({id:userId,full_name:userId===nextUser?'Neue Person':'Patrick Test',role:'studio_manager',active:true});
 const scope=()=>({version:13,pages:['tasks'],can_design:false,capabilities:catalog.map(c=>c.key)});
 const studios=[{id:sharedIds.studio,name:'Dörpen'},{id:sharedIds.otherStudio,name:'Sögel'}];
 page.on('request',request=>{
  if(!request.url().startsWith('https://teamhub-test.supabase.co/'))return;
  const u=new URL(request.url());
  state.requests.push({path:u.pathname,method:request.method(),query:Object.fromEntries(u.searchParams),body:request.postData()?request.postDataJSON():null});
 });
 await page.route('https://teamhub-test.supabase.co/rest/v1/**',async route=>{
  const request=route.request(),u=new URL(request.url()),name=u.pathname.split('/').at(-1),method=request.method();
  const ownerAtStart=state.userId;
  const send=async(data,status=200,headers={})=>{
   state.responses.push({name,method,ownerAtStart,status,code:data?.code||null});
   await route.fulfill({status,headers:{'content-type':'application/json','access-control-expose-headers':'content-range',...headers},body:JSON.stringify(data)});
  };
  if(name==='team_access_context'){
   // Capture each response at request start. In particular, changing the owner
   // later must not turn a deliberately held OLD allow into a new-owner allow.
   const mode=state.scopeMode,data=scope();
   if(state.holdNextScope){state.holdNextScope=false;await state.heldScope.promise;}
   if(mode==='transport')return send({message:'Synthetic temporary scope failure'},503);
   if(mode==='denied')return send({code:'42501',message:'Synthetic access withdrawal'},403);
   return send(data);
  }
  if(name==='profiles'){
   const selected=u.searchParams.get('id');
   if(selected)return send([profile(selected.replace(/^eq\./,''))]);
   return send([profile(ownerAtStart),{id:sharedIds.colleague,full_name:'Mitarbeiter Beispiel',role:'employee',active:true}]);
  }
  if(name==='studios')return state.mixedBundle?send({message:'Synthetic directory transport failure'},503):send(studios);
  if(name==='studio_memberships')return state.mixedBundle?send({code:'42501',message:'Synthetic membership access withdrawal'},403):send([
   {user_id:ownerAtStart,studio_id:sharedIds.studio},
   {user_id:ownerAtStart,studio_id:sharedIds.otherStudio},
   {user_id:sharedIds.colleague,studio_id:sharedIds.studio},
  ]);
  if(name==='tasks'&&method==='POST'){
   const body=request.postDataJSON();
   // The server may have inserted before the client receives confirmation.
   // Never model this as an automatically reversible write.
   const row={...body,id:insertedTask,created_by:ownerAtStart,status:'open',updated_at:'2026-12-01T10:00:00Z'};
   state.tasks.push(row);
   if(state.heldInsert)await state.heldInsert.promise;
   return send({id:insertedTask});
  }
  if(name==='tasks'&&method==='GET')return send(state.tasks,200,{'content-range':state.tasks.length?`0-${state.tasks.length-1}/${state.tasks.length}`:'*/0'});
  if(name==='team_notification_inbox')return send({items:[],total:0,unread:0});
  if(name==='team_chat_inbox')return send({channels:[],unread:0});
  if(name==='my_team_dashboard')return send({today:'2026-12-01',counts:{open:0,today:0,done:0,overdue:0},tasks:[],learning:[],knowledge:[]});
  return route.fallback();
 });
 return state;
}

async function openDraft(page,value=oldTitle){
 await page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true}).click();
 await expect(form(page)).toBeVisible();
 await expect(title(page)).toHaveValue('');
 await title(page).fill(value);
 await expect(title(page)).toHaveValue(value);
}
async function suspend(page,state){
 state.scopeMode='transport';
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 // This is a browser-applied state, not a mock-response-completed counter.
 await expect(restore(page)).toBeVisible();
 await expect(form(page)).toHaveCount(0);
 await expect(page.getByRole('navigation',{name:'Teambereiche'})).toHaveCount(0);
 await expect(page.getByRole('button',{name:/^Benachrichtigungen:/})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Abmelden',exact:true})).toBeVisible();
}
async function recoverNormalAccessWithoutDraft(page,state){
 state.scopeMode='allow';state.mixedBundle=false;
 // Adapter to verify against handoff: the no-slot denied state must offer its
 // ordinary access retry. Do not silently substitute Restore or a debug API.
 await expect(retry(page)).toBeVisible();
 await retry(page).click();
 await expect(tasksMenu(page)).toBeVisible();
 await expect(restore(page)).toHaveCount(0);
}
test.beforeEach(async({page})=>{
 const errors=[];pageErrors.set(page,errors);
 page.on('pageerror',error=>errors.push({name:error.name,message:error.message}));
 await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'));
});
test.afterEach(async({page},info)=>{
 const errors=pageErrors.get(page)||[];
 const state=observations.get(page);
 if(!state){expect(errors,'Unexpected browser page errors').toEqual([]);return;}
 const allowedReadRpcs=['/rest/v1/rpc/team_access_context','/rest/v1/rpc/team_notification_inbox','/rest/v1/rpc/team_chat_inbox','/rest/v1/rpc/my_team_dashboard'];
 const prohibited=state.requests.filter(r=>['POST','PATCH','DELETE'].includes(r.method)&&!(r.method==='POST'&&(allowedReadRpcs.includes(r.path)||r.path==='/rest/v1/tasks'&&state.expectedInsertCount===1)));
 expect(prohibited).toEqual([]);
 expect(inserts(state)).toHaveLength(state.expectedInsertCount);
 const path=info.outputPath('independent-task-draft-requests.json');
 await writeFile(path,JSON.stringify({requests:state.requests,responses:state.responses,serverTaskCount:state.tasks.length,pageErrors:errors},null,2));
 await info.attach('independent-task-draft-requests',{path,contentType:'application/json'});
 expect(errors,'Unexpected browser page errors').toEqual([]);
});

test('independent: mixed restore bundle prioritizes a membership denial over a studio 503',async({page})=>{
 const state=await backend(page);await page.goto('/tests/workspace.html?start=tasks');await openDraft(page);await suspend(page,state);
 state.scopeMode='allow';state.mixedBundle=true;
 const before=state.responses.length;await restore(page).click();
 // Network observations establish that BOTH branches actually participated;
 // the UI assertion below must establish application of the denial as well.
 await expect.poll(()=>state.responses.slice(before).some(r=>r.name==='studios'&&r.status===503)).toBe(true);
 await expect.poll(()=>state.responses.slice(before).some(r=>r.name==='studio_memberships'&&r.status===403&&r.code==='42501')).toBe(true);
 await expect(retry(page)).toBeVisible();
 await expect(restore(page)).toHaveCount(0);
 await expect(form(page)).toHaveCount(0);
 await expect(page.getByRole('navigation',{name:'Teambereiche'})).toHaveCount(0);
 await recoverNormalAccessWithoutDraft(page,state);
 await openDraft(page,nextTitle);await expect(title(page)).not.toHaveValue(oldTitle);
 expect(inserts(state)).toHaveLength(0);
});

test('independent: a late allowed restore response cannot resurrect a draft in a different account',async({page})=>{
 const state=await backend(page);
 // Let the obsolete request genuinely reach the browser after the owner has
 // changed, even if the implementation correctly aborts its original signal.
 await page.addInitScript(()=>{
  const original=window.fetch.bind(window);
  window.fetch=(input,init)=>{
   const url=typeof input==='string'?input:input.url||String(input);
   return original(input,url.endsWith('/rest/v1/rpc/team_access_context')?{...init,signal:new AbortController().signal}:init);
  };
 });
 await page.goto('/tests/workspace.html?start=tasks');await openDraft(page);await suspend(page,state);
 state.scopeMode='allow';state.heldScope=deferred();state.holdNextScope=true;
 const before=state.requests.length;await restore(page).click();
 await expect.poll(()=>state.requests.slice(before).some(r=>r.path==='/rest/v1/rpc/team_access_context')).toBe(true);
 state.userId=nextUser;
 await page.evaluate(userId=>{
  const key='sb-teamhub-test-auth-token',old=JSON.parse(localStorage.getItem(key));
  const session={...old,user:{...old.user,id:userId,email:'neue-person@example.org'}};
  localStorage.setItem(key,JSON.stringify(session));
  const channel=new BroadcastChannel(key);channel.postMessage({event:'SIGNED_IN',session});channel.close();
 },nextUser);
 // Unlike a server counter, a greeting plus the new normal tasks menu confirms
 // the browser committed the new owner's profile/context before the old reply.
 await expect(page.getByRole('heading',{name:'Hallo, Neue.',exact:true})).toBeVisible();
 await expect(tasksMenu(page)).toBeVisible();
 const oldResponse=page.waitForResponse(r=>r.url().endsWith('/rpc/team_access_context'));
 state.heldScope.release();await (await oldResponse).finished();
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await expect(page.getByRole('heading',{name:'Hallo, Neue.',exact:true})).toBeVisible();
 await expect(restore(page)).toHaveCount(0);await expect(form(page)).toHaveCount(0);
 await page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true}).click();
 await expect(title(page)).toHaveValue('');
 expect(inserts(state)).toHaveLength(0);
});

test('independent: an already started insert consumes recovery and its late success cannot close a new form',async({page})=>{
 const state=await backend(page);await page.goto('/tests/workspace.html?start=tasks');await openDraft(page);
 state.heldInsert=deferred();state.expectedInsertCount=1;
 await form(page).getByRole('button',{name:'Teamaufgabe speichern',exact:true}).click();
 await expect.poll(()=>inserts(state).length).toBe(1);
 await expect(form(page).getByRole('button',{name:'Wird gespeichert …',exact:true})).toBeVisible();
 state.scopeMode='transport';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect(retry(page)).toBeVisible();
 await expect(form(page)).toHaveCount(0);await expect(restore(page)).toHaveCount(0);
 await recoverNormalAccessWithoutDraft(page,state);
 // A newer form is deliberate, not an automatic replay of the sent payload.
 await openDraft(page,nextTitle);
 const oldResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/rest/v1/tasks'&&r.request().method()==='POST');
 state.heldInsert.release();await (await oldResponse).finished();
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await expect(form(page)).toBeVisible();await expect(title(page)).toHaveValue(nextTitle);
 await expect(restore(page)).toHaveCount(0);
 expect(inserts(state)).toHaveLength(1);expect(state.tasks).toHaveLength(1);
 expect(state.tasks[0].title).toBe(oldTitle);
});

test('independent: mobile suspension hides protected UI and keyboard restore preserves every draft field without writing',async({page},info)=>{
 await page.setViewportSize({width:390,height:844});
 const state=await backend(page);await page.goto('/tests/workspace.html?start=tasks');await openDraft(page);
 const d=form(page);
 await d.getByLabel('Beschreibung',{exact:true}).fill('Nur synthetisch: mobiler RAM-Entwurf');
 await d.getByRole('combobox',{name:'Verantwortliche Person',exact:true}).selectOption(sharedIds.colleague);
 await d.getByLabel('Fälligkeitsdatum',{exact:true}).fill('2026-12-20');
 await d.getByRole('combobox',{name:'Priorität',exact:true}).selectOption('high');
 await d.getByRole('combobox',{name:'Wiederholung',exact:true}).selectOption('month');
 // An incomplete local value must survive without turning into the default 1.
 await d.getByLabel('Abstand der Wiederholung',{exact:true}).fill('');
 const fields=async dialog=>({
  title:await dialog.locator('[name=title]').inputValue(),
  description:await dialog.locator('[name=description]').inputValue(),
  studio_id:await dialog.locator('[name=studio_id]').inputValue(),
  assignee_id:await dialog.locator('[name=assignee_id]').inputValue(),
  due_date:await dialog.locator('[name=due_date]').inputValue(),
  priority:await dialog.locator('[name=priority]').inputValue(),
  repeat_unit:await dialog.locator('[name=repeat_unit]').inputValue(),
  repeat_every:await dialog.locator('[name=repeat_every]').inputValue(),
 });
 const before=await fields(d);expect(before.assignee_id).toBe(sharedIds.colleague);expect(before.repeat_every).toBe('');
 await suspend(page,state);
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await expect(page.getByRole('heading',{name:/^Hallo,/})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:info.outputPath('mobile-paused.png'),fullPage:true});
 const explanation=page.getByRole('heading',{name:'Deine Freigaben müssen geprüft werden.',exact:true});
 await expect(explanation).toBeFocused();
 await page.keyboard.press('Tab');await expect(restore(page)).toBeFocused();
 state.scopeMode='allow';
 const requestStart=state.requests.length;await page.keyboard.press('Enter');
 await expect(form(page)).toBeVisible();
 await expect(title(page)).toHaveValue(before.title);
 expect(await fields(form(page))).toEqual(before);
 expect(await form(page).evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:info.outputPath('mobile-restored.png'),fullPage:true});
 const requests=state.requests.slice(requestStart);
 expect(requests.some(r=>r.path==='/rest/v1/rpc/team_access_context')).toBe(true);
 expect(requests.some(r=>r.path==='/rest/v1/profiles'&&r.query.id===`eq.${sharedIds.user}`)).toBe(true);
 for(const path of ['/rest/v1/studios','/rest/v1/profiles','/rest/v1/studio_memberships'])expect(requests.some(r=>r.path===path)).toBe(true);
 expect(inserts(state)).toHaveLength(0);
});
