import {test,expect} from '@playwright/test';
import {captureRequestCompletion,finishCapturedRequest} from './request-completion.js';
import {writeFile} from 'node:fs/promises';
import {sharedBackend,sharedIds} from './shared-backend';
import catalog from '../src/function-catalog.json' with {type:'json'};
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const target=id(86001),other=id(86002);
const backends=new WeakMap();
async function backend(page,{role='employee',missing=false,archived=false}={}){
 await sharedBackend(page,{role});
 const state={role,missing,failLookup:false,failRead:false,lookupGate:null,readGate:null,read:false,readResults:[],lookupCompleted:0,inboxRequests:0,userId:sharedIds.user,calls:[],failedRequests:[],pages:['dashboard','tasks','calendar','learning','knowledge','chat','feedback'],capabilities:catalog.filter(c=>role==='admin'||c.roles.includes(role)).map(c=>c.key),rooms:[{id:target,title:'Austausch Empfang',kind:'cross',studio_ids:[sharedIds.studio,sharedIds.otherStudio],active:!archived,revision:1,unread:0},{id:other,title:'Studio Dörpen',kind:'studio',studio_ids:[sharedIds.studio],active:true,revision:1,unread:0}],messages:[]};
 backends.set(page,state);
 page.on('requestfailed',request=>{if(request.url().startsWith('https://teamhub-test.supabase.co/'))state.failedRequests.push({name:new URL(request.url()).pathname.split('/').at(-1),error:request.failure()?.errorText});});
 // Record every mocked-service request, including calls delegated to the base fixture.
 page.on('request',request=>{if(!request.url().startsWith('https://teamhub-test.supabase.co/'))return;const url=new URL(request.url());state.calls.push({name:url.pathname.split('/').at(-1),path:url.pathname,method:request.method(),body:request.postData()?request.postDataJSON():null,query:Object.fromEntries(url.searchParams)});});
 await page.route('https://teamhub-test.supabase.co/rest/v1/profiles*',route=>{
  const url=new URL(route.request().url());
  if(url.searchParams.get('id')===`eq.${state.userId}`&&state.userId!==sharedIds.user)return route.fulfill({json:[{id:state.userId,full_name:'Neue Person',role:'employee',active:true}]});
  return route.fallback();
 });
 await page.route('https://teamhub-test.supabase.co/rest/v1/rpc/**',async route=>{
  const request=route.request(),name=new URL(request.url()).pathname.split('/').at(-1),body=request.postDataJSON();
  const send=(json,status=200)=>route.fulfill({status,json});
  if(name==='team_access_context')return send({version:12,pages:state.pages,capabilities:state.capabilities,can_design:state.role==='admin'});
  if(name==='team_notification_inbox'&&state.userId!==sharedIds.user)return send({items:[],total:0,unread:0});
  if(name==='team_notification_inbox')return send({items:[{id:1,kind:'chat',channel_id:target,title:'Neue Chatnachricht',body:'Austausch Empfang',occurred_at:'2026-11-30T12:00:00Z',read_at:state.read?'2026-11-30T13:00:00Z':null}],total:1,unread:state.read?0:1});
  if(name==='mark_team_notifications_read'){if(state.readGate)await state.readGate;if(state.failRead){state.readResults.push({status:403,body:{code:'42501'},updated:false});return send({code:'42501'},403);}const visible=!state.missing&&state.pages.includes('chat')&&state.userId===sharedIds.user;if(visible)state.read=true;state.readResults.push({status:200,body:null,updated:visible});return send(null);} // SQL010 returns void even when no visible source row was updated.
  if(name==='team_chat_inbox'){
   const requestIndex=++state.inboxRequests;
   const channels=structuredClone(state.rooms.filter(c=>(!state.missing||c.id!==target)&&(c.active||state.role==='admin')));
   if(state.lookupGate)await (typeof state.lookupGate==='function'?state.lookupGate(requestIndex):state.lookupGate);
   if(state.failLookup==='network')return route.abort('failed');
   if(state.failLookup==='denied'||!state.pages.includes('chat'))return send({code:'42501'},403);
   if(state.failLookup==='server')return send({message:'Temporary failure'},503);
   if(state.failLookup==='missingExtension')return send({code:'PGRST202'},404);
   state.lookupCompleted++;return send({channels,unread:channels.reduce((sum,c)=>sum+c.unread,0)});
  }
  if(name==='team_chat_history'){
   const channel=state.rooms.find(c=>c.id===body.p_channel&&(!state.missing||c.id!==target)&&(c.active||state.role==='admin'));
   if(!channel||!state.pages.includes('chat'))return send({code:'42501'},403);
   return send({messages:state.messages.filter(m=>m.channel_id===body.p_channel),has_more:false});
  }
  if(name==='mark_team_chat_read')return send(null);
  if(name==='send_team_chat'||name==='admin_chat_channel')return send({message:'Unexpected write in read-only notification test'},500);
  return route.fallback();
 });return state;
}
async function bell(page){await page.getByRole('button',{name:/^Benachrichtigungen: \d+ ungelesen$/}).click();return page.getByRole('dialog',{name:'Benachrichtigungen',exact:true});}
async function openTarget(page){const dialog=await bell(page);await dialog.getByRole('button',{name:'Chat öffnen',exact:true}).click();return dialog;}
const heading=(page,title='Austausch Empfang')=>page.getByRole('region',{name:'Chatverlauf'}).getByRole('heading',{name:title,exact:true});
const channel=(page,title)=>page.getByRole('navigation',{name:'Chatkanäle'}).getByRole('button',{name:new RegExp(title)});
function noContentWrites(state){expect(state.calls.filter(c=>c.name==='send_team_chat'||c.name==='admin_chat_channel')).toEqual([]);}
test.beforeEach(async({page})=>{await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));});
test.afterEach(async({page},info)=>{const state=backends.get(page);if(state){const path=info.outputPath('chat-service-requests.json');await writeFile(path,JSON.stringify({requests:state.calls,failedRequests:state.failedRequests,readResults:state.readResults},null,2));await info.attach('chat-service-requests',{path,contentType:'application/json'});}});
test('missing chat channel stays unread in the bell without changing area',async({page})=>{
 const state=await backend(page,{missing:true});await page.goto('/tests/workspace.html');const dialog=await openTarget(page);
 await expect(dialog.getByRole('alert')).toContainText('Chatkanal ist nicht mehr verfügbar');await expect(page.getByRole('heading',{name:'Teamchat',exact:true})).toHaveCount(0);expect(state.read).toBe(false);expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(0);noContentWrites(state);
});
test('the same read chat notification reopens A after a manual channel B choice and keeps both drafts',async({page})=>{
 const state=await backend(page);await page.goto('/tests/workspace.html');await openTarget(page);await expect(heading(page)).toBeVisible();await page.getByLabel('Deine Nachricht an Austausch Empfang').fill('Entwurf für Kanal A');await channel(page,'Studio Dörpen').click();await expect(heading(page,'Studio Dörpen')).toBeVisible();await page.getByLabel('Deine Nachricht an Studio Dörpen').fill('Entwurf für Kanal B');await openTarget(page);await expect(heading(page)).toBeVisible();await expect(page.getByLabel('Deine Nachricht an Austausch Empfang')).toHaveValue('Entwurf für Kanal A');await channel(page,'Studio Dörpen').click();await expect(page.getByLabel('Deine Nachricht an Studio Dörpen')).toHaveValue('Entwurf für Kanal B');await page.getByRole('button',{name:'Chat aktualisieren',exact:true}).click();await expect(heading(page,'Studio Dörpen')).toBeVisible();await expect(page.getByLabel('Deine Nachricht an Studio Dörpen')).toHaveValue('Entwurf für Kanal B');expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(1);noContentWrites(state);
});

test('a chat notification checks its exact accessible channel before confirming read',async({page})=>{
 const state=await backend(page);await page.goto('/tests/workspace.html');await expect.poll(()=>state.lookupCompleted).toBeGreaterThan(0);const before=state.calls.length;await openTarget(page);await expect(heading(page)).toBeVisible();await expect(page.getByRole('alert')).toHaveCount(0);
 const names=state.calls.slice(before).map(c=>c.name);expect(names.indexOf('team_chat_inbox')).toBeGreaterThanOrEqual(0);expect(names.indexOf('team_chat_inbox')).toBeLessThan(names.indexOf('mark_team_notifications_read'));expect(state.read).toBe(true);noContentWrites(state);
});
for(const failure of ['denied','network','server','read'])test(`chat ${failure} failure keeps the bell unread and allows an explicit retry`,async({page})=>{
 const state=await backend(page);await page.goto('/tests/workspace.html');await expect.poll(()=>state.lookupCompleted).toBeGreaterThan(0);
 if(failure==='read')state.failRead=true;else state.failLookup=failure;
 const before=state.calls.length,dialog=await openTarget(page);await expect(dialog.getByRole('alert')).toContainText(failure==='denied'||failure==='read'?'Freigabe':'nicht bestätigt');await expect(page.getByRole('heading',{name:'Teamchat',exact:true})).toHaveCount(0);expect(state.read).toBe(false);
 expect(state.calls.slice(before).filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(failure==='read'?1:0);
 state.failLookup=false;state.failRead=false;await dialog.getByRole('button',{name:'Chat öffnen',exact:true}).click();await expect(heading(page)).toBeVisible();await expect(page.getByRole('alert')).toHaveCount(0);expect(state.read).toBe(true);noContentWrites(state);
});
test('a missing chat target can be retried once it becomes accessible',async({page})=>{
 const state=await backend(page,{missing:true});await page.goto('/tests/workspace.html');const dialog=await openTarget(page);await expect(dialog.getByRole('alert')).toContainText('Chatkanal ist nicht mehr verfügbar');state.missing=false;await dialog.getByRole('button',{name:'Chat öffnen',exact:true}).click();await expect(heading(page)).toBeVisible();expect(state.read).toBe(true);noContentWrites(state);
});
test('a newly accessible channel replaces the old inbox cache without losing another channel draft',async({page})=>{
 const state=await backend(page,{missing:true});state.messages=[{id:7,channel_id:other,sender_id:sharedIds.colleague,sender_name:'Mitarbeiter Beispiel',body:'Verlauf B ist geladen',created_at:'2026-11-29T12:00:00Z'}];await page.goto('/tests/workspace.html?start=chat');await channel(page,'Studio Dörpen').click();
 // Establish a settled composer and an entered draft before testing navigation.
 await expect(page.getByText('Verlauf B ist geladen',{exact:true})).toBeVisible();const draft=page.getByLabel('Deine Nachricht an Studio Dörpen');await draft.fill('Bestehender Entwurf B');await expect(draft).toHaveValue('Bestehender Entwurf B');state.missing=false;await openTarget(page);await expect(heading(page)).toBeVisible();await expect(channel(page,'Austausch Empfang')).toHaveAttribute('aria-pressed','true');await channel(page,'Studio Dörpen').click();await expect(page.getByLabel('Deine Nachricht an Studio Dörpen')).toHaveValue('Bestehender Entwurf B');noContentWrites(state);
});
test('an older pending inbox response cannot erase the freshly checked chat target',async({page})=>{
 const state=await backend(page,{missing:true});await page.goto('/tests/workspace.html?start=chat');await channel(page,'Studio Dörpen').click();await expect(heading(page,'Studio Dörpen')).toBeVisible();const pending=state.inboxRequests+1,beforeFailed=state.failedRequests.filter(c=>c.name==='team_chat_inbox').length;let release;const gate=new Promise(r=>release=r);state.lookupGate=async index=>{if(index===pending)await gate;};
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect.poll(()=>state.inboxRequests).toBe(pending);state.missing=false;
 try{await openTarget(page);await expect(heading(page)).toBeVisible();await expect.poll(()=>state.failedRequests.filter(c=>c.name==='team_chat_inbox').length).toBeGreaterThan(beforeFailed);}finally{release();}
 await expect(heading(page)).toBeVisible();await expect(channel(page,'Austausch Empfang')).toHaveAttribute('aria-pressed','true');noContentWrites(state);
});
test('an applied chat focus cannot reselect a later revoked channel after refresh',async({page})=>{
 const state=await backend(page);await page.goto('/tests/workspace.html');await openTarget(page);await expect(heading(page)).toBeVisible();state.missing=true;await page.getByRole('button',{name:'Chat aktualisieren',exact:true}).click();await expect(channel(page,'Austausch Empfang')).toHaveCount(0);await expect(heading(page)).toHaveCount(0);await expect(page.getByRole('heading',{name:'Wähle einen Chatkanal.',exact:true})).toBeVisible();noContentWrites(state);
});
for(const stage of ['lookup','read'])test(`a changed chat scope during ${stage} cannot open the prepared channel`,async({page})=>{
 await page.clock.install({time:new Date('2026-11-30T12:00:00Z')});const state=await backend(page);await page.goto('/tests/workspace.html');await expect.poll(()=>state.lookupCompleted).toBeGreaterThan(0);let release;const gate=new Promise(r=>release=r);if(stage==='lookup')state.lookupGate=gate;else state.readGate=gate;
 const old=captureRequestCompletion(page,r=>r.url().endsWith('/rpc/'+(stage==='lookup'?'team_chat_inbox':'mark_team_notifications_read')));const before=state.calls.length,dialog=await openTarget(page);await old;await expect.poll(()=>state.calls.slice(before).some(c=>c.name===(stage==='lookup'?'team_chat_inbox':'mark_team_notifications_read'))).toBe(true);
 state.pages=['tasks','chat'];await page.clock.fastForward(31000);await expect(dialog).toHaveCount(0);await expect(page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Aufgaben',exact:true})).toBeVisible();await expect(page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Kalender',exact:true})).toHaveCount(0);release();await finishCapturedRequest(page,old);await expect(dialog).toHaveCount(0);await expect(page.getByRole('heading',{name:'Teamchat',exact:true})).toHaveCount(0);
 if(stage==='lookup'){expect(state.read).toBe(false);expect(state.calls.slice(before).filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(0);}else {await expect.poll(()=>state.readResults.length).toBe(1);expect(state.read).toBe(true);} // Successful server confirmation is retained; the stale UI commit is refused.
 const previousMarks=state.calls.filter(c=>c.name==='mark_team_notifications_read').length;const fresh=await bell(page);if(stage==='read')await expect(fresh).toContainText('Gelesen');await fresh.getByRole('button',{name:'Chat öffnen',exact:true}).click();await expect(heading(page)).toBeVisible();expect(state.read).toBe(true);expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(previousMarks+(stage==='lookup'?1:0));
 noContentWrites(state);
});
test('chat access revoked during read confirmation stays unread and does not navigate',async({page})=>{
 await page.clock.install({time:new Date('2026-11-30T12:00:00Z')});const state=await backend(page);await page.goto('/tests/workspace.html');await expect.poll(()=>state.lookupCompleted).toBeGreaterThan(0);let release;state.readGate=new Promise(r=>release=r);const old=captureRequestCompletion(page,r=>r.url().endsWith('/rpc/mark_team_notifications_read'));const dialog=await openTarget(page);await old;await expect.poll(()=>state.calls.some(c=>c.name==='mark_team_notifications_read')).toBe(true);state.pages=['tasks'];await page.clock.fastForward(31000);await expect(dialog).toHaveCount(0);await expect(page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Aufgaben',exact:true})).toBeVisible();await expect(page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Chat',exact:true})).toHaveCount(0);release();await finishCapturedRequest(page,old);await expect(dialog).toHaveCount(0);await expect.poll(()=>state.readResults.length).toBe(1);expect(state.read).toBe(false);await expect(page.getByRole('heading',{name:'Teamchat',exact:true})).toHaveCount(0);expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(1);state.pages=['tasks','chat'];await page.clock.fastForward(31000);await expect(page.getByRole('button',{name:'Chat',exact:true})).toBeVisible();await openTarget(page);await expect(heading(page)).toBeVisible();expect(state.read).toBe(true);expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(2);noContentWrites(state);
});
for(const stage of ['lookup','read'])test(`an account change during chat ${stage} cannot commit the previous channel`,async({page})=>{
 const state=await backend(page);await page.goto('/tests/workspace.html');await expect.poll(()=>state.lookupCompleted).toBeGreaterThan(0);let release;const gate=new Promise(r=>release=r);if(stage==='lookup')state.lookupGate=gate;else state.readGate=gate;const before=state.calls.length;await openTarget(page);await expect.poll(()=>state.calls.slice(before).some(c=>c.name===(stage==='lookup'?'team_chat_inbox':'mark_team_notifications_read'))).toBe(true);
 state.userId=id(86009);await page.evaluate(userId=>{const key='sb-teamhub-test-auth-token',previous=JSON.parse(localStorage.getItem(key)),session={...previous,user:{...previous.user,id:userId,email:'neu@example.org'}};localStorage.setItem(key,JSON.stringify(session));const channel=new BroadcastChannel(key);channel.postMessage({event:'SIGNED_IN',session});channel.close();},state.userId);
 await expect(page.getByRole('heading',{name:'Hallo, Neue.',exact:true})).toBeVisible();release();await expect(page.getByRole('heading',{name:'Teamchat',exact:true})).toHaveCount(0);expect(state.read).toBe(false);if(stage==='lookup')expect(state.calls.slice(before).filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(0);noContentWrites(state);
});
test('admins can open an archived chat for reading without sending or changing its channel',async({page})=>{
 const state=await backend(page,{role:'admin',archived:true});state.messages=[{id:5,channel_id:target,sender_id:sharedIds.colleague,sender_name:'Mitarbeiter Beispiel',body:'Historische Teamnachricht',created_at:'2026-11-29T12:00:00Z'}];await page.goto('/tests/workspace.html');await openTarget(page);await expect(heading(page)).toBeVisible();await expect(page.getByText('Historische Teamnachricht',{exact:true})).toBeVisible();await expect(page.getByLabel('Deine Nachricht an Austausch Empfang')).toBeDisabled();await expect(page.getByRole('button',{name:'Nachricht senden',exact:true})).toBeDisabled();await expect(channel(page,'Austausch Empfang')).toContainText('Archiviert');noContentWrites(state);
});
test('employees cannot open an archived notification channel',async({page})=>{
 const state=await backend(page,{archived:true});await page.goto('/tests/workspace.html');const dialog=await openTarget(page);await expect(dialog.getByRole('alert')).toContainText('Chatkanal ist nicht mehr verfügbar');expect(state.read).toBe(false);expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(0);noContentWrites(state);
});
test('the chat notification fits a small mobile viewport and opens by keyboard',async({page})=>{
 await page.setViewportSize({width:390,height:844});const state=await backend(page);await page.goto('/tests/workspace.html');const dialog=await bell(page);const open=dialog.getByRole('button',{name:'Chat öffnen',exact:true});await open.focus();await page.keyboard.press('Enter');await expect(heading(page)).toBeVisible();await expect(page.getByRole('alert')).toHaveCount(0);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/chat-notification-mobile.png',fullPage:true});noContentWrites(state);
});

test('a newer inbox rejects a removed channel after a void read response without restoring the older preflight',async({page})=>{
 const state=await backend(page);state.rooms.find(c=>c.id===target).unread=3;await page.goto('/tests/workspace.html');const unread=page.getByRole('status').filter({hasText:'3 ungelesene Chatnachrichten'});await expect(unread).toBeVisible();let release;state.readGate=new Promise(r=>release=r);const dialog=await openTarget(page);await expect.poll(()=>state.calls.some(c=>c.name==='mark_team_notifications_read')).toBe(true);
 const before=state.lookupCompleted;state.missing=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect.poll(()=>state.lookupCompleted).toBeGreaterThan(before);await expect(unread).toHaveCount(0);release();await expect(dialog.getByRole('alert')).toBeVisible();expect(state.read).toBe(false);expect(state.readResults).toEqual([{status:200,body:null,updated:false}]);await expect(page.getByRole('heading',{name:'Teamchat',exact:true})).toHaveCount(0);
 await dialog.getByRole('button',{name:'Fenster schließen',exact:true}).click();await page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Chat',exact:true}).click();await expect(channel(page,'Studio Dörpen')).toBeVisible();await expect(channel(page,'Austausch Empfang')).toHaveCount(0);
 state.missing=false;state.readGate=null;await openTarget(page);await expect(heading(page)).toBeVisible();expect(state.read).toBe(true);noContentWrites(state);
});
test('a missing chat extension explains 007 instead of the calendar extension and allows retry',async({page})=>{
 const state=await backend(page);await page.goto('/tests/workspace.html');await expect.poll(()=>state.lookupCompleted).toBeGreaterThan(0);state.failLookup='missingExtension';const before=state.calls.length,dialog=await openTarget(page);await expect(dialog.getByRole('alert')).toContainText('007');await expect(dialog.getByRole('alert')).not.toContainText('010');expect(state.calls.slice(before).filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(0);expect(state.read).toBe(false);state.failLookup=false;await dialog.getByRole('button',{name:'Chat öffnen',exact:true}).click();await expect(heading(page)).toBeVisible();noContentWrites(state);
});

test('a newer inbox observed before a delayed preflight response blocks read marking by request start order',async({page})=>{
 const state=await backend(page);state.rooms.find(c=>c.id===target).unread=3;await page.goto('/tests/workspace.html');const unread=page.getByRole('status').filter({hasText:'3 ungelesene Chatnachrichten'});await expect(unread).toBeVisible();const preflight=state.inboxRequests+1;let release;const gate=new Promise(r=>release=r);state.lookupGate=async index=>{if(index===preflight)await gate;};
 const dialog=await openTarget(page);await expect.poll(()=>state.inboxRequests).toBe(preflight);const before=state.lookupCompleted;state.missing=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect.poll(()=>state.lookupCompleted).toBeGreaterThan(before);
 // A prepared mock response is not proof that the browser applied its snapshot.
 await expect(unread).toHaveCount(0);release();await expect(dialog.getByRole('alert')).toBeVisible();expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(0);expect(state.read).toBe(false);await expect(page.getByRole('heading',{name:'Teamchat',exact:true})).toHaveCount(0);noContentWrites(state);
});
test('newer completed inbox titles and unread counters survive the older preflight commit',async({page})=>{
 const state=await backend(page);await page.goto('/tests/workspace.html');await expect.poll(()=>state.lookupCompleted).toBeGreaterThan(0);let release;state.readGate=new Promise(r=>release=r);await openTarget(page);await expect.poll(()=>state.calls.some(c=>c.name==='mark_team_notifications_read')).toBe(true);
 const room=state.rooms.find(c=>c.id===target);room.title='Empfang aktuell';room.unread=7;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('status').filter({hasText:'7 ungelesene Chatnachrichten'})).toBeVisible();release();await expect(heading(page,'Empfang aktuell')).toBeVisible();await expect(channel(page,'Empfang aktuell').getByText('7',{exact:true})).toBeVisible();await expect(channel(page,'Austausch Empfang')).toHaveCount(0);expect(state.read).toBe(true);noContentWrites(state);
});
test('a newer pending inbox request is not aborted or invalidated by the older preflight commit',async({page})=>{
 const state=await backend(page);await page.goto('/tests/workspace.html');await expect.poll(()=>state.lookupCompleted).toBeGreaterThan(0);let releaseRead,releaseInbox;state.readGate=new Promise(r=>releaseRead=r);await openTarget(page);await expect.poll(()=>state.calls.some(c=>c.name==='mark_team_notifications_read')).toBe(true);
 const pending=state.inboxRequests+1,beforeFailed=state.failedRequests.filter(c=>c.name==='team_chat_inbox').length;const gate=new Promise(r=>releaseInbox=r);state.lookupGate=async index=>{if(index===pending)await gate;};state.rooms.find(c=>c.id===target).title='Empfang nach Aktualisierung';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect.poll(()=>state.inboxRequests).toBe(pending);
 try{releaseRead();await expect(heading(page)).toBeVisible();expect(state.failedRequests.filter(c=>c.name==='team_chat_inbox')).toHaveLength(beforeFailed);}finally{releaseInbox();}
 await expect(heading(page,'Empfang nach Aktualisierung')).toBeVisible();noContentWrites(state);
});
test('an explicit newer inbox denial prevents reopening the previously checked channel',async({page})=>{
 const state=await backend(page);state.rooms.find(c=>c.id===target).unread=3;await page.goto('/tests/workspace.html');await expect(page.getByRole('status').filter({hasText:'3 ungelesene Chatnachrichten'})).toBeVisible();let release;state.readGate=new Promise(r=>release=r);const dialog=await openTarget(page);await expect.poll(()=>state.calls.some(c=>c.name==='mark_team_notifications_read')).toBe(true);
 state.failLookup='denied';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('status').filter({hasText:'3 ungelesene Chatnachrichten'})).toHaveCount(0);release();await expect(dialog.getByRole('alert')).toContainText('Freigabe');await expect(page.getByRole('heading',{name:'Teamchat',exact:true})).toHaveCount(0);expect(state.read).toBe(true);noContentWrites(state);
});
test('a newer background network failure does not prove removal of a valid chat target',async({page})=>{
 const state=await backend(page);await page.goto('/tests/workspace.html');await expect.poll(()=>state.lookupCompleted).toBeGreaterThan(0);let release;state.readGate=new Promise(r=>release=r);await openTarget(page);await expect.poll(()=>state.calls.some(c=>c.name==='mark_team_notifications_read')).toBe(true);
 const before=state.failedRequests.filter(c=>c.name==='team_chat_inbox').length;state.failLookup='network';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect.poll(()=>state.failedRequests.filter(c=>c.name==='team_chat_inbox').length).toBeGreaterThan(before);release();await expect(heading(page)).toBeVisible();await expect(page.getByRole('alert')).toContainText('nicht bestätigt');expect(state.read).toBe(true);noContentWrites(state);
});
test('a new valid focus on A survives removal of the previously selected B from the preflight inbox',async({page})=>{
 const state=await backend(page,{missing:true});await page.goto('/tests/workspace.html?start=chat');await channel(page,'Studio Dörpen').click();await expect(heading(page,'Studio Dörpen')).toBeVisible();await page.getByLabel('Deine Nachricht an Studio Dörpen').fill('Entwurf B bleibt im Speicher');state.missing=false;state.rooms=state.rooms.filter(c=>c.id===target);await openTarget(page);await expect(heading(page)).toBeVisible();await expect(channel(page,'Austausch Empfang')).toHaveAttribute('aria-pressed','true');await expect(channel(page,'Studio Dörpen')).toHaveCount(0);await expect(page.getByRole('heading',{name:'Wähle einen Chatkanal.',exact:true})).toHaveCount(0);state.rooms.push({id:other,title:'Studio Dörpen',kind:'studio',studio_ids:[sharedIds.studio],active:true,revision:1,unread:0});await page.getByRole('button',{name:'Chat aktualisieren',exact:true}).click();await channel(page,'Studio Dörpen').click();await expect(page.getByLabel('Deine Nachricht an Studio Dörpen')).toHaveValue('Entwurf B bleibt im Speicher');noContentWrites(state);
});
