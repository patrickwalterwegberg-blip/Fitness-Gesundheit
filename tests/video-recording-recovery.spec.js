import {test,expect} from '@playwright/test';
import {writeFile,readFile} from 'node:fs/promises';
import {sharedBackend,sharedIds} from './shared-backend';
import catalog from '../src/function-catalog.json' with {type:'json'};
const observations=new WeakMap();
async function setup(page){
 await sharedBackend(page,{role:'admin',pages:['tasks','learning']});
 const state={calls:[],pageErrors:[],nativeDialogs:[]};observations.set(page,state);
 page.on('pageerror',error=>state.pageErrors.push(error.message));
 page.on('dialog',async dialog=>{state.nativeDialogs.push(dialog.message());await dialog.dismiss();});
 page.on('request',request=>{if(request.url().startsWith('https://teamhub-test.supabase.co/')){const url=new URL(request.url());state.calls.push({path:url.pathname,name:url.pathname.split('/').at(-1),method:request.method(),body:request.postData()?request.postDataJSON():null});}});
 await page.route('https://teamhub-test.supabase.co/**',async route=>{
  const request=route.request(),path=new URL(request.url()).pathname,name=path.split('/').at(-1);
  if(path.startsWith('/storage/'))return route.fulfill({status:500,json:{message:'Unexpected storage call in read-only review'}});
  if(name==='team_access_context')return route.fulfill({json:{version:12,pages:['tasks','learning'],capabilities:catalog.map(c=>c.key),can_design:false}});
  if(name==='team_notification_inbox')return route.fulfill({json:{items:[],total:0,unread:0}});
  if(name==='learning_video_library')return route.fulfill({json:{items:[],total:0}});
  if(name==='my_onboarding')return route.fulfill({json:{plans:[]}});
  if(['learning_courses','learning_material','learning_assignments','learning_progress','learning_reads','learning_attempts'].includes(name))return route.fulfill({json:[]});
  if(path.startsWith('/rest/v1/rpc/'))return route.fulfill({status:500,json:{message:'Unexpected RPC in read-only review'}});
  return route.fallback();
 });
 await page.addInitScript(()=>{
  const controls=window.__videoReview={denyCamera:false,startThrows:false,stopMode:'normal',deferStop:false,pendingStops:[],mimeOverride:null,payloadSize:null,opened:0,stopped:0,recorders:[],revoked:[]};
  const revoke=URL.revokeObjectURL.bind(URL);URL.revokeObjectURL=url=>{controls.revoked.push(url);revoke(url);};
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{
   if(controls.denyCamera)throw new DOMException('Synthetic permission refusal','NotAllowedError');
   controls.opened++;const stream=new MediaStream();let stopped=false;stream.getTracks=()=>[{stop(){if(!stopped){stopped=true;controls.stopped++;}},get readyState(){return stopped?'ended':'live';}}];return stream;
  }}});
  class FakeMediaRecorder{
   static isTypeSupported(type){return type.startsWith('video/webm');}
   constructor(stream,options={}){this.stream=stream;this.mimeType=controls.mimeOverride||options.mimeType||'video/webm';this.state='inactive';this.index=controls.recorders.length+1;controls.recorders.push(this);}
   start(){if(controls.startThrows)throw new DOMException('Synthetic start failure','NotSupportedError');this.state='recording';}
   stop(){if(this.state!=='recording')return;this.state='inactive';const mode=controls.stopMode,payloadSize=controls.payloadSize;const finish=()=>{if(mode!=='empty')this.ondataavailable?.({data:new Blob([payloadSize?new Uint8Array(payloadSize):`synthetic-recording-${this.index}`],{type:this.mimeType})});this.onstop?.();};if(controls.deferStop)controls.pendingStops.push(finish);else queueMicrotask(finish);}
  }
  window.MediaRecorder=FakeMediaRecorder;
  window.__emitRecorderError=()=>controls.recorders.at(-1)?.onerror?.(new Event('error'));
  window.__flushRecorderStops=()=>{for(const finish of controls.pendingStops.splice(0))finish();};
  window.__emitOldRecorderCallbacks=index=>{const old=controls.recorders[index-1];old.ondataavailable?.({data:new Blob(['stale-data'],{type:'video/webm'})});old.onstop?.();old.onerror?.(new Event('error'));};
 });
 await page.goto('/tests/workspace.html?start=learning');await page.getByRole('button',{name:'Videostudio',exact:true}).click();const studio=page.getByRole('dialog',{name:'Videostudio',exact:true});await studio.getByRole('button',{name:'Video aufnehmen / hochladen',exact:true}).click();return{state,studio};
}
const preview=d=>d.getByLabel('Vorschau deiner Videodatei',{exact:true});
const save=d=>d.getByRole('link',{name:'Video auf diesem Gerät sichern',exact:true});
async function pick(d,name='original.mp4'){await d.getByLabel('Videodatei wählen',{exact:true}).setInputFiles({name,mimeType:'video/mp4',buffer:Buffer.from('synthetic-on-disk-video')});await expect(preview(d)).toBeVisible();return preview(d).getAttribute('src');}
async function record(d){await d.getByRole('button',{name:'Kamera einschalten',exact:true}).click();await d.getByRole('button',{name:'Aufnahme starten',exact:true}).click();await d.getByRole('button',{name:'Aufnahme stoppen',exact:true}).click();await expect(preview(d)).toBeVisible();return preview(d).getAttribute('src');}
async function localClip(d){const url=await record(d);await d.getByLabel('Videotitel',{exact:true}).fill('Nicht gesicherter Erstclip');await d.getByRole('combobox',{name:'Freigabe für Studio',exact:true}).selectOption(sharedIds.otherStudio);return url;}
test.afterEach(async({page},info)=>{
 const state=observations.get(page);if(!state)return;
 const browser=await page.evaluate(()=>{const c=window.__videoReview;return{opened:c.opened,stopped:c.stopped,recorders:c.recorders.map(r=>({index:r.index,state:r.state})),revoked:c.revoked};});
 const allowed=['team_access_context','team_notification_inbox','learning_video_library','my_onboarding'];
 expect(state.calls.filter(c=>c.path.startsWith('/storage/')||c.path.startsWith('/rest/v1/rpc/')&&!allowed.includes(c.name))).toEqual([]);expect(state.pageErrors).toEqual([]);
 const path=info.outputPath('review-observations.json');await writeFile(path,JSON.stringify({...state,browser},null,2));await info.attach('review-observations',{path,contentType:'application/json'});
});
const clipBytes=index=>`synthetic-recording-${index}`;
async function downloadBytes(page,d){const [download]=await Promise.all([page.waitForEvent('download'),save(d).click()]);return{name:download.suggestedFilename(),bytes:(await readFile(await download.path())).toString()};}
async function preserved(page,d,name){await expect(preview(d)).toBeVisible();await expect(save(d)).toHaveAttribute('download',name);await expect(d.getByLabel('Videotitel',{exact:true})).toHaveValue('Nicht gesicherter Erstclip');await expect(d.getByRole('combobox',{name:'Freigabe für Studio',exact:true})).toHaveValue(sharedIds.otherStudio);expect(await downloadBytes(page,d)).toEqual({name,bytes:clipBytes(1)});}
async function startRetake(d){await d.getByRole('button',{name:'Kamera einschalten',exact:true}).click();await d.getByRole('button',{name:'Aufnahme starten',exact:true}).click();await expect(preview(d)).toHaveCount(0);await expect(d.getByRole('button',{name:'Fenster schließen',exact:true})).toBeDisabled();await expect(d.getByRole('button',{name:'Video aufnehmen / hochladen',exact:true})).toBeDisabled();}
for(const outcome of ['empty','error','discard'])test(`retake ${outcome} restores the previous file bytes, name, title and studio`,async({page})=>{
 const {studio:d}=await setup(page);await localClip(d);const name=await save(d).getAttribute('download');await startRetake(d);
 if(outcome==='empty'){await page.evaluate(()=>window.__videoReview.stopMode='empty');await d.getByRole('button',{name:'Aufnahme stoppen',exact:true}).click();await expect(d.getByRole('alert')).toContainText('keine Videodaten');}
 else if(outcome==='error'){await page.evaluate(()=>window.__emitRecorderError());await expect(d.getByRole('alert')).toContainText('unterbrochen');}
 else await d.getByRole('button',{name:'Aufnahme verwerfen',exact:true}).click();
 await preserved(page,d,name);await expect(d.getByRole('status')).toContainText('vorherige Videoauswahl');
 await d.getByRole('button',{name:'Fenster schließen',exact:true}).click();const review=page.getByRole('dialog',{name:'Videostudio schließen?',exact:true});await expect(review).toBeVisible();await review.getByRole('button',{name:'Geöffnete Auswahl behalten',exact:true}).click();await preserved(page,d,name);await page.screenshot({path:test.info().outputPath('restored-original.png')});
});
for(const failure of ['permission','start'])test(`${failure} failure preserves the original downloadable clip`,async({page})=>{
 const {studio:d}=await setup(page);await localClip(d);const name=await save(d).getAttribute('download');await page.evaluate(failure=>{if(failure==='permission')window.__videoReview.denyCamera=true;else window.__videoReview.startThrows=true;},failure);await d.getByRole('button',{name:'Kamera einschalten',exact:true}).click();if(failure==='start')await d.getByRole('button',{name:'Aufnahme starten',exact:true}).click();await expect(d.getByRole('alert')).toBeVisible();await preserved(page,d,name);
});
for(const invalid of ['mime','size'])test(`an invalid new ${invalid} result cannot replace the valid original`,async({page})=>{
 const {studio:d}=await setup(page);await localClip(d);const name=await save(d).getAttribute('download');await page.evaluate(invalid=>{if(invalid==='mime')window.__videoReview.mimeOverride='video/avi';else window.__videoReview.payloadSize=50*1024*1024+1;},invalid);await startRetake(d);await d.getByRole('button',{name:'Aufnahme stoppen',exact:true}).click();await expect(d.getByRole('alert')).toContainText(invalid==='mime'?'Format':'50 MB');await preserved(page,d,name);
});
test('a valid successful replacement uses new bytes and ignores later callbacks of that finished recorder',async({page})=>{
 const {studio:d}=await setup(page),old=await localClip(d);const next=await record(d);expect(next).not.toBe(old);const result=await downloadBytes(page,d);expect(result.bytes).toBe(clipBytes(2));expect(result.name).toMatch(/^Aufnahme-.*\.webm$/);await page.evaluate(()=>window.__emitOldRecorderCallbacks(2));await expect(preview(d)).toHaveAttribute('src',next);await expect(d.getByRole('alert')).toHaveCount(0);expect((await downloadBytes(page,d)).bytes).toBe(clipBytes(2));
});
for(const outcome of ['empty','error','discard'])test(`without an earlier file, ${outcome} keeps the previous empty-editor behavior`,async({page})=>{
 const {studio:d}=await setup(page);await startRetake(d);
 if(outcome==='empty'){await page.evaluate(()=>window.__videoReview.stopMode='empty');await d.getByRole('button',{name:'Aufnahme stoppen',exact:true}).click();}
 else if(outcome==='error')await page.evaluate(()=>window.__emitRecorderError());
 else await d.getByRole('button',{name:'Aufnahme verwerfen',exact:true}).click();
 await expect(preview(d)).toHaveCount(0);await expect(save(d)).toHaveCount(0);await expect(d.getByRole('button',{name:'Kamera einschalten',exact:true})).toBeEnabled();await expect(d.getByText('Deine vorherige Videoauswahl wurde beibehalten.',{exact:true})).toHaveCount(0);
});
test('error then delayed stop and data do not touch an active third recording or stop its tracks',async({page})=>{
 const {studio:d}=await setup(page);await localClip(d);const name=await save(d).getAttribute('download');await page.evaluate(()=>window.__videoReview.deferStop=true);await startRetake(d);await page.evaluate(()=>window.__emitRecorderError());await preserved(page,d,name);await page.evaluate(()=>window.__videoReview.deferStop=false);await startRetake(d);const stopped=await page.evaluate(()=>window.__videoReview.stopped);await page.evaluate(()=>{window.__flushRecorderStops();window.__emitOldRecorderCallbacks(2);});expect(await page.evaluate(()=>window.__videoReview.stopped)).toBe(stopped);await expect(d.getByRole('button',{name:'Aufnahme stoppen',exact:true})).toBeVisible();await d.getByRole('button',{name:'Aufnahme stoppen',exact:true}).click();expect((await downloadBytes(page,d)).bytes).toBe(clipBytes(3));
});
test('restore then third successful recording stays intact after old callbacks arrive',async({page})=>{
 const {studio:d}=await setup(page);await localClip(d);const name=await save(d).getAttribute('download');await page.evaluate(()=>window.__videoReview.deferStop=true);await startRetake(d);await page.evaluate(()=>window.__emitRecorderError());await preserved(page,d,name);await page.evaluate(()=>window.__videoReview.deferStop=false);const third=await record(d);await page.evaluate(()=>{window.__flushRecorderStops();window.__emitOldRecorderCallbacks(2);window.__emitOldRecorderCallbacks(1);});await expect(preview(d)).toHaveAttribute('src',third);await expect(d.getByRole('alert')).toHaveCount(0);expect((await downloadBytes(page,d)).bytes).toBe(clipBytes(3));
});
test('explicitly discarding the restored selection still removes it and does not restore twice',async({page})=>{
 const {studio:d}=await setup(page);await localClip(d);const name=await save(d).getAttribute('download');await page.evaluate(()=>window.__videoReview.deferStop=true);await startRetake(d);await page.evaluate(()=>window.__emitRecorderError());await preserved(page,d,name);await d.getByRole('button',{name:'Auswahl verwerfen',exact:true}).click();await page.evaluate(()=>{window.__flushRecorderStops();window.__emitOldRecorderCallbacks(2);});await expect(preview(d)).toHaveCount(0);await expect(save(d)).toHaveCount(0);await expect(d.getByText('Deine vorherige Videoauswahl wurde beibehalten.',{exact:true})).toHaveCount(0);await d.getByRole('button',{name:'Fenster schließen',exact:true}).click();await expect(d).toHaveCount(0);await expect(page.getByRole('dialog',{name:'Videostudio schließen?',exact:true})).toHaveCount(0);
});
test('intentional valid file and native-camera-file selection still replace without a new warning',async({page})=>{
 const {studio:d,state}=await setup(page);await localClip(d);await pick(d,'intentional-replacement.mp4');expect((await downloadBytes(page,d)).bytes).toBe('synthetic-on-disk-video');await expect(save(d)).toHaveAttribute('download','intentional-replacement.mp4');await d.getByLabel('Mit Handykamera aufnehmen',{exact:true}).setInputFiles({name:'native-replacement.mp4',mimeType:'video/mp4',buffer:Buffer.from('synthetic native choice')});expect(await downloadBytes(page,d)).toEqual({name:'native-replacement.mp4',bytes:'synthetic native choice'});expect(state.nativeDialogs).toEqual([]);await expect(page.getByRole('dialog')).toHaveCount(1);
});
test('unmount releases tracks and does not restore a backup after delayed recorder callbacks',async({page})=>{
 const {studio:d}=await setup(page);await localClip(d);await page.evaluate(()=>window.__videoReview.deferStop=true);await startRetake(d);await page.evaluate(()=>document.querySelector('.nav-item[aria-label="Aufgaben"]').click());await expect(d).toHaveCount(0);expect(await page.evaluate(()=>window.__videoReview.stopped===window.__videoReview.opened)).toBe(true);await page.evaluate(()=>{window.__flushRecorderStops();window.__emitOldRecorderCallbacks(2);});await expect(page.locator('.video-capture')).toHaveCount(0);await page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Lernhub',exact:true}).click();await page.getByRole('button',{name:'Videostudio',exact:true}).click();const fresh=page.getByRole('dialog',{name:'Videostudio',exact:true});await fresh.getByRole('button',{name:'Video aufnehmen / hochladen',exact:true}).click();await expect(preview(fresh)).toHaveCount(0);await expect(fresh.getByRole('button',{name:'Kamera einschalten',exact:true})).toBeEnabled();
});

test('without an older file, a nonempty invalid first result keeps the previous local-save behavior',async({page})=>{
 const {studio:d}=await setup(page);await page.evaluate(()=>window.__videoReview.mimeOverride='video/avi');await record(d);await expect(d.getByRole('alert')).toContainText('Format');expect((await downloadBytes(page,d)).bytes).toBe(clipBytes(1));await d.getByRole('button',{name:'Video hochladen',exact:true}).click();await expect(d.getByRole('alert')).toContainText('Format');await expect(preview(d)).toBeVisible();
});
test('discarding a retake also restores an explicitly selected file with its original MP4 name and bytes',async({page})=>{
 const {studio:d}=await setup(page);await pick(d,'selected-original.mp4');await d.getByLabel('Videotitel',{exact:true}).fill('Mein ausgewähltes Original');await d.getByRole('combobox',{name:'Freigabe für Studio',exact:true}).selectOption(sharedIds.otherStudio);await startRetake(d);await d.getByRole('button',{name:'Aufnahme verwerfen',exact:true}).click();expect(await downloadBytes(page,d)).toEqual({name:'selected-original.mp4',bytes:'synthetic-on-disk-video'});await expect(d.getByLabel('Videotitel',{exact:true})).toHaveValue('Mein ausgewähltes Original');await expect(d.getByRole('combobox',{name:'Freigabe für Studio',exact:true})).toHaveValue(sharedIds.otherStudio);
});
