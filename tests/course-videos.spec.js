import {test,expect} from '@playwright/test';
import {sharedBackend,sharedIds} from './shared-backend';
import catalog from '../src/function-catalog.json' with {type:'json'};
test.use({launchOptions:{executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']},permissions:['camera','microphone']});
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const courseId=id(1800),assignmentId=id(1801),videoId=id(1802);
async function videoBackend(page,{role='admin',missing=false,assigned=false,failFinish=false,failDelete=false,withVideo=false,quiz=false}={}){
 const base=await sharedBackend(page,{role});const state={calls:[],videos:withVideo?[{id:videoId,title:'Geräte erklären',created_by:sharedIds.user,studio_id:null,file_name:'erklaerung.webm',mime_type:'video/webm',file_size:8,object_path:`${sharedIds.user}/${videoId}/original.webm`,state:'ready',used_count:1,created_at:'2026-11-04T10:00:00Z'}]:[],courses:[{id:courseId,title:'Videokurs',lesson_count:1,active:true,created_by:sharedIds.user}],material:[{course_id:courseId,revision:1,pass_percent:quiz?60:80,lessons:[{title:'Gerät kennenlernen',body:'Die Wartung dokumentieren.',...(withVideo?{video_id:videoId}:{})}],questions:quiz?[{type:'single',prompt:'Wann abschließen?',options:['Vorher','Nachher']},{type:'multiple',prompt:'Welche Schritte?',options:['Prüfen','Dokumentieren','Ignorieren']},{type:'text',prompt:'Ansprechpartner?',options:[]}]:[{prompt:'Wann abschließen?',options:['Vorher','Nachher']}]}],assignments:assigned?[{id:assignmentId,course_id:courseId,learner_id:sharedIds.user,studio_id:sharedIds.studio,requires_practice:false}]:[],reads:[],attempts:[],failFinish,failDelete,waitPatch:false,releasePatch:null,tus:new Map()};
 let next=1900;
 await page.route('https://teamhub-test.supabase.co/**',async route=>{
  const req=route.request(),url=new URL(req.url()),name=url.pathname.split('/').at(-1),method=req.method();
  const names=['team_access_context','learning_courses','learning_material','learning_assignments','learning_progress','learning_reads','learning_attempts','learning_videos','learning_video_library','prepare_learning_video','finish_learning_video','prepare_delete_learning_video','finish_delete_learning_video','attach_learning_video','save_learning_course','acknowledge_learning_lesson','submit_learning_quiz'];
  if(!names.includes(name)&&!url.pathname.startsWith('/storage/v1/'))return route.fallback();
  const body=req.headers()['content-type']?.includes('application/json')?req.postDataJSON():null;state.calls.push({name,path:url.pathname,method,body,headers:req.headers()});
  const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PATCH,HEAD,DELETE,OPTIONS','access-control-allow-headers':'*','access-control-expose-headers':'content-range,location,upload-offset,upload-length,tus-resumable','content-type':'application/json'};
  const send=(data,status=200,extra={})=>route.fulfill({status,headers:{...headers,...extra},body:status===204?undefined:JSON.stringify(data)});
  if(method==='OPTIONS')return send(null,204);
  if(url.pathname.startsWith('/storage/v1/upload/resumable')){
   const h=req.headers();let upload=state.tus.get(name);
   if(method==='POST'){
    const metadata=Object.fromEntries(h['upload-metadata'].split(',').map(part=>{const [key,val]=part.split(' ');return[key,Buffer.from(val||'','base64').toString()];}));
    const key='upload-'+next++,size=Number(h['upload-length']),offset=req.postDataBuffer()?.length||0;
    upload={key,size,offset,metadata};state.tus.set(key,upload);
    return send(null,201,{'tus-resumable':'1.0.0',location:`https://teamhub-test.supabase.co/storage/v1/upload/resumable/${key}`,'upload-offset':String(offset)});
   }
   if(!upload)return send(null,404);
   if(method==='HEAD')return send(null,200,{'tus-resumable':'1.0.0','upload-length':String(upload.size),'upload-offset':String(upload.offset)});
   if(method==='PATCH'){
    if(state.waitPatch)await new Promise(resolve=>state.releasePatch=resolve);
    if(Number(h['upload-offset'])!==upload.offset)return send(null,409,{'tus-resumable':'1.0.0'});
    upload.offset+=req.postDataBuffer()?.length||0;
    try{return await send(null,204,{'tus-resumable':'1.0.0','upload-offset':String(upload.offset)});}catch{return;}
   }
   return send(null,204);
  }
  if(url.pathname.startsWith('/storage/v1/object/sign/'))return send({signedURL:`/object/sign/course-videos/test.webm?token=simulated-read-token`});
  if(url.pathname.startsWith('/storage/v1/object/')&&method==='DELETE')return state.failDelete?send({message:'delete failed'},500):send([]);
  if(url.pathname.startsWith('/storage/v1/object/'))return route.fulfill({status:200,headers:{...headers,'content-type':'video/webm'},body:Buffer.from('test-video')});
  if(name==='team_access_context'&&state.scopeMode==='temporary')return send({message:'Synthetic connection failure'},503);
  if(name==='team_access_context'&&state.scopeMode==='denied')return send({code:'42501',message:'Synthetic access denial'},403);
  if(name==='team_access_context')return send({version:missing?10:11,pages:role==='admin'?['dashboard','tasks','calendar','learning','knowledge','files','chat','feedback','builder','modules','access','controlling']:['dashboard','tasks','calendar','learning','knowledge','chat','feedback'],capabilities:catalog.filter(c=>role==='admin'||c.roles.includes(role)).map(c=>c.key),can_design:role==='admin'});
  if(name==='learning_video_library')return send({items:state.videos.slice(body.p_page*12,body.p_page*12+12),total:state.videos.length});
  if(name==='prepare_learning_video'){
   const v=state.videos.find(v=>v.id===body.p_nonce)||{id:body.p_nonce,title:body.p_title,file_name:body.p_file_name,mime_type:body.p_mime_type,file_size:body.p_file_size,created_by:sharedIds.user,studio_id:body.p_studio,object_path:`${sharedIds.user}/${body.p_nonce}/original.${body.p_file_name.split('.').at(-1)}`,state:'uploading',used_count:0,created_at:'2026-11-04T12:00Z'};
   if(!state.videos.some(old=>old.id===v.id))state.videos.unshift(v);return send(v);
  }
  if(name==='finish_learning_video'){
   if(state.failFinish)return send({code:'23514',message:'Uploaded video metadata not confirmed'},400);
   const v=state.videos.find(v=>v.id===body.p_video),upload=[...state.tus.values()].find(u=>u.metadata.objectName===v.object_path&&u.offset>=u.size);
   if(v.state!=='ready'&&!upload)return send({code:'23514',message:'Uploaded video metadata not confirmed'},400);v.state='ready';return send(null);
  }
  if(name==='prepare_delete_learning_video'){const v=state.videos.find(v=>v.id===body.p_video);if(v.used_count>0)return send({code:'23514',message:'Course videos in use are preserved'},400);v.state='deleting';return send(v.object_path);}
  if(name==='finish_delete_learning_video'){state.videos=state.videos.filter(v=>v.id!==body.p_video);return send(null);}
  if(name==='attach_learning_video'){
   if(assigned)return send({code:'23514',message:'Assigned courses are immutable; create a copy'},400);
   const m=state.material.find(m=>m.course_id===body.p_course);m.lessons[body.p_lesson].video_id=body.p_video;m.revision++;return send(null);
  }
  if(name==='save_learning_course'){
   const cid=id(next++);state.courses.push({id:cid,title:body.p_title,lesson_count:body.p_lessons.length,active:true,created_by:sharedIds.user});state.material.push({course_id:cid,revision:1,pass_percent:body.p_pass_percent||80,lessons:body.p_lessons,questions:body.p_questions});return send(cid);
  }
  if(name==='learning_videos'){const v=state.videos.find(v=>v.id===url.searchParams.get('id')?.slice(3));return v?send(v):send({code:'PGRST116'},406);}
  if(name==='acknowledge_learning_lesson'){state.reads.push({assignment_id:body.p_assignment,lesson_index:body.p_lesson});return send(state.reads.length);}
  if(name==='submit_learning_quiz'){const r={correct:3,total:3,passed:true,pass_percent:60,percent:100};state.attempts.push({...r,id:id(next++),at:'2026-11-04T12:00Z'});return send(r);}
  const tables={learning_courses:state.courses,learning_material:state.material,learning_assignments:state.assignments,learning_progress:state.assignments.map(a=>({assignment_id:a.id,lessons_read:state.reads.length,quiz_passed:!!state.attempts.length,practice_confirmed:false})),learning_reads:state.reads,learning_attempts:state.attempts};return send(tables[name]||[]);
 });return state;
}
async function openStudio(page){await page.goto('/tests/workspace.html?start=learning');await page.getByRole('button',{name:'Videostudio',exact:true}).click();return page.getByRole('dialog',{name:'Videostudio',exact:true});}
async function chooseVideo(page,d,{size=32,name='kurs.mp4'}={}){await d.getByRole('button',{name:'Video aufnehmen / hochladen',exact:true}).click();await d.getByLabel('Videodatei wählen',{exact:true}).setInputFiles({name,mimeType:'video/mp4',buffer:Buffer.alloc(size,1)});}
test('selecting a file is local until explicitly uploaded, then a confirmed video appears in the private library',async({page})=>{
 const state=await videoBackend(page);const d=await openStudio(page);await chooseVideo(page,d);await expect(d.getByLabel('Vorschau deiner Videodatei')).toBeVisible();expect(state.calls.filter(c=>c.name==='prepare_learning_video')).toHaveLength(0);
 await d.getByLabel('Videotitel',{exact:true}).fill('Empfang erklären');await d.getByRole('button',{name:'Video hochladen',exact:true}).click();await expect(d.getByRole('status').filter({hasText:'Video gespeichert.'})).toBeVisible();expect(state.videos[0].state).toBe('ready');
 const post=state.calls.find(c=>c.path==='/storage/v1/upload/resumable'&&c.method==='POST');expect(post.headers['upload-metadata']).toContain('bucketName');expect(post.headers['x-upsert']).toBe('false');
});
test('a real browser recording previews locally and releases camera and microphone after stopping',async({page})=>{
 await page.addInitScript(()=>{window.__streams=[];const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async options=>{const s=await original(options);window.__streams.push(s);return s;};});
 const state=await videoBackend(page);const d=await openStudio(page);await d.getByRole('button',{name:'Video aufnehmen / hochladen',exact:true}).click();await d.getByRole('button',{name:'Kamera einschalten',exact:true}).click();await expect(d.getByLabel('Kameravorschau')).toBeVisible();await d.getByRole('button',{name:'Aufnahme starten',exact:true}).click();await page.waitForTimeout(1300);await d.getByRole('button',{name:'Aufnahme stoppen',exact:true}).click();await expect(d.getByLabel('Vorschau deiner Videodatei')).toBeVisible();await expect.poll(()=>d.getByLabel('Vorschau deiner Videodatei').evaluate(video=>video.videoWidth)).toBeGreaterThan(0);
 expect(await page.evaluate(()=>window.__streams.every(s=>s.getTracks().every(t=>t.readyState==='ended')))).toBe(true);expect(state.calls.some(c=>c.name==='prepare_learning_video')).toBe(false);await page.keyboard.press('Escape');const closeReview=page.getByRole('dialog',{name:'Videostudio schließen?',exact:true});await expect(closeReview).toBeVisible();await closeReview.getByRole('button',{name:'Auswahl verwerfen und schließen',exact:true}).click();await expect(d).toHaveCount(0);
});
async function finishedRecording(page,dialog){
 await dialog.getByRole('button',{name:'Video aufnehmen / hochladen',exact:true}).click();
 await dialog.getByRole('button',{name:'Kamera einschalten',exact:true}).click();
 await dialog.getByRole('button',{name:'Aufnahme starten',exact:true}).click();
 await page.waitForTimeout(1200);
 await dialog.getByRole('button',{name:'Aufnahme stoppen',exact:true}).click();
 await expect(dialog.getByLabel('Vorschau deiner Videodatei')).toBeVisible();
}
test('a finished browser recording survives temporary loss of confirmed access and can be saved only after recheck',async({page})=>{
 const state=await videoBackend(page),dialog=await openStudio(page);await finishedRecording(page,dialog);
 state.scopeMode='temporary';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect(page.getByText('Eine lokale Aufnahme bleibt',{exact:false})).toBeVisible();
 await expect(dialog).toHaveCount(0);await expect(page.getByRole('button',{name:'Aufnahme auf diesem Gerät sichern',exact:true})).toHaveCount(0);
 state.scopeMode=null;await page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true}).click();
 const savedVideo=page.getByRole('region',{name:'Lokale Aufnahme sichern'});await expect(savedVideo).toBeVisible();
 const [download]=await Promise.all([page.waitForEvent('download'),savedVideo.getByRole('button',{name:'Aufnahme auf diesem Gerät sichern',exact:true}).click()]);
 expect(download.suggestedFilename()).toMatch(/^Aufnahme-.*\.(webm|mp4)$/);
 expect(state.calls.filter(c=>c.name==='prepare_learning_video'||c.path.startsWith('/storage/v1/'))).toEqual([]);
 await savedVideo.getByRole('button',{name:'Aufnahme verwerfen',exact:true}).click();await expect(savedVideo).toHaveCount(0);
});
test('a denied recheck discards the pending recording rather than restoring it on a later successful check',async({page})=>{
 const state=await videoBackend(page),dialog=await openStudio(page);await finishedRecording(page,dialog);
 state.scopeMode='temporary';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect(page.getByText('Eine lokale Aufnahme bleibt',{exact:false})).toBeVisible();
 state.scopeMode='denied';await page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true}).click();
 await expect(page.getByRole('alert')).toContainText('Zugriff hat sich geändert');
 await expect(page.getByText('Eine lokale Aufnahme bleibt',{exact:false})).toHaveCount(0);
 state.scopeMode=null;await page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true}).click();
 await page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Lernhub',exact:true}).click();
 await expect(page.getByRole('button',{name:'Videostudio',exact:true})).toBeVisible();
 await expect(page.getByRole('region',{name:'Lokale Aufnahme sichern'})).toHaveCount(0);
 expect(state.calls.some(c=>c.name==='prepare_learning_video')).toBe(false);
});
test('a selected file is not put into the browser-recording recovery slot',async({page})=>{
 const state=await videoBackend(page),dialog=await openStudio(page);await chooseVideo(page,dialog);
 await expect(dialog.getByLabel('Vorschau deiner Videodatei')).toBeVisible();
 state.scopeMode='temporary';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect(page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true})).toBeVisible();
 await expect(page.getByText('Eine lokale Aufnahme bleibt',{exact:false})).toHaveCount(0);
 state.scopeMode=null;await page.getByRole('button',{name:'Freigaben erneut prüfen',exact:true}).click();
 await page.getByRole('navigation',{name:'Teambereiche'}).getByRole('button',{name:'Lernhub',exact:true}).click();
 await expect(page.getByRole('button',{name:'Videostudio',exact:true})).toBeVisible();
 await expect(page.getByRole('region',{name:'Lokale Aufnahme sichern'})).toHaveCount(0);
 expect(state.calls.some(c=>c.name==='prepare_learning_video')).toBe(false);
});
test('camera denial is explained and file upload remains available',async({page})=>{
 await page.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('denied','NotAllowedError');};});await videoBackend(page);const d=await openStudio(page);await d.getByRole('button',{name:'Video aufnehmen / hochladen',exact:true}).click();await d.getByRole('button',{name:'Kamera einschalten',exact:true}).click();await expect(d.getByRole('alert')).toContainText('nicht freigegeben');await d.getByLabel('Videodatei wählen',{exact:true}).setInputFiles({name:'stattdessen.mp4',mimeType:'video/mp4',buffer:Buffer.alloc(32)});await expect(d.getByLabel('Vorschau deiner Videodatei')).toBeVisible();
});
test('failed final confirmation preserves the file and retries finalization without uploading twice',async({page})=>{
 const state=await videoBackend(page,{failFinish:true});const d=await openStudio(page);await chooseVideo(page,d);await d.getByRole('button',{name:'Video hochladen',exact:true}).click();await expect(d.getByRole('alert')).toBeVisible();await expect(d.getByLabel('Vorschau deiner Videodatei')).toBeVisible();expect(state.videos[0].state).toBe('uploading');await expect(d.getByText('Video gespeichert. Du kannst es jetzt einer Lektion zuordnen.')).toHaveCount(0);
 state.failFinish=false;await d.getByRole('button',{name:'Upload fortsetzen',exact:true}).click();await expect(d.getByRole('status').filter({hasText:'Video gespeichert.'})).toBeVisible();expect(state.calls.filter(c=>c.path==='/storage/v1/upload/resumable'&&c.method==='POST')).toHaveLength(1);
});
test('a saved video can be chosen in a new course together with mixed examination questions',async({page})=>{
 const state=await videoBackend(page,{withVideo:true});await page.goto('/tests/workspace.html?start=learning');await page.getByRole('button',{name:'Kurs erstellen',exact:true}).click();const editor=page.getByRole('dialog',{name:'Neuen Kurs erstellen',exact:true});await editor.getByRole('button',{name:'Testvorlage einsetzen'}).click();await editor.getByRole('button',{name:'Video aufnehmen / auswählen'}).first().click();const picker=page.getByRole('dialog',{name:'Video für die Lektion auswählen'});await picker.getByRole('button',{name:'Dieses Video verwenden'}).click();await expect(picker).toHaveCount(0);
 await editor.getByLabel('Bestehensgrenze in Prozent').fill('60');await editor.getByLabel('Fragetyp für Frage 1').selectOption('multiple');await editor.getByRole('checkbox',{name:'Antwort 1 ist richtig',exact:true}).check();await editor.getByRole('checkbox',{name:'Antwort 2 ist richtig',exact:true}).check();await editor.getByLabel('Fragetyp für Frage 2').selectOption('text');await editor.getByLabel('Erwartete kurze Antwort für Frage 2').fill('Patrick Walter');await editor.getByRole('button',{name:'Kurs auf dem Server speichern'}).click();await expect(editor).toHaveCount(0);
 const save=state.calls.find(c=>c.name==='save_learning_course').body;expect(save.p_lessons[0].video_id).toBe(videoId);expect(save.p_questions[0].type).toBe('multiple');expect(save.p_questions[1].type).toBe('text');expect(save.p_answers).toEqual([[0,1],'Patrick Walter']);expect(save.p_pass_percent).toBe(60);expect(save.p_questions.some(q=>q.answer)).toBe(false);
});
test('assigned learners receive a signed video URL and submit typed exam answers only after the lesson',async({page})=>{
 const state=await videoBackend(page,{role:'employee',assigned:true,withVideo:true,quiz:true});await page.goto('/tests/workspace.html?start=learning');await expect(page.getByRole('button',{name:'Videostudio',exact:true})).toHaveCount(0);await page.getByRole('button',{name:/Videokurs 0\/1/}).click();await expect(page.getByRole('button',{name:'Quiz auswerten',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Video laden',exact:true}).click();await expect(page.getByLabel('Gerät kennenlernen',{exact:true}).filter({has:page.locator('source')})).toHaveCount(0);await expect(page.locator('.course-video-player video')).toHaveAttribute('src',/token=simulated-read-token/);expect(state.calls.find(c=>c.path.startsWith('/storage/v1/object/sign/')).body.expiresIn).toBe(600);
 await page.getByRole('button',{name:'Lektion als gelesen bestätigen',exact:true}).click();await page.getByRole('radio',{name:'Nachher',exact:true}).check();await page.getByRole('checkbox',{name:'Prüfen',exact:true}).check();await page.getByRole('checkbox',{name:'Dokumentieren',exact:true}).check();await page.getByLabel('Antwort zu Frage 3').fill('Patrick Walter');await page.getByRole('button',{name:'Quiz auswerten',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'3/3 richtig'})).toContainText('Bestanden.');expect(state.calls.find(c=>c.name==='submit_learning_quiz').body.p_answers).toEqual([1,[0,1],'Patrick Walter']);
});
test('an assigned course rejects a video replacement visibly inside the picker',async({page})=>{
 await videoBackend(page,{assigned:true,withVideo:true});await page.goto('/tests/workspace.html?start=learning');await page.getByRole('button',{name:/Videokurs 0\/1/}).click();await page.getByRole('button',{name:'Video wechseln',exact:true}).click();const d=page.getByRole('dialog',{name:'Video für die Lektion auswählen'});await d.getByRole('button',{name:'Dieses Video verwenden'}).click();await expect(d.getByRole('alert')).toContainText('bereits zugewiesen');
});
test('removal failure stays visible and never claims a video was removed',async({page})=>{
 const state=await videoBackend(page,{withVideo:true,failDelete:true});state.videos[0].used_count=0;const d=await openStudio(page);await d.getByRole('button',{name:'Video löschen',exact:true}).click();await d.getByRole('button',{name:'Endgültig entfernen',exact:true}).click();await expect(d.getByRole('alert')).toBeVisible();await expect(d.getByText('Video entfernt.',{exact:true})).toHaveCount(0);expect(state.videos).toHaveLength(1);expect(state.calls.some(c=>c.name==='finish_delete_learning_video')).toBe(false);
});
test('video studio and course question editor retain the hub design on mobile without overflow',async({page})=>{
 await page.setViewportSize({width:390,height:844});await videoBackend(page);const d=await openStudio(page);await chooseVideo(page,d);expect(await d.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);await page.screenshot({path:'test-results/video-studio-mobile.png'});await page.keyboard.press('Escape');await page.getByRole('dialog',{name:'Videostudio schließen?',exact:true}).getByRole('button',{name:'Auswahl verwerfen und schließen',exact:true}).click();await expect(d).toHaveCount(0);await page.getByRole('button',{name:'Kurs erstellen',exact:true}).click();const editor=page.getByRole('dialog',{name:'Neuen Kurs erstellen'});await editor.getByLabel('Fragetyp für Frage 1').selectOption('multiple');expect(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);await page.screenshot({path:'test-results/video-course-exam-mobile.png'});
});
test('missing video migration leaves existing courses usable and gives the exact SQL setup link',async({page})=>{
 await videoBackend(page,{missing:true});await page.goto('/tests/workspace.html?start=learning');await expect(page.getByRole('link',{name:'011_course_videos.sql öffnen'})).toHaveAttribute('href',/011_course_videos.sql/);await expect(page.getByRole('button',{name:'Videostudio',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:/Videokurs/})).toBeVisible();
});
test('interrupting a chunked upload allows the same file to resume without creating another video',async({page})=>{
 const state=await videoBackend(page);state.waitPatch=true;const d=await openStudio(page);await chooseVideo(page,d,{size:8*1024*1024});await d.getByRole('button',{name:'Video hochladen',exact:true}).click();await expect.poll(()=>!!state.releasePatch).toBe(true);await d.getByRole('button',{name:'Upload unterbrechen',exact:true}).click();await expect(d.getByRole('button',{name:'Upload fortsetzen',exact:true})).toBeVisible();state.waitPatch=false;state.releasePatch();await d.getByRole('button',{name:'Upload fortsetzen',exact:true}).click();await expect(d.getByRole('status').filter({hasText:'Video gespeichert.'})).toBeVisible();expect(state.videos).toHaveLength(1);expect(state.calls.filter(c=>c.path==='/storage/v1/upload/resumable'&&c.method==='POST')).toHaveLength(1);
});
test('closing a camera preview releases every device track',async({page})=>{
 await page.addInitScript(()=>{window.__streams=[];const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async options=>{const s=await original(options);window.__streams.push(s);return s;};});await videoBackend(page);const d=await openStudio(page);await d.getByRole('button',{name:'Video aufnehmen / hochladen',exact:true}).click();await d.getByRole('button',{name:'Kamera einschalten',exact:true}).click();await expect(d.getByLabel('Kameravorschau')).toBeVisible();await d.getByRole('button',{name:'Fenster schließen',exact:true}).click();await expect.poll(()=>page.evaluate(()=>window.__streams.length>0&&window.__streams.every(s=>s.getTracks().every(t=>t.readyState==='ended')))).toBe(true);
});

function pendingVideo(state){const pendingId=id(1803);const video={id:pendingId,title:'Unfertige Geräte-Einweisung',created_by:sharedIds.user,studio_id:null,file_name:'original-einweisung.mp4',mime_type:'video/mp4',file_size:32,object_path:`${sharedIds.user}/${pendingId}/original.mp4`,state:'uploading',used_count:0,created_at:'2026-11-06T10:00:00Z'};state.videos.push(video);return video;}
test('incomplete uploads show the original filename and Berlin timestamp without changing the server record',async({page})=>{
 const state=await videoBackend(page);pendingVideo(state);const d=await openStudio(page);await expect(d.getByText('original-einweisung.mp4',{exact:true})).toBeVisible();await expect(d.getByText(/Angelegt: 06\.11\.26, 11:00:00/)).toBeVisible();await expect(d.getByRole('button',{name:'Upload-Abschluss prüfen',exact:true})).toBeVisible();expect(state.calls.some(c=>c.name==='finish_learning_video'||c.name==='prepare_delete_learning_video')).toBe(false);
});
test('a completed storage upload can be confirmed without selecting or uploading the original file again',async({page})=>{
 const state=await videoBackend(page);const v=pendingVideo(state);state.tus.set('existing-upload',{size:32,offset:32,metadata:{objectName:v.object_path}});const d=await openStudio(page);await d.getByRole('button',{name:'Upload-Abschluss prüfen',exact:true}).click();await expect(d.getByRole('status').filter({hasText:'jetzt bereit'})).toBeVisible();expect(v.state).toBe('ready');expect(state.calls.filter(c=>c.name==='finish_learning_video')).toHaveLength(1);expect(state.calls.some(c=>c.name==='prepare_learning_video'||c.path.includes('/upload/resumable')||c.method==='DELETE')).toBe(false);
});
test('missing bytes never report a completed upload and the original file can then resume the same entry',async({page})=>{
 const state=await videoBackend(page);const v=pendingVideo(state);const d=await openStudio(page);await d.getByRole('button',{name:'Upload-Abschluss prüfen',exact:true}).click();await expect(d.getByRole('alert')).toContainText('noch nicht vollständig');expect(v.state).toBe('uploading');await expect(d.getByText(/jetzt bereit/)).toHaveCount(0);await d.getByRole('button',{name:'Fortsetzen',exact:true}).click();const capture=d.locator('.video-capture');await expect(capture.getByText('original-einweisung.mp4',{exact:true})).toBeVisible();await capture.getByLabel('Videodatei wählen',{exact:true}).setInputFiles({name:'other.mp4',mimeType:'video/mp4',buffer:Buffer.alloc(32,1)});await expect(capture.getByRole('alert')).toContainText('ursprüngliche Videodatei');await capture.getByLabel('Videodatei wählen',{exact:true}).setInputFiles({name:v.file_name,mimeType:v.mime_type,buffer:Buffer.alloc(32,1)});await capture.getByRole('button',{name:'Upload fortsetzen',exact:true}).click();await expect(d.getByRole('status').filter({hasText:'Video gespeichert.'})).toBeVisible();await expect(d.getByRole('alert')).toHaveCount(0);expect(state.videos).toHaveLength(1);expect(state.calls.some(c=>c.name==='prepare_learning_video')).toBe(false);
});
test('canceling removal does not change a video or call either deletion phase',async({page})=>{
 const state=await videoBackend(page);const v=pendingVideo(state);const d=await openStudio(page);await d.getByRole('button',{name:'Upload entfernen',exact:true}).click();const review=d.getByRole('group',{name:'Entfernung prüfen: '+v.title,exact:true});await expect(review.getByText(v.file_name,{exact:true})).toBeVisible();expect(state.calls.some(c=>c.name==='prepare_delete_learning_video'||c.method==='DELETE')).toBe(false);await review.getByRole('button',{name:'Abbrechen',exact:true}).click();await expect(review).toHaveCount(0);expect(v.state).toBe('uploading');expect(state.videos).toHaveLength(1);
});
test('confirmed removal affects exactly the reviewed upload and preserves other entries',async({page})=>{
 const state=await videoBackend(page,{withVideo:true});const v=pendingVideo(state);const d=await openStudio(page);await d.getByRole('button',{name:'Upload entfernen',exact:true}).click();await d.getByRole('group',{name:'Entfernung prüfen: '+v.title,exact:true}).getByRole('button',{name:'Endgültig entfernen',exact:true}).click();await expect(d.getByRole('status').filter({hasText:'Video entfernt.'})).toBeVisible();expect(state.videos.map(v=>v.title)).toEqual(['Geräte erklären']);expect(state.calls.filter(c=>c.name==='prepare_delete_learning_video'||c.name==='finish_delete_learning_video').map(c=>c.body.p_video)).toEqual([v.id,v.id]);
});
test('a new course use discovered after the removal review prevents storage deletion',async({page})=>{
 const state=await videoBackend(page,{withVideo:true});const v=state.videos[0];v.used_count=0;const d=await openStudio(page);await d.getByRole('button',{name:'Video löschen',exact:true}).click();v.used_count=1;await d.getByRole('button',{name:'Endgültig entfernen',exact:true}).click();await expect(d.getByRole('alert')).toContainText('bereits in einem Kurs');expect(v.state).toBe('ready');expect(state.calls.some(c=>c.method==='DELETE'||c.name==='finish_delete_learning_video')).toBe(false);
});
test('removal from the resumed capture also requires a review and cancellation preserves the selected file',async({page})=>{
 const state=await videoBackend(page);const v=pendingVideo(state);const d=await openStudio(page);await d.getByRole('button',{name:'Fortsetzen',exact:true}).click();const capture=d.locator('.video-capture');await capture.getByLabel('Videodatei wählen',{exact:true}).setInputFiles({name:v.file_name,mimeType:v.mime_type,buffer:Buffer.alloc(32,1)});await capture.getByRole('button',{name:'Unvollständigen Upload entfernen',exact:true}).click();const review=capture.getByRole('group',{name:'Entfernung prüfen: '+v.title,exact:true});await review.getByRole('button',{name:'Abbrechen',exact:true}).click();await expect(capture.getByLabel('Vorschau deiner Videodatei',{exact:true})).toBeVisible();expect(state.calls.some(c=>c.name==='prepare_delete_learning_video'||c.method==='DELETE')).toBe(false);await capture.getByRole('button',{name:'Unvollständigen Upload entfernen',exact:true}).click();await capture.getByRole('button',{name:'Endgültig entfernen',exact:true}).click();await expect(d.getByText('Unfertige Geräte-Einweisung',{exact:true})).toHaveCount(0);expect(state.videos).toHaveLength(0);
});
test('pending-upload details and removal review fit the mobile dialog',async({page})=>{
 await page.setViewportSize({width:390,height:844});const state=await videoBackend(page);const v=pendingVideo(state);const d=await openStudio(page);await d.getByRole('button',{name:'Upload entfernen',exact:true}).click();const review=d.getByRole('group',{name:'Entfernung prüfen: '+v.title,exact:true});await expect(review).toBeVisible();expect(await d.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);await review.getByRole('button',{name:'Abbrechen',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:'test-results/video-removal-mobile.png'});expect(state.calls.some(c=>c.name==='prepare_delete_learning_video')).toBe(false);
});
test('server confirmation closes the matching resume editor after a completed transfer',async({page})=>{
 const state=await videoBackend(page);const v=pendingVideo(state);state.tus.set('existing',{size:32,offset:32,metadata:{objectName:v.object_path}});const d=await openStudio(page);await d.getByRole('button',{name:'Fortsetzen',exact:true}).click();await expect(d.locator('.video-capture')).toBeVisible();await d.getByRole('button',{name:'Upload-Abschluss prüfen',exact:true}).click();await expect(d.getByRole('status').filter({hasText:'jetzt bereit'})).toBeVisible();await expect(d.locator('.video-capture')).toHaveCount(0);await expect(d.getByRole('button',{name:'Fenster schließen',exact:true})).toBeEnabled();
});
test('confirming another upload preserves a local unsaved video draft',async({page})=>{
 const state=await videoBackend(page);const v=pendingVideo(state);state.tus.set('existing',{size:32,offset:32,metadata:{objectName:v.object_path}});const d=await openStudio(page);await chooseVideo(page,d,{name:'neuer-entwurf.mp4'});await expect(d.getByLabel('Vorschau deiner Videodatei',{exact:true})).toBeVisible();await d.getByRole('button',{name:'Upload-Abschluss prüfen',exact:true}).click();await expect(d.getByRole('status').filter({hasText:'jetzt bereit'})).toBeVisible();await expect(d.getByLabel('Vorschau deiner Videodatei',{exact:true})).toBeVisible();await expect(d.locator('.video-local-preview')).toContainText('neuer-entwurf.mp4');expect(state.calls.some(c=>c.name==='prepare_learning_video')).toBe(false);
});

test('video card surface opens the preview without changing or automatically loading the original',async({page})=>{
 const state=await videoBackend(page,{withVideo:true});const d=await openStudio(page);const card=d.locator('.video-library-item').first();await card.getByRole('button',{name:'Geräte erklären als Video öffnen'}).click();await expect(card.getByRole('button',{name:'Video laden',exact:true})).toBeVisible();expect(state.calls.some(c=>c.name==='finish_learning_video'||c.name==='prepare_delete_learning_video'||c.name==='prepare_learning_video')).toBe(false);expect(state.videos[0].state).toBe('ready');
});
test('opening another pending video card preserves a locally selected draft',async({page})=>{
 const state=await videoBackend(page);pendingVideo(state);const d=await openStudio(page);await chooseVideo(page,d,{name:'eigener-entwurf.mp4'});await d.getByLabel('Videotitel',{exact:true}).fill('Eigener Entwurf');await d.getByRole('button',{name:'Unfertige Geräte-Einweisung als Video öffnen'}).click();const info=page.getByRole('dialog',{name:'Unfertige Geräte-Einweisung',exact:true});await expect(info).toContainText('Unvollständiger Upload');await page.keyboard.press('Escape');await expect(info).toHaveCount(0);await expect(d).toBeVisible();await expect(d.getByLabel('Videotitel',{exact:true})).toHaveValue('Eigener Entwurf');await expect(d.getByLabel('Vorschau deiner Videodatei')).toBeVisible();expect(state.calls.some(c=>c.name==='prepare_learning_video'||c.name==='finish_learning_video')).toBe(false);
});


test('resuming another upload requires a choice and cancelling preserves the local video and title',async({page})=>{
 const state=await videoBackend(page);const pending=pendingVideo(state);const d=await openStudio(page);await chooseVideo(page,d,{name:'lokal-behalten.mp4'});await d.getByLabel('Videotitel',{exact:true}).fill('Meinen Entwurf behalten');const url=await d.getByLabel('Vorschau deiner Videodatei').getAttribute('src');
 await d.getByRole('button',{name:'Fortsetzen',exact:true}).click();const review=page.getByRole('dialog',{name:'Geöffnete Videoauswahl wechseln?',exact:true});await expect(review).toContainText(pending.title);await review.getByRole('button',{name:'Geöffnete Auswahl behalten'}).click();await expect(review).toHaveCount(0);await expect(d.getByLabel('Videotitel',{exact:true})).toHaveValue('Meinen Entwurf behalten');await expect(d.getByLabel('Vorschau deiner Videodatei')).toHaveAttribute('src',url);
 await d.getByRole('button',{name:'Fortsetzen',exact:true}).click();await review.getByRole('button',{name:'Auswahl verwerfen und wechseln'}).click();await expect(d.locator('.video-pending-context').first()).toContainText(pending.title);await expect(d.getByLabel('Vorschau deiner Videodatei')).toHaveCount(0);expect(state.videos).toHaveLength(1);expect(state.calls.some(c=>['prepare_learning_video','finish_learning_video','prepare_delete_learning_video','finish_delete_learning_video'].includes(c.name))).toBe(false);
});
test('a selected original of an existing upload stays intact when a new capture switch is cancelled',async({page})=>{
 const state=await videoBackend(page);const pending=pendingVideo(state);const d=await openStudio(page);await d.getByRole('button',{name:'Fortsetzen',exact:true}).click();await d.locator('.video-capture').getByLabel('Videodatei wählen',{exact:true}).setInputFiles({name:pending.file_name,mimeType:pending.mime_type,buffer:Buffer.alloc(pending.file_size,1)});const url=await d.getByLabel('Vorschau deiner Videodatei').getAttribute('src');
 await d.getByRole('button',{name:'Video aufnehmen / hochladen',exact:true}).click();const review=page.getByRole('dialog',{name:'Geöffnete Videoauswahl wechseln?',exact:true});await expect(review).toBeVisible();await page.keyboard.press('Escape');await expect(review).toHaveCount(0);await expect(d.getByLabel('Vorschau deiner Videodatei')).toHaveAttribute('src',url);await expect(d.locator('.video-capture .video-pending-context')).toContainText(pending.title);
 await d.getByRole('button',{name:'Video aufnehmen / hochladen',exact:true}).click();await review.getByRole('button',{name:'Auswahl verwerfen und wechseln'}).click();await expect(d.locator('.video-capture .video-pending-context')).toHaveCount(0);await expect(d.getByLabel('Vorschau deiner Videodatei')).toHaveCount(0);expect(state.videos[0]).toMatchObject({id:pending.id,state:'uploading'});expect(state.calls.some(c=>c.name==='prepare_delete_learning_video')).toBe(false);
});
test('switching away from an unsaved browser recording preserves it until explicitly discarded',async({page})=>{
 const state=await videoBackend(page);pendingVideo(state);const d=await openStudio(page);await d.getByRole('button',{name:'Video aufnehmen / hochladen',exact:true}).click();await d.getByRole('button',{name:'Kamera einschalten',exact:true}).click();await d.getByRole('button',{name:'Aufnahme starten',exact:true}).click();await page.waitForTimeout(1200);await d.getByRole('button',{name:'Aufnahme stoppen',exact:true}).click();await expect(d.getByLabel('Vorschau deiner Videodatei')).toBeVisible();const url=await d.getByLabel('Vorschau deiner Videodatei').getAttribute('src');await d.getByRole('button',{name:'Fortsetzen',exact:true}).click();const review=page.getByRole('dialog',{name:'Geöffnete Videoauswahl wechseln?',exact:true});await review.getByRole('button',{name:'Geöffnete Auswahl behalten'}).click();await expect(d.getByLabel('Vorschau deiner Videodatei')).toHaveAttribute('src',url);await expect(d.getByLabel('Videotitel',{exact:true})).toHaveValue('Neue Videoaufnahme');expect(state.calls.some(c=>c.name==='prepare_learning_video'||c.name==='prepare_delete_learning_video')).toBe(false);
});


test('reopening the ticket of an interrupted new upload keeps its selected original without a discard prompt',async({page})=>{
 const state=await videoBackend(page,{failFinish:true});const d=await openStudio(page);await chooseVideo(page,d,{name:'noch-offen.mp4'});await d.getByLabel('Videotitel',{exact:true}).fill('Noch offener Entwurf');const url=await d.getByLabel('Vorschau deiner Videodatei').getAttribute('src');await d.getByRole('button',{name:'Video hochladen',exact:true}).click();await expect(d.getByRole('button',{name:'Upload fortsetzen',exact:true})).toBeVisible();expect(state.videos).toHaveLength(1);await d.getByRole('button',{name:'Bibliothek aktualisieren',exact:true}).click();await d.getByRole('button',{name:'Fortsetzen',exact:true}).click();await expect(page.getByRole('dialog',{name:'Geöffnete Videoauswahl wechseln?',exact:true})).toHaveCount(0);await expect(d.getByLabel('Videotitel',{exact:true})).toHaveValue('Noch offener Entwurf');await expect(d.getByLabel('Vorschau deiner Videodatei')).toHaveAttribute('src',url);expect(state.calls.filter(c=>c.name==='prepare_learning_video')).toHaveLength(1);
});


test('a new capture after an interrupted new upload gets a fresh editor only after confirmation',async({page})=>{
 const state=await videoBackend(page,{failFinish:true});const d=await openStudio(page);await chooseVideo(page,d,{name:'alter-entwurf.mp4'});await d.getByLabel('Videotitel',{exact:true}).fill('Unterbrochene Aufnahme');await d.getByRole('button',{name:'Video hochladen',exact:true}).click();await expect(d.getByRole('button',{name:'Upload fortsetzen',exact:true})).toBeVisible();const original=state.videos[0];const url=await d.getByLabel('Vorschau deiner Videodatei').getAttribute('src');await d.getByRole('button',{name:'Video aufnehmen / hochladen',exact:true}).click();const review=page.getByRole('dialog',{name:'Geöffnete Videoauswahl wechseln?',exact:true});await expect(review).toBeVisible();await page.keyboard.press('Escape');await expect(d.getByLabel('Vorschau deiner Videodatei')).toHaveAttribute('src',url);await d.getByRole('button',{name:'Video aufnehmen / hochladen',exact:true}).click();await review.getByRole('button',{name:'Auswahl verwerfen und wechseln'}).click();await expect(d.locator('.video-capture .video-pending-context')).toHaveCount(0);await expect(d.getByLabel('Vorschau deiner Videodatei')).toHaveCount(0);await expect(d.getByRole('button',{name:'Kamera einschalten',exact:true})).toBeVisible();expect(state.videos).toHaveLength(1);expect(state.videos[0]).toMatchObject({id:original.id,state:'uploading'});expect(state.calls.filter(c=>c.name==='prepare_learning_video')).toHaveLength(1);expect(state.calls.some(c=>c.name==='prepare_delete_learning_video'||c.name==='finish_delete_learning_video')).toBe(false);
});

test('discarding a local file leaves a usable editor without a render error',async({page})=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));const state=await videoBackend(page);const d=await openStudio(page);await chooseVideo(page,d,{name:'lokal-verwerfen.mp4'});
 await expect(d.getByLabel('Vorschau deiner Videodatei')).toBeVisible();await d.getByRole('button',{name:'Auswahl verwerfen',exact:true}).click();await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));expect(errors).toEqual([]);
 await expect(d.getByLabel('Vorschau deiner Videodatei')).toHaveCount(0);await expect(d.getByRole('button',{name:'Kamera einschalten',exact:true})).toBeEnabled();
 await d.getByLabel('Videodatei wählen',{exact:true}).setInputFiles({name:'neue-datei.mp4',mimeType:'video/mp4',buffer:Buffer.alloc(17,2)});await expect(d.getByLabel('Vorschau deiner Videodatei')).toBeVisible();expect(errors).toEqual([]);expect(state.videos).toHaveLength(0);
});

test('starting a recording after a local file does not render a stale file preview or crash',async({page})=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));const state=await videoBackend(page);const d=await openStudio(page);await chooseVideo(page,d);
 await d.getByRole('button',{name:'Kamera einschalten',exact:true}).click();await d.getByRole('button',{name:'Aufnahme starten',exact:true}).click();await expect(d.getByLabel('Vorschau deiner Videodatei')).toHaveCount(0);
 await expect(d.getByRole('button',{name:'Aufnahme stoppen',exact:true})).toBeVisible();await page.waitForTimeout(1200);await d.getByRole('button',{name:'Aufnahme stoppen',exact:true}).click();await expect(d.getByLabel('Vorschau deiner Videodatei')).toBeVisible();expect(errors).toEqual([]);expect(state.calls.some(c=>c.name==='prepare_learning_video')).toBe(false);
});

test('closing the library protects the selected file, title and studio until explicit discard',async({page})=>{
 const state=await videoBackend(page);const d=await openStudio(page);await chooseVideo(page,d,{name:'nicht-verlieren.mp4'});await d.getByLabel('Videotitel',{exact:true}).fill('Lokaler Prüfentwurf');await d.getByLabel('Freigabe für Studio').selectOption(sharedIds.studio);
 const preview=d.getByLabel('Vorschau deiner Videodatei'),url=await preview.getAttribute('src');
 await d.getByRole('button',{name:'Fenster schließen',exact:true}).click();const review=page.getByRole('dialog',{name:'Videostudio schließen?',exact:true});await expect(review).toBeVisible();await review.getByRole('button',{name:'Geöffnete Auswahl behalten',exact:true}).click();await expect(review).toHaveCount(0);
 await page.keyboard.press('Escape');await expect(review).toBeVisible();await page.keyboard.press('Escape');await expect(review).toHaveCount(0);await expect(preview).toHaveAttribute('src',url);await expect(d.getByLabel('Videotitel',{exact:true})).toHaveValue('Lokaler Prüfentwurf');await expect(d.getByLabel('Freigabe für Studio')).toHaveValue(sharedIds.studio);
 expect(await preview.evaluate(async video=>(await(await fetch(video.src)).arrayBuffer()).byteLength)).toBe(32);
 await d.getByRole('button',{name:'Fenster schließen',exact:true}).click();await review.getByRole('button',{name:'Auswahl verwerfen und schließen',exact:true}).click();await expect(d).toHaveCount(0);expect(state.calls.some(c=>['prepare_learning_video','finish_learning_video','prepare_delete_learning_video','finish_delete_learning_video'].includes(c.name))).toBe(false);
});

test('choosing a stored video waits for explicit discard and does not save the new course',async({page})=>{
 const state=await videoBackend(page,{withVideo:true});await page.goto('/tests/workspace.html?start=learning');await page.getByRole('button',{name:'Kurs erstellen',exact:true}).click();const editor=page.getByRole('dialog',{name:'Neuen Kurs erstellen',exact:true});await editor.getByRole('button',{name:'Testvorlage einsetzen',exact:true}).click();await editor.getByRole('button',{name:'Video aufnehmen / auswählen'}).first().click();const picker=page.getByRole('dialog',{name:'Video für die Lektion auswählen',exact:true});await chooseVideo(page,picker,{name:'ungespeicherter-kurs.mp4'});await picker.getByLabel('Videotitel',{exact:true}).fill('Eigenes Kursvideo');const url=await picker.getByLabel('Vorschau deiner Videodatei').getAttribute('src');
 await picker.getByRole('button',{name:'Dieses Video verwenden',exact:true}).click();const review=page.getByRole('dialog',{name:'Gespeichertes Video verwenden?',exact:true});await expect(review).toBeVisible();await review.getByRole('button',{name:'Geöffnete Auswahl behalten',exact:true}).click();await expect(picker.getByLabel('Vorschau deiner Videodatei')).toHaveAttribute('src',url);await expect(editor.locator('.video-lesson-attachment').first()).not.toContainText('Video: Geräte erklären');
 await picker.getByRole('button',{name:'Dieses Video verwenden',exact:true}).click();await review.getByRole('button',{name:'Auswahl verwerfen und Video verwenden',exact:true}).click();await expect(picker).toHaveCount(0);await expect(editor.locator('.video-lesson-attachment').first()).toContainText('Video: Geräte erklären');expect(state.calls.some(c=>['save_learning_course','attach_learning_video','prepare_learning_video','prepare_delete_learning_video','finish_delete_learning_video'].includes(c.name))).toBe(false);expect(state.videos).toHaveLength(1);
});

test('a rejected confirmed video assignment leaves the still-open local draft intact',async({page})=>{
 const state=await videoBackend(page,{assigned:true,withVideo:true});await page.goto('/tests/workspace.html?start=learning');await page.getByRole('button',{name:/Videokurs 0\/1/}).click();await page.getByRole('button',{name:'Video wechseln',exact:true}).click();const picker=page.getByRole('dialog',{name:'Video für die Lektion auswählen',exact:true});await chooseVideo(page,picker,{name:'behalten-bei-fehler.mp4'});await picker.getByLabel('Videotitel',{exact:true}).fill('Bitte erhalten');const url=await picker.getByLabel('Vorschau deiner Videodatei').getAttribute('src');
 await picker.getByRole('button',{name:'Dieses Video verwenden',exact:true}).click();const review=page.getByRole('dialog',{name:'Gespeichertes Video verwenden?',exact:true});expect(state.calls.filter(c=>c.name==='attach_learning_video')).toHaveLength(0);await review.getByRole('button',{name:'Auswahl verwerfen und Video verwenden',exact:true}).click();await expect(review).toHaveCount(0);await expect(picker.getByRole('alert')).toContainText('bereits zugewiesen');await expect(picker.getByLabel('Vorschau deiner Videodatei')).toHaveAttribute('src',url);await expect(picker.getByLabel('Videotitel',{exact:true})).toHaveValue('Bitte erhalten');expect(state.calls.filter(c=>c.name==='attach_learning_video')).toHaveLength(1);expect(state.calls.some(c=>['prepare_learning_video','prepare_delete_learning_video','finish_delete_learning_video'].includes(c.name))).toBe(false);
});
