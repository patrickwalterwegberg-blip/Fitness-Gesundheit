import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {sharedBackend,sharedIds} from './shared-backend.js';
import catalog from '../src/function-catalog.json' with {type:'json'};
export const hash=b=>createHash('sha256').update(b).digest('hex');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tuple=p=>({title:p.p_title.trim(),studio_id:p.p_studio,file_name:p.p_file_name,mime_type:p.p_mime_type,file_size:p.p_file_size});
function prepareLikeSql011(state,p){
 // PostgreSQL uuid/bigint argument types, then SQL011:120-134 in order.
 if(!uuid.test(p.p_nonce)||p.p_studio!==null&&!uuid.test(p.p_studio))return {code:'22P02',message:'invalid input syntax for type uuid'};
 if(!state.canPrepare||p.p_studio!==null&&!state.studios.includes(p.p_studio))return {code:'42501',message:'Video upload not granted'};
 if(typeof p.p_title!=='string'||[...p.p_title.trim()].length<1||[...p.p_title.trim()].length>180||typeof p.p_file_name!=='string'||[...p.p_file_name].length<1||[...p.p_file_name].length>180||!Number.isInteger(p.p_file_size)||p.p_file_size<1||p.p_file_size>52428800)return {code:'23514',message:'Invalid video metadata'};
 const ext=p.p_file_name.match(/\.([a-zA-Z0-9]+)$/)?.[1]?.toLowerCase();
 if(!p.p_mime_type||p.p_mime_type!==({mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime'})[ext])return {code:'23514',message:'Unsupported video format'};
 const id=p.p_nonce.toLowerCase(),metadata=tuple(p),old=state.rows.get(id);
 if(old){
  const changed=Object.keys(metadata).filter(k=>old[k]!==metadata[k]);
  if(old.created_by!==sharedIds.user||changed.length||old.state==='deleting')return {code:'23514',message:'Video retry changed',changed};
  return {row:old,reused:true};
 }
 if([...state.rows.values()].filter(v=>v.created_by===sharedIds.user&&v.state==='uploading').length>=10)return {code:'23514',message:'Remove unfinished video uploads first'};
 const row={id,...metadata,created_by:sharedIds.user,state:'uploading',object_path:`${sharedIds.user}/${id}/original.${ext}`,created_at:'2026-12-02T12:00:00Z',ready_at:null,used_count:0};state.rows.set(id,row);return {row,reused:false};
}
// SQL011 prepare/finish semantics and byte-bearing TUS transport, entirely local.
export async function videoFixture(page){
 const state={canPrepare:true,studios:[sharedIds.studio,sharedIds.otherStudio],rows:new Map(),objects:new Map(),uploads:new Map(),calls:[],prepares:[],finishes:[],failed:[],errors:[],external:[],loseResponses:1,holdPatch:false,patchWait:null,holdPrepare:false,prepareWait:null};
 const origin=new URL(test.info().project.use.baseURL).origin;
 await page.context().route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();state.external.push(r.request().url());return r.abort('blockedbyclient');});
 await page.context().routeWebSocket('**/*',ws=>ws.close());
 await sharedBackend(page,{pages:['tasks','learning']});
 page.on('pageerror',e=>state.errors.push(e.message));
 page.on('requestfailed',req=>{if(req.url().startsWith('https://teamhub-test.supabase.co/'))state.failed.push({path:new URL(req.url()).pathname,error:req.failure()?.errorText});});
 page.on('request',req=>{if(!req.url().startsWith('https://teamhub-test.supabase.co/'))return;const u=new URL(req.url()),h=req.headers(),binary=u.pathname.startsWith('/storage/v1/upload/'),bytes=binary?req.postDataBuffer():null;state.calls.push({name:u.pathname.split('/').at(-1),path:u.pathname,method:req.method(),...(binary?{bytes:bytes?.length||0,hash:hash(bytes||Buffer.alloc(0)),headers:Object.fromEntries(['upload-length','upload-offset','upload-metadata','tus-resumable','content-type','x-upsert'].filter(k=>h[k]!==undefined).map(k=>[k,h[k]]))}:{body:req.postData()&&h['content-type']?.includes('application/json')?req.postDataJSON():null})});});
 await page.route('https://teamhub-test.supabase.co/**',async route=>{
  const req=route.request(),u=new URL(req.url()),name=u.pathname.split('/').at(-1),method=req.method();
  const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PATCH,HEAD,DELETE,OPTIONS','access-control-allow-headers':'*','access-control-expose-headers':'location,upload-offset,upload-length,tus-resumable','tus-resumable':'1.0.0'};
  const send=(data,status=200,extra={})=>route.fulfill({status,headers:{...headers,...extra},...(status===204||method==='HEAD'?{}:{body:JSON.stringify(data),contentType:'application/json'})});
  if(method==='OPTIONS')return send(null,204);
  if(u.pathname.startsWith('/storage/v1/upload/resumable')){
   const h=req.headers(),bytes=req.postDataBuffer()||Buffer.alloc(0);let upload=state.uploads.get(name);
   const commit=()=>{if(upload.offset===upload.size){expect(state.objects.has(upload.metadata.objectName),'x-upsert:false must never replace a confirmed object').toBe(false);state.objects.set(upload.metadata.objectName,{bytes:Buffer.concat(upload.chunks),mime:upload.metadata.contentType});}};
   if(method==='POST'){
    const metadata=Object.fromEntries((h['upload-metadata']||'').split(',').map(p=>{const [key,val]=p.split(' ');return[key,Buffer.from(val||'','base64').toString()];}));
    if(state.objects.has(metadata.objectName))return send({message:'Object already exists; x-upsert:false'},409);
    const row=[...state.rows.values()].find(v=>v.object_path===metadata.objectName);
    expect(row?.state).toBe('uploading');expect(metadata.bucketName).toBe('course-videos');expect(metadata.contentType).toBe(row.mime_type);expect(Number(h['upload-length'])).toBe(row.file_size);expect(h['x-upsert']).toBe('false');
    const key='upload-'+(state.uploads.size+1);upload={key,size:Number(h['upload-length']),offset:bytes.length,metadata,chunks:[bytes]};state.uploads.set(key,upload);commit();
    return send(null,201,{location:`https://teamhub-test.supabase.co/storage/v1/upload/resumable/${key}`,'upload-offset':String(upload.offset)});
   }
   if(!upload)return send(null,404);
   if(method==='HEAD')return send(null,200,{'upload-length':String(upload.size),'upload-offset':String(upload.offset)});
   if(method==='PATCH'){
    if(state.holdPatch){state.holdPatch=false;let release;const result=new Promise(resolve=>release=resolve);state.patchWait={request:req,release};if(await result==='drop'){try{await route.abort('aborted');}catch{}return;}}
    expect(Number(h['upload-offset'])).toBe(upload.offset);upload.chunks.push(bytes);upload.offset+=bytes.length;expect(upload.offset).toBeLessThanOrEqual(upload.size);commit();return send(null,204,{'upload-offset':String(upload.offset)});
   }
   throw Error('Unexpected TUS method '+method);
  }
  if(u.pathname.startsWith('/storage/'))throw Error('Unexpected storage operation '+method+' '+u.pathname);
  if(name==='prepare_learning_video'){
   const body=req.postDataJSON(),decision=prepareLikeSql011(state,body),entry={body,decision:decision.code?decision:{rowId:decision.row.id,reused:decision.reused},rowCount:state.rows.size};state.prepares.push(entry);
   if(decision.code)return send({code:decision.code,message:decision.message},decision.code==='42501'?403:400);
   if(state.loseResponses>0){state.loseResponses--;entry.response='lost_after_commit';return route.abort('failed');}
   if(state.holdPrepare){state.holdPrepare=false;await new Promise(resolve=>state.prepareWait={request:req,release:resolve});}
   entry.response='delivered';return send(decision.row);
  }
  if(name==='finish_learning_video'){
   const body=req.postDataJSON(),row=state.rows.get(body.p_video),object=row&&state.objects.get(row.object_path);
   const error=!row?{code:'42501',message:'Video not granted'}:row.state==='ready'?null:row.state!=='uploading'||!object||object.bytes.length!==row.file_size||object.mime!==row.mime_type?{code:'23514',message:'Uploaded video metadata not confirmed'}:null;
   state.finishes.push({id:body.p_video,error:error?.code||null,bytes:object?.bytes.length||0,hash:object?hash(object.bytes):null});if(error)return send(error,400);row.state='ready';row.ready_at='2026-12-02T12:01:00Z';return send(null);
  }
  if(name==='team_access_context')return send({version:13,pages:['tasks','learning'],capabilities:catalog.map(c=>c.key),can_design:false});
  if(name==='team_notification_inbox')return send({items:[],total:0,unread:0});
  if(name==='learning_video_library')return send({items:[...state.rows.values()],total:state.rows.size});
  if(name==='my_onboarding')return send({plans:[]});
  if(['learning_courses','learning_assignments','learning_progress','learning_material','learning_reads','learning_attempts'].includes(name))return send([]);
  if(u.pathname.startsWith('/rest/v1/rpc/'))throw Error('Unexpected RPC '+name);
  return route.fallback();
 });
 await page.addInitScript(()=>{
  const c=window.__videoIntent={payload:'original-synthetic-clip',stopMode:'normal',denyCamera:false,startThrows:false,opened:0,stopped:0,recorders:[],mime:null,payloadSize:0};
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{
   if(c.denyCamera)throw new DOMException('Synthetic permission refusal','NotAllowedError');c.opened++;let stopped=false;const s=new MediaStream();s.getTracks=()=>[{stop(){if(!stopped){stopped=true;c.stopped++;}}}];return s;
  }}});
  window.MediaRecorder=class{
   static isTypeSupported(type){return type.startsWith('video/webm');}
   constructor(s,opts){this.mimeType=c.mime||opts.mimeType;this.state='inactive';this.payload=c.payload;this.payloadSize=c.payloadSize;c.recorders.push(this);}
   start(){if(c.startThrows)throw new DOMException('Synthetic start error','NotSupportedError');this.state='recording';}
   stop(){if(this.state!=='recording')return;this.state='inactive';const mode=c.stopMode;queueMicrotask(()=>{if(mode!=='empty')this.ondataavailable?.({data:new Blob([this.payloadSize?new Uint8Array(this.payloadSize):this.payload],{type:this.mimeType})});this.onstop?.();});}
  };
 });
 await page.clock.setFixedTime(new Date('2026-12-02T12:00:00Z'));
 await page.goto('/tests/workspace.html?start=learning');await page.getByRole('button',{name:'Videostudio',exact:true}).click();const d=page.getByRole('dialog',{name:'Videostudio',exact:true});await openCapture(d);return {state,d};
}
export const preview=d=>d.getByLabel('Vorschau deiner Videodatei',{exact:true});
export const title=d=>d.getByLabel('Videotitel',{exact:true});
export const studio=d=>d.getByRole('combobox',{name:'Freigabe für Studio',exact:true});
export async function openCapture(d){await d.getByRole('button',{name:'Video aufnehmen / hochladen',exact:true}).click();}
export async function download(page,d){const [f]=await Promise.all([page.waitForEvent('download'),d.getByRole('link',{name:'Video auf diesem Gerät sichern',exact:true}).click()]);return {name:f.suggestedFilename(),bytes:await readFile(await f.path())};}
export async function record(page,d,payload='original-synthetic-clip',time='2026-12-02T12:00:00Z'){
 await page.clock.setFixedTime(new Date(time));await page.evaluate(payload=>window.__videoIntent.payload=payload,payload);await d.getByRole('button',{name:'Kamera einschalten',exact:true}).click();await d.getByRole('button',{name:'Aufnahme starten',exact:true}).click();await d.getByRole('button',{name:'Aufnahme stoppen',exact:true}).click();await expect(preview(d)).toBeVisible();
}
export async function losePrepare(page,state,d){
 const failed=page.waitForEvent('requestfailed',r=>r.url().endsWith('/prepare_learning_video'));await d.getByRole('button',{name:'Video hochladen',exact:true}).click();await failed;await expect(d.getByRole('alert')).toContainText('nicht bestätigt');await expect(d.getByRole('button',{name:'Kamera einschalten',exact:true})).toBeEnabled();await expect(d.locator('.video-pending-context')).toHaveCount(0);
}
export async function originalLost(page){const {state,d}=await videoFixture(page);await record(page,d);await title(d).fill('Eigener Erstclip');await studio(d).selectOption(sharedIds.otherStudio);state.original=await download(page,d);await losePrepare(page,state,d);expect(state.prepares).toHaveLength(1);expect(state.rows.size).toBe(1);return {state,d};}
export async function complete(page,state,d,expected){
 const finished=page.waitForResponse(r=>r.url().endsWith('/finish_learning_video')&&r.status()===200);await d.getByRole('button',{name:/^Video hochladen$|^Upload fortsetzen$/}).click();await (await finished).finished();await expect(d.getByRole('status').filter({hasText:'Video gespeichert.'})).toBeVisible();await expect(preview(d)).toHaveCount(0);
 const row=state.rows.get(state.prepares.at(-1).decision.rowId),object=state.objects.get(row.object_path);expect(row.state).toBe('ready');expect(object.bytes.length).toBe(expected.length);expect(hash(object.bytes)).toBe(hash(expected));expect(state.finishes.at(-1)).toMatchObject({id:row.id,error:null,bytes:expected.length,hash:hash(expected)});const posts=state.calls.filter(c=>c.path==='/storage/v1/upload/resumable'&&c.method==='POST'&&c.headers['upload-metadata']?.includes('objectName '+Buffer.from(row.object_path).toString('base64')));expect(posts,'one TUS creation per completed object, including resume').toHaveLength(1);return row;
}
export function evidence(state){return {calls:state.calls,prepares:state.prepares,finishes:state.finishes,rows:[...state.rows.values()],objects:[...state.objects].map(([path,o])=>({path,mime:o.mime,size:o.bytes.length,hash:hash(o.bytes)})),uploads:[...state.uploads.values()].map(({chunks,...u})=>u),failed:state.failed,errors:state.errors,external:state.external};}
export function assertSafe(state){expect(state.errors).toEqual([]);expect(state.external).toEqual([]);const allowed=['team_access_context','team_notification_inbox','learning_video_library','my_onboarding','prepare_learning_video','finish_learning_video'];expect(state.calls.filter(c=>c.method!=='GET'&&c.method!=='OPTIONS'&&!c.path.startsWith('/storage/v1/upload/resumable')&&!allowed.includes(c.name))).toEqual([]);}
