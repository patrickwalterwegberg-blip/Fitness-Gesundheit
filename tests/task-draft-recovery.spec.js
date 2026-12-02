import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {sharedBackend,sharedIds} from './shared-backend.js';
import catalog from '../src/function-catalog.json' with {type:'json'};
const observations=new WeakMap();
const pages=['tasks','learning','chat'];
const profile={id:sharedIds.user,full_name:'Testkonto Entwurf',role:'admin',active:true};
async function setup(page,{scope='ok',ownerHarness=false}={}){
 const testOrigin=new URL(test.info().project.use.baseURL).origin;
 await page.context().route('**/*',r=>new URL(r.request().url()).origin===testOrigin?r.continue():r.abort('blockedbyclient'));
 await page.context().routeWebSocket('**/*',ws=>ws.close());
 await sharedBackend(page,{pages});
 const state={scope,profile:{...profile},sites:[{id:sharedIds.studio,name:'Teststudio A'},{id:sharedIds.otherStudio,name:'Teststudio B'}],memberships:[{user_id:sharedIds.user,studio_id:sharedIds.studio},{user_id:sharedIds.colleague,studio_id:sharedIds.studio}],caps:catalog.map(c=>c.key),calls:[],errors:[],hold:null,pending:[],taskRead:'ok',write:'ok'};observations.set(page,state);
 page.on('pageerror',e=>state.errors.push(e.message));
 page.on('request',req=>{if(req.url().startsWith('https://teamhub-test.supabase.co/')){const u=new URL(req.url());state.calls.push({name:u.pathname.split('/').at(-1),method:req.method(),query:Object.fromEntries(u.searchParams),body:req.postData()?req.postDataJSON():null});}});
 await page.route('https://teamhub-test.supabase.co/**',async route=>{
  const req=route.request(),u=new URL(req.url()),name=u.pathname.split('/').at(-1),ownProfile=name==='profiles'&&u.searchParams.has('id');
  const kind=ownProfile?'ownProfile':name==='profiles'?'people':name==='studios'?'sites':name==='tasks'&&u.searchParams.has('id')?'detailTask':name;
  let response;
  if(name==='team_access_context')response=state.scope==='invalid'?{json:{version:13,pages:'bad',capabilities:[],can_design:false}}:state.scope==='missing'?{status:404,json:{code:'PGRST202'}}:state.scope==='transport'?{abort:true}:state.scope==='503'||state.scope==='500'?{status:Number(state.scope),json:{message:'Synthetic temporary failure'}}:state.scope==='401'||state.scope==='403'||state.scope==='42501'?{status:state.scope==='401'?401:403,json:{code:state.scope==='42501'?'42501':'auth_denied'}}:{json:{version:state.scope==='v7'?7:13,pages,capabilities:state.scope==='v7'?[]:[...state.caps],can_design:false}};
  else if(ownProfile)response={json:[{...state.profile}]};
  else if(name==='studios')response={json:[...state.sites]};
  else if(name==='studio_memberships')response={json:[...state.memberships]};
  else if(name==='team_notification_inbox')response={json:state.notification?{items:[{id:1,kind:'task',target_id:sharedIds.otherStudio,title:'Test-Aufgabenmeldung',body:'Nur synthetisch',occurred_at:'2026-12-01T10:00:00Z',read_at:null}],total:1,unread:1}:{items:[],total:0,unread:0}};
  else if(name==='team_chat_inbox')response={json:{channels:state.chat?[{id:sharedIds.studio,title:'Testkanal',kind:'all',active:true,revision:1,studio_ids:[],unread:1}]:[],unread:state.chat?1:0}};
  else if(name==='team_chat_history'&&state.chat)response={json:{messages:[{id:1,channel_id:sharedIds.studio,sender_id:sharedIds.colleague,sender_name:'Testkollege',body:'Nur synthetische Chatnachricht',created_at:'2026-12-01T10:00:00Z'}],has_more:false}};
  else if(name==='mark_team_chat_read'&&state.chat)response={json:null};
  else if(name==='tasks'&&u.searchParams.has('id'))response={json:{id:sharedIds.otherStudio,title:'Altes Detailziel',status:'open',due_date:'2026-12-20',studio_id:sharedIds.studio,assignee_id:sharedIds.user,private:false}};
  else if(name==='tasks'&&req.method()==='POST')response=state.write==='503'?{status:503,json:{message:'Unconfirmed write'}}:{json:{id:'00000000-0000-4000-8000-000000000099'}};
  else if(name==='tasks'&&state.taskRead==='503')response={status:503,json:{message:'Synthetic task read failure'}};
  if(state.hold===kind){state.hold=null;response=await new Promise(resolve=>state.pending.push({kind,original:response,release:value=>resolve(value||response)}));}
  if(response){if(response.abort)return route.abort('internetdisconnected');return route.fulfill(response);}
  return route.fallback();
 });
 await page.goto(ownerHarness?'/tests/task-draft-owner.html':'/tests/workspace.html');
 if(scope==='v7')await expect(page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true})).toBeEnabled();
 if(scope==='ok')await expect(page.getByRole('button',{name:'Private Aufgabe erstellen',exact:true})).toBeEnabled();
 return state;
}
const button=kind=>kind==='private'?'Private Aufgabe erstellen':'Teamaufgabe erstellen';
async function draft(page,kind='team'){
 await page.getByRole('button',{name:button(kind),exact:true}).click();const d=page.getByRole('dialog',{name:button(kind),exact:true});await expect(d).toBeVisible();
 await d.locator('[name=title]').fill('Mein nicht gesendeter Entwurf');await d.locator('[name=description]').fill('Eigene Beschreibung');await d.locator('[name=due_date]').fill('2026-12-20');await d.locator('[name=priority]').selectOption('high');await d.getByRole('combobox',{name:'Wiederholung',exact:true}).selectOption('month');await d.locator('[name=repeat_every]').fill('3');return d;
}
async function fields(d){return d.locator('form').evaluate(f=>Object.fromEntries([...f.querySelectorAll('input,textarea,select')].filter(e=>e.name).map(e=>[e.name,e.value])));}
const paused=page=>page.getByRole('button',{name:'Freigaben prüfen und Entwurf wieder öffnen',exact:true});
async function fail(page,s,mode='503'){s.scope=mode;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(paused(page)).toBeVisible();await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.getByRole('button',{name:/Benachrichtigungen:/})).toHaveCount(0);await expect(page.getByRole('heading',{name:/Hallo,/})).toHaveCount(0);}
async function restore(page,s,kind='team'){s.scope='ok';await paused(page).click();const d=page.getByRole('dialog',{name:button(kind),exact:true});await expect(d).toBeVisible();return d;}
for(const kind of ['team','private'])for(const mode of ['transport','503','500'])test(`${kind} fields survive ${mode} only through explicit fresh restore`,async({page})=>{
 const s=await setup(page),d=await draft(page,kind),before=await fields(d);await fail(page,s,mode);const restored=await restore(page,s,kind);expect(await fields(restored)).toEqual(before);expect(s.calls.filter(c=>c.name==='tasks'&&c.method==='POST')).toEqual([]);
});
test('blank raw inputs survive and validation without a write keeps recovery eligible',async({page})=>{
 const s=await setup(page),d=await draft(page);await d.locator('[name=title]').fill('   ');await d.getByRole('button',{name:'Teamaufgabe speichern',exact:true}).click();await expect(d.getByRole('alert')).toContainText('Aufgabentitel');await d.locator('[name=due_date]').fill('');await d.locator('[name=repeat_every]').fill('');const before=await fields(d);await fail(page,s);expect(await fields(await restore(page,s))).toEqual(before);expect(s.calls.filter(c=>c.name==='tasks'&&c.method==='POST')).toEqual([]);
});
test('a successful identical heartbeat preserves the same form node and subsequent recovery slot',async({page})=>{
 await page.clock.install();const s=await setup(page),d=await draft(page),before=await fields(d);await d.evaluate(el=>window.__originalForm=el);const response=page.waitForResponse(r=>r.url().endsWith('/rpc/team_access_context'));await page.clock.runFor(30000);await(await response).finished();await expect(d).toBeVisible();expect(await d.evaluate(el=>el===window.__originalForm)).toBe(true);expect(await fields(d)).toEqual(before);await fail(page,s,'transport');expect(await fields(await restore(page,s))).toEqual(before);
});
for(const mode of ['401','403','42501'])test(`${mode} clears the slot and never offers it again`,async({page})=>{
 const s=await setup(page);await draft(page);s.scope=mode;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('alert')).toContainText('Zugriff hat sich geändert');await expect(paused(page)).toHaveCount(0);s.scope='ok';await page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true}).click();await expect(page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true}).click();await expect(page.getByRole('dialog').locator('[name=title]')).toHaveValue('');
});
for(const change of ['inactive','role','function','studio','person','membership'])test(`fresh ${change} loss discards instead of changing a restored selection`,async({page})=>{
 const s=await setup(page),d=await draft(page);if(change==='person'||change==='membership')await d.getByRole('combobox',{name:'Verantwortliche Person',exact:true}).selectOption(sharedIds.colleague);
 if(change==='inactive')s.profile.active=false;
 if(change==='role')s.profile.role='employee';
 if(change==='function')s.caps=s.caps.filter(c=>c!=='tasks.create');
 if(change==='studio')s.sites=s.sites.slice(1);
 if(change==='membership')s.memberships=s.memberships.filter(m=>m.user_id!==sharedIds.colleague);
 if(change==='person')await page.route('https://teamhub-test.supabase.co/rest/v1/profiles?*',r=>new URL(r.request().url()).searchParams.has('active')?r.fulfill({json:[s.profile]}):r.fallback());
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 if(change==='inactive')await expect(page.getByRole('alert')).toContainText('Zugriff hat sich geändert');
 else {await expect(page.getByRole('status').filter({hasText:'Aufgabenentwurf wurde verworfen'})).toBeVisible();await expect(page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Aufgaben',exact:true})).toBeVisible();}
 await expect(paused(page)).toHaveCount(0);await expect(page.getByRole('dialog')).toHaveCount(0);
 if(change==='function')await expect(page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true})).toHaveCount(0);
});
for(const mode of ['missing','invalid'])test(`${mode} scope cannot authorize restore but does not erase the paused fields`,async({page})=>{const s=await setup(page),d=await draft(page),before=await fields(d);await fail(page,s);s.scope=mode;await paused(page).click();await expect(paused(page)).toBeEnabled();await expect(page.getByRole('dialog')).toHaveCount(0);expect(await fields(await restore(page,s))).toEqual(before);});
test('initial unknown access never exposes protected shell or a recovery slot',async({page})=>{await setup(page,{scope:'503'});await expect(page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true})).toBeVisible();await expect(paused(page)).toHaveCount(0);await expect(page.getByRole('button',{name:/Benachrichtigungen:/})).toHaveCount(0);await expect(page.getByRole('heading',{name:/Hallo,/})).toHaveCount(0);});
test('a parallel profile denial outranks an earlier restore 503',async({page})=>{
 const s=await setup(page);await draft(page);await fail(page,s);s.hold='ownProfile';s.scope='503';await paused(page).click();await expect.poll(()=>s.pending.length).toBe(1);await expect(paused(page)).toBeEnabled();s.pending[0].release({status:403,json:{code:'42501'}});await expect(page.getByRole('alert')).toContainText('Zugriff hat sich geändert');await expect(paused(page)).toHaveCount(0);
});
test('newer applied scope denial invalidates an older allowed restore bundle',async({page})=>{
 const s=await setup(page);await draft(page);await fail(page,s);s.scope='ok';s.hold='sites';await paused(page).click();await expect.poll(()=>s.pending.length).toBe(1);s.scope='42501';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('alert')).toContainText('Zugriff hat sich geändert');s.pending[0].release(s.pending[0].original);await expect(paused(page)).toHaveCount(0);await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('a newer studio loss blocks the older allowed studio snapshot',async({page})=>{
 const s=await setup(page);await draft(page);await fail(page,s);s.scope='ok';s.hold='sites';await paused(page).click();await expect.poll(()=>s.pending.length).toBe(1);s.sites=s.sites.slice(1);await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Aufgaben',exact:true})).toBeVisible();await expect(page.getByRole('status').filter({hasText:'Aufgabenentwurf wurde verworfen'})).toBeVisible();s.pending[0].release(s.pending[0].original);await expect(paused(page)).toHaveCount(0);await expect(page.getByRole('dialog')).toHaveCount(0);
});
for(const action of ['close','escape','navigate'])test(`deliberate ${action} ends recovery ownership`,async({page})=>{
 const s=await setup(page),d=await draft(page);if(action==='close')await d.getByRole('button',{name:'Fenster schließen',exact:true}).click();else if(action==='escape')await page.keyboard.press('Escape');else {await d.getByRole('button',{name:'Fenster schließen',exact:true}).click();await page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Lernhub',exact:true}).click();}
 s.scope='503';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true})).toBeVisible();await expect(paused(page)).toHaveCount(0);
});
test('discarded paused fields cannot reappear in a new form',async({page})=>{const s=await setup(page);await draft(page);await fail(page,s);s.scope='ok';await page.getByRole('button',{name:'Entwurf verwerfen',exact:true}).click();await expect(page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true}).click();await expect(page.getByRole('dialog').locator('[name=title]')).toHaveValue('');});
test('first real insert permanently consumes recovery even if its response is uncertain',async({page})=>{
 const s=await setup(page),d=await draft(page);s.write='503';await d.getByRole('button',{name:'Teamaufgabe speichern',exact:true}).click();await expect(d.getByRole('alert')).toBeVisible();await expect(d.getByRole('status')).toContainText('könnte bereits angelegt');s.scope='503';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true})).toBeVisible();await expect(paused(page)).toHaveCount(0);expect(s.calls.filter(c=>c.name==='tasks'&&c.method==='POST')).toHaveLength(1);
});
test('late successful insert cannot close a newer form after access is checked again',async({page})=>{
 const s=await setup(page),d=await draft(page);s.hold='tasks';await d.getByRole('button',{name:'Teamaufgabe speichern',exact:true}).click();await expect.poll(()=>s.pending.length).toBe(1);s.scope='503';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true})).toBeVisible();s.scope='ok';await page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true}).click();await expect(page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true}).click();await page.getByRole('dialog').locator('[name=title]').fill('Neuer Entwurf nach Prüfung');s.pending[0].release(s.pending[0].original);await expect(page.getByRole('dialog').locator('[name=title]')).toHaveValue('Neuer Entwurf nach Prüfung');await expect(page.getByRole('dialog').getByRole('button',{name:'Teamaufgabe speichern',exact:true})).toBeEnabled();expect(s.calls.filter(c=>c.name==='tasks'&&c.method==='POST')).toHaveLength(1);
});
test('paused mobile view has no protected modal and can restore by keyboard',async({page})=>{await page.setViewportSize({width:360,height:800});const s=await setup(page),d=await draft(page);const before=await fields(d);await fail(page,s);await expect(page.getByRole('navigation',{name:'Teambereiche'})).toHaveCount(0);s.scope='ok';await paused(page).focus();await page.keyboard.press('Enter');await expect(page.getByRole('dialog')).toBeVisible();expect(await fields(page.getByRole('dialog'))).toEqual(before);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);});
for(const modal of ['bell','profile','layout'])test(`additional: a suspended ${modal} dialog actually leaves the top layer`,async({page})=>{
 const s=await setup(page);await page.getByRole('button',{name:modal==='bell'?/Benachrichtigungen:/:modal==='profile'?'Mein Mitarbeiterprofil öffnen':'Menü anordnen',exact:modal!=='bell'}).click();await expect(page.getByRole('dialog')).toBeVisible();s.scope='503';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true})).toBeVisible();await expect(page.getByRole('dialog')).toHaveCount(0);expect(await page.evaluate(()=>document.querySelectorAll('dialog[open]').length)).toBe(0);
});
test('additional: logout while paused consumes the previous user draft',async({page})=>{
 const s=await setup(page);await draft(page);await fail(page,s);await page.getByRole('button',{name:'Abmelden',exact:true}).click();await expect(page.getByRole('heading',{name:'Willkommen im Team.',exact:true})).toBeVisible();await expect(paused(page)).toHaveCount(0);await expect(page.getByText('Mein nicht gesendeter Entwurf',{exact:true})).toHaveCount(0);
});
test('additional: user switch during restore cannot publish the older bundle',async({page})=>{
 const s=await setup(page);await draft(page);await fail(page,s);s.scope='ok';s.hold='sites';await paused(page).click();await expect.poll(()=>s.pending.length).toBe(1);const next='00000000-0000-4000-8000-000000000022';s.profile={...profile,id:next,full_name:'Neues Testkonto'};
 await page.evaluate(userId=>{const key='sb-teamhub-test-auth-token',old=JSON.parse(localStorage.getItem(key)),session={...old,user:{...old.user,id:userId,email:'next@example.org'}};localStorage.setItem(key,JSON.stringify(session));const ch=new BroadcastChannel(key);ch.postMessage({event:'SIGNED_IN',session});ch.close();},next);
 await expect(page.getByRole('heading',{name:'Hallo, Neues.',exact:true})).toBeVisible();s.pending[0].release(s.pending[0].original);await expect(paused(page)).toHaveCount(0);await expect(page.getByRole('dialog')).toHaveCount(0);await page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true}).click();await expect(page.getByRole('dialog').locator('[name=title]')).toHaveValue('');
});
test('additional: same user on a different backend cannot inherit the paused draft',async({page})=>{
 const s=await setup(page,{ownerHarness:true});await draft(page);await fail(page,s);s.scope='ok';
 await page.route('https://teamhub-other-test.supabase.co/**',r=>{const u=new URL(r.request().url()),name=u.pathname.split('/').at(-1);let json=[];if(name==='profiles')json=u.searchParams.has('id')?[profile]:[profile];if(name==='studios')json=s.sites;if(name==='studio_memberships')json=s.memberships;if(name==='team_access_context')json={version:13,pages,capabilities:s.caps,can_design:false};if(name==='team_notification_inbox')json={items:[],total:0,unread:0};if(name==='team_chat_inbox')json={channels:[],unread:0};return r.fulfill({json,headers:{'content-range':'*/0'}});});
 await page.evaluate(()=>{localStorage.setItem('sb-teamhub-other-test-auth-token',localStorage.getItem('sb-teamhub-test-auth-token'));window.dispatchEvent(new CustomEvent('draft-test-backend',{detail:'https://teamhub-other-test.supabase.co'}));});
 await expect(page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true})).toBeEnabled();await expect(paused(page)).toHaveCount(0);await page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true}).click();await expect(page.getByRole('dialog').locator('[name=title]')).toHaveValue('');
});
test('additional: suspended chat stops autolesen after the visible access gate',async({page})=>{
 await page.clock.install();const s=await setup(page);s.chat=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Chat',exact:true}).click();await page.getByRole('navigation',{name:'Chatkanäle'}).getByRole('button',{name:/Testkanal/}).click();await expect(page.getByText('Nur synthetische Chatnachricht',{exact:true})).toBeVisible();await expect.poll(()=>s.calls.filter(c=>c.name==='mark_team_chat_read').length).toBeGreaterThan(0);s.scope='503';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true})).toBeVisible();await expect(page.getByRole('region',{name:'Chatverlauf'})).toHaveCount(0);const afterGate=s.calls.length;await page.clock.runFor(31000);expect(s.calls.slice(afterGate).filter(c=>c.name==='mark_team_chat_read')).toEqual([]);
});
test('additional: prepared notification target cannot commit after suspension and fresh retry',async({page})=>{
 const s=await setup(page);s.notification=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await page.getByRole('button',{name:'Benachrichtigungen: 1 ungelesen',exact:true}).click();s.hold='detailTask';await page.getByRole('dialog',{name:'Benachrichtigungen',exact:true}).getByRole('button',{name:'Aufgabe öffnen',exact:true}).click();await expect.poll(()=>s.pending.length).toBe(1);s.scope='503';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true})).toBeVisible();s.scope='ok';await page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true}).click();await expect(page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true})).toBeEnabled();s.pending[0].release(s.pending[0].original);await expect(page.getByRole('heading',{name:'Altes Detailziel',exact:true})).toHaveCount(0);expect(s.calls.filter(c=>c.name==='mark_team_notifications_read')).toEqual([]);
});
for(const legacy of ['v7','missing'])test(`additional: no-draft retry can return to the previously supported ${legacy} setup`,async({page})=>{
 const s=await setup(page,{scope:legacy});await expect(page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true})).toBeEnabled();s.scope='503';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true})).toBeVisible();s.scope=legacy;await page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true}).click();await expect(page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Aufgaben',exact:true})).toBeVisible();await page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Aufgaben',exact:true}).click();await expect(page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true})).toBeEnabled();await expect(paused(page)).toHaveCount(0);
});
test('additional: discarding a strict paused draft permits normal legacy return but never draft restoration',async({page})=>{
 const s=await setup(page);await draft(page);await fail(page,s);s.scope='missing';await paused(page).click();await expect(paused(page)).toBeEnabled();await page.getByRole('button',{name:'Entwurf verwerfen',exact:true}).click();await page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Aufgaben',exact:true}).click();await expect(page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true}).click();await expect(page.getByRole('dialog').locator('[name=title]')).toHaveValue('');
});
test('additional: an inactive profile after a parallel 503 cannot leave a restorable slot',async({page})=>{
 const s=await setup(page);await draft(page);await fail(page,s);s.scope='503';s.hold='ownProfile';await paused(page).click();await expect.poll(()=>s.pending.length).toBe(1);await expect(paused(page)).toBeEnabled();s.pending[0].release({json:[{...profile,active:false}]});await expect(page.getByRole('alert')).toContainText('Zugriff hat sich geändert');await expect(paused(page)).toHaveCount(0);
});
test('additional: malformed fresh profile never authorizes or exposes its name',async({page})=>{
 const s=await setup(page),d=await draft(page),before=await fields(d);await fail(page,s);s.profile.full_name={bad:'shape'};s.scope='ok';await paused(page).click();await expect(paused(page)).toBeEnabled();await expect(page.getByRole('heading',{name:/Hallo,/})).toHaveCount(0);s.profile.full_name=profile.full_name;expect(await fields(await restore(page,s))).toEqual(before);
});
test('additional: a newer same-source 503 cannot hide an overlapping explicit denial',async({page})=>{
 const s=await setup(page);await draft(page);await fail(page,s);s.scope='401';s.hold='team_access_context';await paused(page).click();await expect.poll(()=>s.pending.length).toBe(1);s.scope='503';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(paused(page)).toBeEnabled();s.pending[0].release(s.pending[0].original);await expect(page.getByRole('alert')).toContainText('Zugriff hat sich geändert');await expect(paused(page)).toHaveCount(0);
});
test('final extra: effective colleague selection is restored without falling back to the first person',async({page})=>{
 const s=await setup(page),d=await draft(page);await d.getByRole('combobox',{name:'Verantwortliche Person',exact:true}).selectOption(sharedIds.colleague);const before=await fields(d);await fail(page,s);expect(await fields(await restore(page,s))).toEqual(before);
});
test('final extra: another allowed studio is restored without being reset to the first studio',async({page})=>{
 const s=await setup(page),d=await draft(page);await d.getByRole('combobox',{name:'Studio der Teamaufgabe',exact:true}).selectOption(sharedIds.otherStudio);const before=await fields(d);await fail(page,s);expect(await fields(await restore(page,s))).toEqual(before);
});
test('final extra: task-list 503 preserves the active new form while access remains confirmed',async({page})=>{
 const s=await setup(page),d=await draft(page),before=await fields(d);s.taskRead='503';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(d.getByRole('alert')).toContainText('Deine Aufgaben konnten nicht geladen werden',{timeout:15000});expect(await fields(d)).toEqual(before);await expect(paused(page)).toHaveCount(0);
});
test('correction: strict to 404 without a draft cannot give the next legacy form cached recovery rights',async({page})=>{
 const s=await setup(page);s.scope='missing';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Meine Übersicht',exact:true})).toBeVisible();await page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Aufgaben',exact:true}).click();await page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true}).click();await page.getByRole('dialog').locator('[name=title]').fill('Legacy ohne Recoveryautorität');s.scope='503';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true})).toBeVisible();await expect(paused(page)).toHaveCount(0);
});
test('correction: resource task-list 42501 leaves confirmed access and new draft local with its own retry',async({page})=>{
 const s=await setup(page),d=await draft(page),before=await fields(d);await page.route('https://teamhub-test.supabase.co/rest/v1/tasks?*',r=>r.fulfill({status:403,json:{code:'42501'}}));await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(d.getByRole('alert')).toContainText('darfst diese Aufgaben');expect(await fields(d)).toEqual(before);await expect(paused(page)).toHaveCount(0);await expect(page.getByRole('button',{name:/Benachrichtigungen:/})).toBeVisible();
});
test.afterEach(async({page},info)=>{const s=observations.get(page);if(!s)return;expect(s.errors).toEqual([]);const writes=s.calls.filter(c=>c.method!=='GET'&&!['team_access_context','team_chat_inbox','team_notification_inbox','my_team_dashboard','team_home_data'].includes(c.name));if(!info.title.includes('insert')&&!info.title.includes('logout')&&!info.title.includes('chat stops'))expect(writes).toEqual([]);await writeFile(info.outputPath('observations.json'),JSON.stringify(s,(_,value)=>typeof value==='function'?undefined:value,2));});
