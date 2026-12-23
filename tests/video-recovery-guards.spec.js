// Positive recovery and revocation contracts; synthetic media, all traffic intercepted.
import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {sharedBackend,sharedIds} from './shared-backend.js';
import catalog from '../src/function-catalog.json' with {type:'json'};
const cases=new WeakMap(),hash=b=>createHash('sha256').update(b).digest('hex');
const bytesA=Buffer.from('original-local-camera-clip-A'),bytesB=Buffer.from('replacement-local-camera-B');
const card=page=>page.getByRole('region',{name:'Lokale Aufnahme sichern'});
const retry=page=>page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true});
async function frames(page){await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));}
async function setup(page,{role='employee'}={}){
 const state={role,scope:'allow',member:true,otherMember:true,failLogout:false,holdMembership:false,pendingMembership:null,calls:[],finished:[],failed:[],errors:[],external:[],observations:{}};cases.set(page,state);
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
  if(name==='profiles')return send([profile]);
  if(u.pathname==='/auth/v1/logout'&&state.failLogout)return send({message:'Synthetic logout failure'},503);
  if(name==='studios')return send([{id:sharedIds.studio,name:'Dörpen'},{id:sharedIds.otherStudio,name:'Sögel'}]);
  if(name==='studio_memberships'){
   if(state.holdMembership){state.holdMembership=false;await new Promise(resolve=>state.pendingMembership={request:req,release:resolve});}
   return send([...(state.member?[{user_id:sharedIds.user,studio_id:sharedIds.studio}]:[]),...(state.otherMember?[{user_id:sharedIds.colleague,studio_id:sharedIds.studio}]:[])]);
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

async function original(page,options){const s=await setup(page,options),d=await studio(page);s.observations.A=await record(page,d,bytesA,'2026-12-07T12:00:00Z');await pause(page,s);return {s,d};}
const nav=(page,name)=>page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name,exact:true});
test('ready A stays byte-exact through area selection and repeated downloads until explicit local discard',async({page})=>{
 const {s}=await original(page);await restore(page,s);await expect(card(page)).toContainText(s.observations.A.name);await expect(card(page)).toContainText('früheren Uploadstand');
 await nav(page,'Aufgaben').click();await expect(card(page)).toBeVisible();await expect(page.getByRole('button',{name:'Teamaufgabe erstellen',exact:true})).toHaveCount(0);await expect(page.getByRole('dialog')).toHaveCount(0);
 expect(await recoverDownload(page)).toEqual(s.observations.A);expect(await recoverDownload(page)).toEqual(s.observations.A);await expect(card(page)).toBeVisible();
 await nav(page,'Lernhub').click();await expect(page.getByRole('button',{name:'Videostudio',exact:true})).toHaveCount(0);await expect(page.getByRole('dialog')).toHaveCount(0);
 await card(page).getByRole('button',{name:'Aufnahme verwerfen',exact:true}).click();await expect(card(page)).toHaveCount(0);const d=await studio(page);s.observations.B=await record(page,d,bytesB,'2026-12-07T12:00:01Z');expect(s.observations.B.hash).toBe(hash(bytesB));await pause(page,s);await restore(page,s);expect(await recoverDownload(page)).toEqual(s.observations.B);
});
test('applied own-membership loss after a completed scope503 clears A permanently before later regrant',async({page})=>{
 const {s}=await original(page);s.scope='temporary';s.holdMembership=true;const unavailable=page.waitForResponse(r=>r.url().endsWith('/team_access_context')&&r.status()===503);await retry(page).click();await(await unavailable).finished();await frames(page);await expect.poll(()=>!!s.pendingMembership).toBe(true);const pending=s.pendingMembership;
 s.member=false;s.otherMember=false;const response=page.waitForResponse(r=>r.request()===pending.request);pending.release();const removed=await response;expect(await removed.json()).toEqual([]);await removed.finished();await frames(page);await expect(page.getByText('Eine lokale Aufnahme bleibt',{exact:false})).toHaveCount(0);await expect(retry(page)).toBeVisible();await expect(page.getByRole('navigation',{name:'Teambereiche'})).toHaveCount(0);
 s.member=true;s.scope='allow';await retry(page).click();await expect(nav(page,'Lernhub')).toBeVisible();await frames(page);await expect(card(page)).toHaveCount(0);await nav(page,'Lernhub').click();await expect(page.getByRole('button',{name:'Videostudio',exact:true})).toBeVisible();
});
test('removing only another member after503 does not revoke the current local recording',async({page})=>{const {s}=await original(page);s.otherMember=false;await restore(page,s);expect(await recoverDownload(page)).toEqual(s.observations.A);});
test('admin all-studios recording remains recoverable without an own membership',async({page})=>{const {s}=await original(page,{role:'admin'});s.member=false;s.otherMember=false;await restore(page,s);expect(await recoverDownload(page)).toEqual(s.observations.A);});
test('explicit paused video discard keeps access gated and retry does not restore its file',async({page})=>{const {s}=await original(page);await page.getByRole('button',{name:'Aufnahme verwerfen',exact:true}).click();await expect(page.getByText('Eine lokale Aufnahme bleibt',{exact:false})).toHaveCount(0);await expect(retry(page)).toBeVisible();await expect(page.getByRole('navigation',{name:'Teambereiche'})).toHaveCount(0);s.scope='allow';await retry(page).click();await expect(nav(page,'Lernhub')).toBeVisible();await expect(card(page)).toHaveCount(0);});
test('ordinary open studio and file changes keep their existing registration lifecycle',async({page})=>{
 const s=await setup(page,{role:'admin'}),d=await studio(page);await record(page,d,bytesA,'2026-12-07T12:00:00Z');await d.getByRole('combobox',{name:'Freigabe für Studio',exact:true}).selectOption(sharedIds.otherStudio);await pause(page,s);await restore(page,s);expect((await recoverDownload(page)).hash).toBe(hash(bytesA));await card(page).getByRole('button',{name:'Aufnahme verwerfen',exact:true}).click();await nav(page,'Lernhub').click();const next=await studio(page);await record(page,next,bytesA,'2026-12-07T12:00:01Z');await next.getByLabel('Videodatei wählen',{exact:true}).setInputFiles({name:'conscious.webm',mimeType:'video/webm',buffer:bytesB});await expect(next.getByRole('link',{name:'Video auf diesem Gerät sichern',exact:true})).toHaveAttribute('download','conscious.webm');await pauseWithoutVideo(page,s);s.scope='allow';await retry(page).click();await expect(nav(page,'Lernhub')).toBeVisible();await expect(card(page)).toHaveCount(0);
});
async function pauseWithoutVideo(page,s){s.scope='temporary';const response=page.waitForResponse(r=>r.url().endsWith('/team_access_context')&&r.status()===503);await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await(await response).finished();await expect(retry(page)).toBeVisible();await expect(page.getByRole('dialog')).toHaveCount(0);}
test('failed logout stays visible beside the ready card and leaves its permitted download usable',async({page})=>{const {s}=await original(page);await restore(page,s);s.failLogout=true;await page.evaluate(()=>{const remove=Storage.prototype.removeItem;Storage.prototype.removeItem=function(key){if(key==='sb-teamhub-test-auth-token')throw new Error('Synthetic local session removal failure');return remove.call(this,key);};});await page.getByRole('button',{name:'Abmelden',exact:true}).click();await expect(page.getByRole('alert')).toContainText('Abmeldung konnte nicht bestätigt');await expect(nav(page,'Lernhub')).toBeVisible();await expect(page.getByRole('button',{name:'Abmelden',exact:true})).toBeEnabled();s.observations.sessionUserAfterFailedLogout=await page.evaluate(()=>JSON.parse(localStorage.getItem('sb-teamhub-test-auth-token')).user.id);expect(s.observations.sessionUserAfterFailedLogout).toBe(sharedIds.user);await expect(card(page)).toBeVisible();expect(await recoverDownload(page)).toEqual(s.observations.A);});
test('after local video discard a new task keeps its own pause and restore lifecycle',async({page})=>{const {s}=await original(page);await restore(page,s);await nav(page,'Aufgaben').click();await card(page).getByRole('button',{name:'Aufnahme verwerfen',exact:true}).click();await page.getByRole('button',{name:'Private Aufgabe erstellen',exact:true}).click();const task=page.getByRole('dialog');await task.locator('[name=title]').fill('Eigenständiger Aufgabenentwurf');s.scope='temporary';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('button',{name:'Freigaben prüfen und Entwurf wieder öffnen',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Aufnahme verwerfen',exact:true})).toHaveCount(0);s.scope='allow';await page.getByRole('button',{name:'Freigaben prüfen und Entwurf wieder öffnen',exact:true}).click();await expect(page.getByRole('dialog').locator('[name=title]')).toHaveValue('Eigenständiger Aufgabenentwurf');await expect(card(page)).toHaveCount(0);});
test('mobile keyboard decision can download repeatedly and explicitly discard without overflow',async({page})=>{await page.setViewportSize({width:390,height:844});const {s}=await original(page);await restore(page,s);await card(page).getByRole('button',{name:'Aufnahme auf diesem Gerät sichern',exact:true}).focus();const downloaded=page.waitForEvent('download');await page.keyboard.press('Enter');expect(hash(await readFile(await(await downloaded).path()))).toBe(s.observations.A.hash);await expect(card(page)).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await card(page).getByRole('button',{name:'Aufnahme verwerfen',exact:true}).focus();await page.keyboard.press('Enter');await expect(card(page)).toHaveCount(0);});
test.afterEach(async({page},info)=>{const s=cases.get(page);if(!s)return;await writeFile(info.outputPath('observations.json'),JSON.stringify(s,((key,value)=>typeof value==='function'||key==='pendingMembership'?undefined:value),2));expect(s.errors).toEqual([]);expect(s.external).toEqual([]);expect(s.calls.filter(c=>c.method!=='GET'&&!['team_access_context','team_notification_inbox','team_chat_inbox','learning_video_library','my_onboarding'].includes(c.path.split('/').at(-1))&&c.path!=='/auth/v1/logout')).toEqual([]);});
