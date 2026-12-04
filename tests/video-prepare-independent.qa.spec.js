// Independent 2B adversarial QA on the agreed frozen handoff.
// The initial three-case run and any visual diagnostic are separate evidence.
// The reviewed transport fixture is shared; expected identities, metadata and bytes
// below are derived independently. No production debug hooks or hosted requests.
import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {sharedIds} from './shared-backend.js';
import {videoFixture,originalLost,losePrepare,record,download,preview,title,studio,hash,evidence,assertSafe} from './video-prepare-fixture.js';
const cases=new WeakMap();
const originalBytes=Buffer.from('original-synthetic-clip');
const otherBytes=Buffer.from('replaced-synthetic-clip');
const expectedFileName='Aufnahme-2026-12-02T12-00-00-000Z.webm';
const initialMetadata={p_title:'Eigener Erstclip',p_studio:sharedIds.otherStudio,p_file_name:expectedFileName,p_mime_type:'video/webm',p_file_size:originalBytes.length};
const metadata=body=>Object.fromEntries(Object.keys(initialMetadata).map(key=>[key,body[key]]));
const isFinish=request=>new URL(request.url()).pathname==='/rest/v1/rpc/finish_learning_video'&&request.method()==='POST';
const storageCalls=state=>state.calls.filter(c=>c.path.startsWith('/storage/'));
async function startOriginal(page){const result=await originalLost(page);cases.set(page,result.state);expect(result.state.prepares).toHaveLength(1);expect(metadata(result.state.prepares[0].body)).toEqual(initialMetadata);expect((await download(page,result.d)).bytes).toEqual(originalBytes);return result;}
async function ready(page,state,d,expectedBytes,expectedId){
 const response=page.waitForResponse(r=>isFinish(r.request())&&r.status()===200);
 await d.getByRole('button',{name:/^Video hochladen$|^Upload fortsetzen$/}).click();
 const finish=await response;await finish.finished();const id=finish.request().postDataJSON().p_video;
 if(expectedId)expect(id).toBe(expectedId);
 await expect(d.getByRole('status').filter({hasText:'Video gespeichert.'})).toBeVisible();await expect(preview(d)).toHaveCount(0);
 const row=state.rows.get(id);expect(row.state).toBe('ready');expect(row.object_path).toBe(`${sharedIds.user}/${id}/original.webm`);
 const object=state.objects.get(row.object_path);expect(object.mime).toBe('video/webm');expect(object.bytes.length).toBe(expectedBytes.length);expect(hash(object.bytes)).toBe(hash(expectedBytes));
 return id;
}

test('independent: identical metadata on a new recorder File keeps new bytes and identity despite old callbacks',async({page})=>{
 const {state,d}=await startOriginal(page),first=state.prepares[0].body.p_nonce,firstRow=structuredClone(state.rows.get(first));
 expect(otherBytes.length).toBe(originalBytes.length);expect(hash(otherBytes)).not.toBe(hash(originalBytes));
 await record(page,d,otherBytes.toString(),'2026-12-02T12:00:00Z');
 expect(await download(page,d)).toEqual({name:expectedFileName,bytes:otherBytes});
 state.loseResponses=1;await losePrepare(page,state,d);expect(state.prepares).toHaveLength(2);const second=state.prepares[1].body.p_nonce;
 expect(second).not.toBe(first);expect(metadata(state.prepares[1].body)).toEqual(initialMetadata);expect(state.rows.size).toBe(2);
 const beforeCallbacks=state.calls.length;
 await page.evaluate(()=>{const stale=window.__videoIntent.recorders[0];stale.ondataavailable({data:new Blob(['outdated-A-bytes'],{type:'video/webm'})});stale.onstop();stale.onerror(new Event('error'));});
 expect(await download(page,d)).toEqual({name:expectedFileName,bytes:otherBytes});await expect(title(d)).toHaveValue('Eigener Erstclip');await expect(studio(d)).toHaveValue(sharedIds.otherStudio);
 expect(state.calls.slice(beforeCallbacks).filter(c=>c.name==='prepare_learning_video'||c.name==='finish_learning_video'||c.path.startsWith('/storage/'))).toEqual([]);
 await ready(page,state,d,otherBytes,second);expect(state.prepares).toHaveLength(3);expect(state.prepares[2].body).toEqual(state.prepares[1].body);expect(state.rows.size).toBe(2);expect(state.rows.get(first)).toEqual(firstRow);
 expect(state.objects.has(firstRow.object_path)).toBe(false);expect(state.objects.size).toBe(1);expect(storageCalls(state).filter(c=>c.method==='POST')).toHaveLength(1);
 expect(await page.evaluate(()=>({opened:window.__videoIntent.opened,stopped:window.__videoIntent.stopped}))).toEqual({opened:2,stopped:2});
});

test('independent: metadata undo distinguishes no intermediate prepare from a previously committed different intent',async({page})=>{
 const {state,d}=await startOriginal(page),first=state.prepares[0].body.p_nonce,firstRow=structuredClone(state.rows.get(first));
 await title(d).fill('Zwischenvorhaben');await studio(d).selectOption(sharedIds.studio);await title(d).fill('Eigener Erstclip');await studio(d).selectOption(sharedIds.otherStudio);
 expect(state.prepares).toHaveLength(1);state.loseResponses=1;await losePrepare(page,state,d);
 expect(state.prepares).toHaveLength(2);expect(state.prepares[1].body).toEqual(state.prepares[0].body);expect(state.rows.size).toBe(1);
 await title(d).fill('Tatsächlich anderes Vorhaben');await studio(d).selectOption(sharedIds.studio);state.loseResponses=1;await losePrepare(page,state,d);
 expect(state.prepares).toHaveLength(3);const second=state.prepares[2].body.p_nonce,secondRow=structuredClone(state.rows.get(second));expect(second).not.toBe(first);
 expect(metadata(state.prepares[2].body)).toEqual({...initialMetadata,p_title:'Tatsächlich anderes Vorhaben',p_studio:sharedIds.studio});expect(state.rows.size).toBe(2);
 await title(d).fill('Eigener Erstclip');await studio(d).selectOption(sharedIds.otherStudio);
 const third=await ready(page,state,d,originalBytes);expect(third).not.toBe(first);expect(third).not.toBe(second);expect(state.prepares).toHaveLength(4);expect(state.prepares[3].body.p_nonce).toBe(third);expect(metadata(state.prepares[3].body)).toEqual(initialMetadata);
 expect(state.rows.size).toBe(3);expect(state.rows.get(first)).toEqual(firstRow);expect(state.rows.get(second)).toEqual(secondRow);expect(state.objects.size).toBe(1);expect(storageCalls(state).filter(c=>c.method==='POST')).toHaveLength(1);
});

test('independent: lost committed finish retries the known ready ID without another prepare or byte transfer',async({page},info)=>{
 await page.setViewportSize({width:390,height:844});
 const {state,d}=await videoFixture(page);cases.set(page,state);state.loseResponses=0;
 let loseFinish=true;
 await page.route('https://teamhub-test.supabase.co/rest/v1/rpc/finish_learning_video',async route=>{
  const body=route.request().postDataJSON(),row=state.rows.get(body.p_video);expect(row?.created_by).toBe(sharedIds.user);expect(row?.state==='uploading'||row?.state==='ready').toBe(true);
  const object=state.objects.get(row.object_path);expect(object?.mime).toBe(row.mime_type);expect(object?.bytes.length).toBe(row.file_size);expect(hash(object.bytes)).toBe(hash(originalBytes));
  row.state='ready';row.ready_at='2026-12-02T12:01:00Z';state.finishes.push({id:body.p_video,error:null,bytes:object.bytes.length,hash:hash(object.bytes),response:loseFinish?'lost_after_commit':'delivered'});
  if(loseFinish){loseFinish=false;return route.abort('failed');}
  return route.fulfill({status:200,contentType:'application/json',body:'null'});
 });
 await record(page,d);await title(d).fill('Eigener Erstclip');await studio(d).selectOption(sharedIds.otherStudio);
 const lost=page.waitForEvent('requestfailed',isFinish);await d.getByRole('button',{name:'Video hochladen',exact:true}).click();await lost;
 await expect(d.getByRole('alert')).toBeVisible();await expect(d.locator('.video-pending-context')).toContainText('Eigener Erstclip');await expect(title(d)).toBeDisabled();await expect(studio(d)).toBeDisabled();
 expect(state.prepares).toHaveLength(1);const id=state.prepares[0].body.p_nonce;expect(metadata(state.prepares[0].body)).toEqual(initialMetadata);expect(state.rows.get(id).state).toBe('ready');expect(state.finishes).toHaveLength(1);
 const objectPath=state.rows.get(id).object_path,before={storage:storageCalls(state).length,hash:hash(state.objects.get(objectPath).bytes),size:state.objects.get(objectPath).bytes.length};
 expect(storageCalls(state).filter(c=>c.method==='POST')).toHaveLength(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.mouse.move(1,1);await d.getByRole('alert').scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('mobile-finish-error.png')});
 const retry=d.getByRole('button',{name:'Upload fortsetzen',exact:true});await retry.scrollIntoViewIfNeeded();
 await retry.evaluate(async el=>{const finite=el.getAnimations().filter(animation=>Number.isFinite(animation.effect?.getComputedTiming().endTime));await Promise.all(finite.map(animation=>animation.finished.catch(()=>{})));await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
 await page.screenshot({path:info.outputPath('mobile-finish-retry.png')});
 await ready(page,state,d,originalBytes,id);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:info.outputPath('mobile-finish-confirmed.png')});
 expect(state.prepares).toHaveLength(1);expect(state.rows.size).toBe(1);expect(state.finishes).toHaveLength(2);expect(state.finishes.map(f=>f.id)).toEqual([id,id]);expect(state.finishes.map(f=>f.response)).toEqual(['lost_after_commit','delivered']);
 expect(storageCalls(state)).toHaveLength(before.storage);expect(state.objects.size).toBe(1);expect(hash(state.objects.get(objectPath).bytes)).toBe(before.hash);expect(state.objects.get(objectPath).bytes.length).toBe(before.size);
});

test.afterEach(async({page},info)=>{const state=cases.get(page);if(!state)return;const path=info.outputPath('independent-video-prepare-evidence.json');await writeFile(path,JSON.stringify(evidence(state),null,2));await info.attach('independent-video-prepare-evidence',{path,contentType:'application/json'});assertSafe(state);});
