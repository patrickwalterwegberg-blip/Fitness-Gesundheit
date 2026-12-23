// Independent 2C2 positive/adverse QA on the agreed frozen handoff.
// UI adapters reviewed against the final source; six browser cases and one
// explicitly named authority-model case. No hosted/real-media traffic.
import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {sharedBackend,sharedIds} from './shared-backend.js';
import catalog from '../src/function-catalog.json' with {type:'json'};
import {createTaskAuthority} from '../src/task-draft.js';
const cases=new WeakMap(),hash=b=>createHash('sha256').update(b).digest('hex');
const bytesA=Buffer.from('original-local-camera-clip-A'),bytesB=Buffer.from('replacement-local-camera-B');
const card=page=>page.getByRole('region',{name:'Lokale Aufnahme sichern'});
const retry=page=>page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true});
async function frames(page){await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));}
async function setup(page,{role='employee',foreign=false}={}){
 const state={role,foreign,scope:'allow',member:true,holdMembership:false,pendingMembership:null,calls:[],finished:[],failed:[],errors:[],external:[],observations:{}};cases.set(page,state);
 const ids=new WeakMap();let nextId=0;const api='https://teamhub-test.supabase.co';
 await page.context().route('**/*',r=>new URL(r.request().url()).origin===new URL(test.info().project.use.baseURL).origin?r.continue():(state.external.push(r.request().url()),r.abort('blockedbyclient')));
 await page.context().routeWebSocket('**/*',w=>w.close());await sharedBackend(page,{role,pages:['tasks','learning']});
 page.on('pageerror',e=>state.errors.push(e.message));
 page.on('request',r=>{if(!r.url().startsWith(api))return;const u=new URL(r.url()),id=++nextId;ids.set(r,id);state.calls.push({id,path:u.pathname,method:r.method(),query:Object.fromEntries(u.searchParams),body:r.headers()['content-type']?.includes('application/json')?r.postDataJSON():null});});
 page.on('requestfinished',r=>{if(ids.has(r))state.finished.push({id:ids.get(r),path:new URL(r.url()).pathname});});
 page.on('requestfailed',r=>{if(ids.has(r))state.failed.push({id:ids.get(r),path:new URL(r.url()).pathname,error:r.failure()?.errorText});});
 const profile={id:sharedIds.user,full_name:'Mitarbeiter Test',role,active:true};
 await page.route(api+'/**',async route=>{
  const req=route.request(),u=new URL(req.url()),name=u.pathname.split('/').at(-1);
  const send=(data,status=200,extra={})=>route.fulfill({status,headers:{'content-type':'application/json','access-control-allow-origin':'*',...extra},body:JSON.stringify(data)});
  if(name==='profiles')return send(u.searchParams.has('id')||!state.foreign?[profile]:[profile,{id:sharedIds.colleague,full_name:'Andere Person',role:'employee',active:true}]);
  if(name==='studios')return send(role==='admin'||state.member?[{id:sharedIds.studio,name:'Dörpen'}]:[]);
  if(name==='studio_memberships'){
   if(state.holdMembership){state.holdMembership=false;await new Promise(resolve=>state.pendingMembership={request:req,release:resolve});}
   return send([...(state.member?[{user_id:sharedIds.user,studio_id:sharedIds.studio}]:[]),...(state.foreign?[{user_id:sharedIds.colleague,studio_id:sharedIds.studio}]:[])]);
  }
  if(name==='team_access_context')return state.scope==='allow'?send({version:13,pages:['tasks','learning'],capabilities:catalog.map(c=>c.key),can_design:false}):send({message:'Synthetic temporary scope failure'},503);
  if(name==='tasks')return send([],200,{'content-range':'*/0'});
  if(name==='team_notification_inbox')return send({items:[],total:0,unread:0});
  if(name==='team_chat_inbox')return send({channels:[],unread:0});
  if(name==='learning_video_library')return send({items:[],total:0});
  if(name==='my_onboarding')return send({plans:[]});
  if(['learning_courses','learning_assignments','learning_progress','learning_material','learning_reads','learning_attempts'].includes(name))return send([]);
  if(u.pathname.startsWith('/storage/')||u.pathname.startsWith('/rest/v1/rpc/prepare_')||name==='finish_learning_video')throw Error('Unexpected media write '+u.pathname);
  return route.fallback();
 });
 await page.addInitScript(()=>{
  const c=window.__c1={payload:'original-local-camera-clip-A',recorders:[],opened:0,stopped:0};
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{c.opened++;let stopped=false;const s=new MediaStream();s.getTracks=()=>[{stop(){if(!stopped){stopped=true;c.stopped++;}}}];return s;}}});
  window.MediaRecorder=class{static isTypeSupported(t){return t.startsWith('video/webm');}constructor(s,opts){this.mimeType=opts.mimeType;this.payload=c.payload;this.state='inactive';c.recorders.push(this);}start(){this.state='recording';}stop(){if(this.state!=='recording')return;this.state='inactive';queueMicrotask(()=>{this.ondataavailable?.({data:new Blob([this.payload],{type:this.mimeType})});this.onstop?.();});}};
 });
 await page.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));await page.goto('/tests/workspace.html?start=learning');return state;
}
async function studio(page){await page.getByRole('button',{name:'Videostudio',exact:true}).click();return page.getByRole('dialog',{name:'Videostudio',exact:true});}
async function record(page,d,bytes,time){await page.clock.setFixedTime(new Date(time));await page.evaluate(p=>window.__c1.payload=p,bytes.toString());await d.getByRole('button',{name:'Video aufnehmen / hochladen',exact:true}).click();await d.getByRole('button',{name:'Kamera einschalten',exact:true}).click();await d.getByRole('button',{name:'Aufnahme starten',exact:true}).click();await d.getByRole('button',{name:'Aufnahme stoppen',exact:true}).click();await expect(d.getByLabel('Vorschau deiner Videodatei')).toBeVisible();return localBytes(d);}
async function localBytes(d){const bytes=Buffer.from(await d.getByLabel('Vorschau deiner Videodatei').evaluate(async video=>[...new Uint8Array(await(await fetch(video.src)).arrayBuffer())]));return {name:await d.getByRole('link',{name:'Video auf diesem Gerät sichern',exact:true}).getAttribute('download'),size:bytes.length,hash:hash(bytes)};}
async function pause(page,state){state.scope='temporary';const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/rest/v1/rpc/team_access_context'&&r.status()===503);await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await(await response).finished();await expect(page.getByText('Eine lokale Aufnahme bleibt',{exact:false})).toBeVisible();await expect(page.getByRole('dialog')).toHaveCount(0);await frames(page);}
async function restore(page,state){state.scope='allow';await retry(page).click();await expect(card(page)).toBeVisible();}
async function recoverDownload(page){const [f]=await Promise.all([page.waitForEvent('download'),card(page).getByRole('button',{name:'Aufnahme auf diesem Gerät sichern',exact:true}).click()]);const b=await readFile(await f.path());return {name:f.suggestedFilename(),size:b.length,hash:hash(b)};}

// A deliberate scope refresh/retry is a business read, never a media write.
const nav=(page,name)=>page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name,exact:true});
async function pausedA(page,options){const s=await setup(page,options),d=await studio(page);s.observations.A=await record(page,d,bytesA,'2026-12-07T12:00:00Z');expect(s.observations.A.hash).toBe(hash(bytesA));await pause(page,s);return s;}
async function readyA(page,options){const s=await pausedA(page,options);await restore(page,s);await expect(card(page)).toContainText(s.observations.A.name);return s;}

// Expected outcome: separate explicit local decisions, not a particular ternary,
// register implementation, internal field layout or stale-parent render trick.
test('independent: ready A owns the main decision until explicit discard, then B has independent original bytes',async({page},info)=>{
 const s=await readyA(page);await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.setViewportSize({width:390,height:844});await page.mouse.move(1,1);await card(page).scrollIntoViewIfNeeded();
 await card(page).evaluate(async el=>{const finite=el.getAnimations({subtree:true}).filter(animation=>Number.isFinite(animation.effect?.getComputedTiming().endTime));await Promise.all(finite.map(animation=>animation.finished.catch(()=>{})));await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:info.outputPath('independent-ready-A-390.png')});await page.setViewportSize({width:1440,height:1050});
 expect(await recoverDownload(page)).toEqual(s.observations.A);expect(await recoverDownload(page)).toEqual(s.observations.A);
 await nav(page,'Aufgaben').click();await expect(card(page)).toBeVisible();await expect(page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'Private Aufgabe erstellen',exact:true})).toHaveCount(0);await expect(page.getByRole('dialog')).toHaveCount(0);
 await nav(page,'Lernhub').click();await expect(card(page)).toBeVisible();await expect(page.getByRole('button',{name:'Videostudio',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'Kurs erstellen',exact:true})).toHaveCount(0);expect(await recoverDownload(page)).toEqual(s.observations.A);
 await card(page).getByRole('button',{name:'Aufnahme verwerfen',exact:true}).click();await expect(card(page)).toHaveCount(0);await expect(page.getByRole('button',{name:'Videostudio',exact:true})).toBeVisible();
 const d=await studio(page);s.observations.B=await record(page,d,bytesB,'2026-12-07T12:00:01Z');expect(s.observations.B.hash).toBe(hash(bytesB));expect(s.observations.B.name).not.toBe(s.observations.A.name);
 await pause(page,s);await restore(page,s);const copy=await recoverDownload(page);expect(copy).toEqual(s.observations.B);expect(copy.hash).not.toBe(s.observations.A.hash);await page.screenshot({path:info.outputPath('independent-B-decision.png')});
});

test('independent: own membership removal after ended scope503 is permanent across later regrant',async({page},info)=>{
 const s=await pausedA(page);s.scope='temporary';s.holdMembership=true;
 const unavailable=page.waitForResponse(r=>new URL(r.url()).pathname==='/rest/v1/rpc/team_access_context'&&r.status()===503);await retry(page).click();await(await unavailable).finished();await frames(page);
 await expect.poll(()=>!!s.pendingMembership).toBe(true);const pending=s.pendingMembership;s.member=false;
 const membership=page.waitForResponse(r=>r.request()===pending.request);pending.release();const removed=await membership;s.observations.removal={status:removed.status(),body:await removed.json(),scope503FinishedFirst:true};await removed.finished();await frames(page);
 await expect(page.getByText('Eine lokale Aufnahme bleibt',{exact:false})).toHaveCount(0);await expect(page.getByRole('button',{name:'Aufnahme verwerfen',exact:true})).toHaveCount(0);
 s.member=true;s.scope='allow';await retry(page).click();await expect(nav(page,'Lernhub')).toBeVisible();await frames(page);await expect(card(page)).toHaveCount(0);await expect(page.getByRole('button',{name:'Aufnahme auf diesem Gerät sichern',exact:true})).toHaveCount(0);
 await nav(page,'Lernhub').click();await expect(page.getByRole('button',{name:'Videostudio',exact:true})).toBeVisible();await page.screenshot({path:info.outputPath('independent-after-membership-regrant.png')});
});

test('independent authority model: older missing membership cannot override a newer confirmed own allowance',()=>{
 const owner={id:sharedIds.user,full_name:'Mitarbeiter Test',role:'employee',active:true};
 const a=createTaskAuthority({},owner.id),initial=a.begin();
 const facts={profile:owner,scope:{version:13,pages:['tasks','learning'],capabilities:['learning.videos','learning.courses'],can_design:false},sites:[{id:sharedIds.studio,name:'Dörpen'}],people:[owner],memberships:[{user_id:owner.id,studio_id:sharedIds.studio}]};
 for(const [kind,data] of Object.entries(facts))a.observe(initial,kind,{data});
 const artifact={file:{name:'model-only.webm'},userId:owner.id,role:owner.role,studioId:sharedIds.studio,phase:'open'};a.videoDraft=artifact;a.suspend('temporary');
 const older=a.begin(),newer=a.begin();a.observe(newer,'memberships',{data:facts.memberships});
 a.observe(older,'memberships',{data:[]});expect(a.videoDraft).toBe(artifact);expect(a.videoDraft.phase).toBe('paused');
 // A genuinely newer current negative fact must still discard this artifact.
 a.observe(a.begin(),'memberships',{data:[]});expect(a.videoDraft).toBeNull();
});

test('independent: another employee membership change does not discard the studio manager original',async({page})=>{
 const s=await readyA(page,{role:'studio_manager',foreign:true});await pause(page,s);s.foreign=false;
 const fresh=page.waitForRequest(r=>new URL(r.url()).pathname==='/rest/v1/studio_memberships');await restore(page,s);const request=await fresh,response=await request.response();const rows=await response.json();await response.finished();await frames(page);
 expect(rows).toEqual([{user_id:sharedIds.user,studio_id:sharedIds.studio}]);await expect(card(page)).toBeVisible();expect(await recoverDownload(page)).toEqual(s.observations.A);
});

for(const assignment of ['all','studio'])test(`independent: admin ${assignment} recording requires no own membership for permitted studio recovery`,async({page})=>{
 const s=await setup(page,{role:'admin'}),d=await studio(page);s.observations.A=await record(page,d,bytesA,'2026-12-07T12:00:00Z');
 if(assignment==='studio')await d.getByRole('combobox',{name:'Freigabe für Studio',exact:true}).selectOption(sharedIds.studio);
 await pause(page,s);s.member=false;await restore(page,s);expect(await recoverDownload(page)).toEqual(s.observations.A);
});

test('independent: discarding paused A is local and does not open unconfirmed areas or restore it later',async({page},info)=>{
 await page.setViewportSize({width:390,height:844});const s=await pausedA(page);const before=s.calls.length;
 const discard=page.getByRole('button',{name:'Aufnahme verwerfen',exact:true});await expect(discard).toBeVisible();await discard.focus();await page.keyboard.press('Enter');await frames(page);
 await expect(page.getByText('Eine lokale Aufnahme bleibt',{exact:false})).toHaveCount(0);await expect(page.getByRole('navigation',{name:'Teambereiche'})).toHaveCount(0);await expect(page.getByRole('button',{name:/^Benachrichtigungen:/})).toHaveCount(0);await expect(retry(page)).toBeVisible();expect(s.calls.slice(before)).toEqual([]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:info.outputPath('independent-paused-discard.png')});
 s.scope='allow';await retry(page).click();await page.getByRole('button',{name:'Menü öffnen',exact:true}).click();await expect(nav(page,'Lernhub')).toBeVisible();await expect(card(page)).toHaveCount(0);
});

test.afterEach(async({page},info)=>{const s=cases.get(page);if(!s)return;const path=info.outputPath('independent-observations.json');await writeFile(path,JSON.stringify(s,((key,value)=>typeof value==='function'||key==='pendingMembership'?undefined:value),2));await info.attach('independent-observations',{path,contentType:'application/json'});expect(s.errors).toEqual([]);expect(s.external).toEqual([]);expect(s.calls.filter(c=>c.method!=='GET'&&!['team_access_context','team_notification_inbox','team_chat_inbox','learning_video_library','my_onboarding'].includes(c.path.split('/').at(-1)))).toEqual([]);});
