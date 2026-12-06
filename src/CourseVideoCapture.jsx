import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Camera,Download,Pause,Square,Upload,Video,X} from 'lucide-react';
import {usePermissions} from './team-permissions';
import VideoFileDetails,{VideoRemovalReview} from './VideoFileDetails';
import {maxRecordingSeconds,maxVideoBytes,recorderMime,recordingTime,removeCourseVideo,uploadCourseVideo,validateVideo,videoError,videoMime,videoRpc,videoSize} from './course-video-model';
export default function CourseVideoCapture({client,profile,sites,resumeVideo,onComplete,onBusy,onTicket,onDraftChange}){
 const [mode,setMode]=useState('idle'),[file,setFile]=useState(null),[url,setUrl]=useState(''),[title,setTitle]=useState(resumeVideo?.title||''),[site,setSite]=useState(resumeVideo?.studio_id|| (profile.role==='admin'?'':sites[0]?.id||'')),[facing,setFacing]=useState('environment'),[audio,setAudio]=useState(true),[seconds,setSeconds]=useState(0),[progress,setProgress]=useState(0),[error,setError]=useState(''),[notice,setNotice]=useState(''),[pending,setPending]=useState(resumeVideo||null);
 const [reviewRemoval,setReviewRemoval]=useState(false);
 const {registerVideoDraft}=usePermissions();
 const cameraFiles=useRef(new WeakSet());
 const recordingDraft=useRef(null),fileTokens=useRef(new WeakMap()),prepareAttempt=useRef(null);
 const camera=useRef(null),stream=useRef(null),recorder=useRef(null),timer=useRef(null),chunks=useRef([]),live=useRef(true),generation=useRef(0),discardRecording=useRef(false),started=useRef(0),uploader=useRef(null),operation=useRef(false),ticket=useRef(resumeVideo||null),nonce=useRef(resumeVideo?.id||crypto.randomUUID());
 const capturing=mode==='recording',uploading=mode==='uploading',busy=capturing||uploading||mode==='opening'||mode==='deleting';
 useLayoutEffect(()=>{if(file&&cameraFiles.current.has(file))return registerVideoDraft?.(file,site);},[file,site,registerVideoDraft]);
 useEffect(()=>{onBusy?.(busy);},[busy,onBusy]);
 useEffect(()=>{onDraftChange?.(!!file);return()=>onDraftChange?.(false);},[file,onDraftChange]);
 useEffect(()=>{onTicket?.(pending?.id||null);return()=>onTicket?.(null);},[pending?.id,onTicket]);
 // Bind only an actually submitted prepare intent; recording's temporary null
 // file must not discard the identity of the original restored by 1Y.
 function preparePayload(value,metadata){
  let fileToken=fileTokens.current.get(value);
  if(!fileToken){fileToken=Symbol();fileTokens.current.set(value,fileToken);}
  const tuple=[metadata.p_title,metadata.p_studio,metadata.p_file_name,metadata.p_mime_type,metadata.p_file_size],previous=prepareAttempt.current;
  if(previous&&previous.nonce===nonce.current&&(previous.fileToken!==fileToken||tuple.some((part,index)=>part!==previous.tuple[index])))nonce.current=crypto.randomUUID();
  const attempt={fileToken,tuple,nonce:nonce.current};prepareAttempt.current=attempt;
  return {...metadata,p_nonce:attempt.nonce};
 }
 function forgetPrepareAttempt(){prepareAttempt.current=null;fileTokens.current=new WeakMap();}
 function release(){stream.current?.getTracks().forEach(track=>track.stop());stream.current=null;if(camera.current)camera.current.srcObject=null;}
 function cancelRecording(){discardRecording.current=true;clearInterval(timer.current);const current=recorder.current;recorder.current=null;if(current?.state==='recording')current.stop();release();chunks.current=[];}
 function restoreRecordingDraft(){
  const previous=recordingDraft.current;recordingDraft.current=null;
  if(!live.current)return;
  if(previous){setFile(previous.file);setTitle(previous.title);setSite(previous.site);setMode('preview');setNotice('Deine vorherige Videoauswahl wurde beibehalten.');}
  else setMode('idle');
 }
 useEffect(()=>{live.current=true;return()=>{live.current=false;generation.current++;recordingDraft.current=null;forgetPrepareAttempt();uploader.current?.abort();cancelRecording();};},[]);
 useEffect(()=>{if(!file){setUrl('');return;}const next=URL.createObjectURL(file);setUrl(next);return()=>URL.revokeObjectURL(next);},[file]);
 useEffect(()=>{if(mode==='camera'&&camera.current&&stream.current){camera.current.srcObject=stream.current;void camera.current.play().catch(()=>{});}},[mode]);
 useEffect(()=>{const hide=()=>{if(document.visibilityState==='hidden'&&recorder.current?.state==='recording'){setNotice('Die Aufnahme wurde beim Verlassen des Fensters gestoppt. Prüfe die Vorschau.');stopRecording();}};document.addEventListener('visibilitychange',hide);return()=>document.removeEventListener('visibilitychange',hide);},[]);
 async function openCamera(){if(busy||ticket.current)return;const token=++generation.current;setError('');setNotice('');setMode('opening');release();try{
  if(!navigator.mediaDevices?.getUserMedia||!globalThis.MediaRecorder)throw {localMessage:'Dein Browser unterstützt hier keine direkte Aufnahme. Nutze „Handykamera öffnen“ oder wähle ein vorhandenes Video.'};
  const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facing},width:{ideal:1280,max:1280},height:{ideal:720,max:720},frameRate:{ideal:24,max:30}},audio});
  if(!live.current||token!==generation.current){next.getTracks().forEach(t=>t.stop());return;}stream.current=next;setMode('camera');
 }catch(e){if(live.current&&token===generation.current){setError(videoError(e));setMode(file?'preview':'idle');}}}
 function stopRecording(){clearInterval(timer.current);if(recorder.current?.state==='recording')recorder.current.stop();}
 function startRecording(){if(!stream.current||recorder.current?.state==='recording')return;setError('');setNotice('');chunks.current=[];discardRecording.current=false;let bytes=0;
  const token=++generation.current;recordingDraft.current=file?{file,title,site}:null;
  try{const mime=recorderMime();const next=new MediaRecorder(stream.current,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:1200000,audioBitsPerSecond:96000});recorder.current=next;started.current=Date.now();setSeconds(0);
   const current=()=>live.current&&token===generation.current&&recorder.current===next;
   next.ondataavailable=e=>{if(current()&&!discardRecording.current&&e.data?.size){chunks.current.push(e.data);bytes+=e.data.size;if(bytes>=maxVideoBytes-2*1024*1024){setNotice('Die Aufnahme wurde vor der Dateigrenze gestoppt.');stopRecording();}}};
   next.onerror=()=>{if(!current())return;cancelRecording();setError('Die Aufnahme wurde unterbrochen. Bitte erneut aufnehmen oder eine Videodatei wählen.');restoreRecordingDraft();};
   next.onstop=()=>{
    if(!current())return;
    clearInterval(timer.current);release();recorder.current=null;const recorded=chunks.current;chunks.current=[];
    if(discardRecording.current)return;
    const mime=(next.mimeType||recorded[0]?.type||'video/webm').split(';')[0],extension=mime==='video/mp4'?'mp4':'webm',result=new File(recorded,`Aufnahme-${new Date().toISOString().replace(/[:.]/g,'-')}.${extension}`,{type:mime});
    if(!result.size){setError('Die Aufnahme enthält keine Videodaten. Bitte erneut aufnehmen.');restoreRecordingDraft();return;}
    try{validateVideo(result);cameraFiles.current.add(result);recordingDraft.current=null;setFile(result);setMode('preview');if(!title)setTitle('Neue Videoaufnahme');}
    catch(e){setError(videoError(e));if(recordingDraft.current)restoreRecordingDraft();else{setFile(result);setMode('preview');if(!title)setTitle('Neue Videoaufnahme');}}
   };
   next.start(1000);if(!current())return;setFile(null);setMode('recording');timer.current=setInterval(()=>{if(!current())return;const elapsed=Math.floor((Date.now()-started.current)/1000);setSeconds(elapsed);if(elapsed>=maxRecordingSeconds){setNotice('Die maximale Aufnahmedauer von fünf Minuten ist erreicht.');stopRecording();}},250);
  }catch(e){if(live.current&&token===generation.current){cancelRecording();setError(videoError(e));restoreRecordingDraft();}}
 }
 function chooseFile(value){if(!value)return;try{validateVideo(value);const old=ticket.current;if(old&&(value.name!==old.file_name||value.size!==old.file_size||videoMime(value)!==old.mime_type))throw {localMessage:'Bitte wähle genau die ursprüngliche Videodatei dieses unvollständigen Uploads.'};release();if(!old)nonce.current=crypto.randomUUID();setFile(value);setReviewRemoval(false);setMode('preview');setError('');setNotice('');if(!title)setTitle(value.name.replace(/\.[^.]+$/,''));}catch(e){setError(videoError(e));}}
 async function upload(e){e.preventDefault();if(operation.current||!file)return;operation.current=true;setMode('uploading');setError('');setNotice('');uploader.current=new AbortController();try{
  validateVideo(file);const retry=!!ticket.current;
  if(!ticket.current){const result=await videoRpc(client,'prepare_learning_video',preparePayload(file,{p_title:title.trim(),p_studio:site||null,p_file_name:file.name,p_mime_type:videoMime(file),p_file_size:file.size}));ticket.current=result;if(live.current)setPending(result);}
  const current=ticket.current;let finished=current.state==='ready';
  if(retry&&!finished){try{await videoRpc(client,'finish_learning_video',{p_video:current.id});finished=true;}catch(e){if(e.code!=='23514')throw e;}}
  if(!finished){await uploadCourseVideo(client,file,current,{signal:uploader.current.signal,onProgress:p=>{if(live.current)setProgress(p);}});await videoRpc(client,'finish_learning_video',{p_video:current.id});}
  if(live.current){forgetPrepareAttempt();setNotice('Video vollständig hochgeladen und vom Server bestätigt.');setProgress(100);setMode('saved');setFile(null);onComplete({...current,state:'ready'});}
 }catch(e){if(live.current){setMode('preview');if(e.name==='AbortError')setNotice('Upload unterbrochen. Du kannst ihn mit derselben Datei fortsetzen.');else setError(videoError(e));}}finally{operation.current=false;uploader.current=null;}
 }
 async function discard(){if(operation.current)return;if(mode==='recording'){cancelRecording();restoreRecordingDraft();setSeconds(0);return;}if(ticket.current){operation.current=true;setMode('deleting');setError('');try{await removeCourseVideo(client,ticket.current.id);if(!live.current)return;ticket.current=null;setPending(null);forgetPrepareAttempt();nonce.current=crypto.randomUUID();setFile(null);setMode('idle');setProgress(0);setNotice('Unvollständiger Upload entfernt.');onComplete(null);}catch(e){if(live.current){setError(videoError(e));setMode(file?'preview':'idle');}}finally{operation.current=false;}}else{release();recordingDraft.current=null;forgetPrepareAttempt();nonce.current=crypto.randomUUID();setFile(null);setMode('idle');setProgress(0);setError('');setNotice('');}}
 const canRecord=!!globalThis.MediaRecorder&&!!navigator.mediaDevices?.getUserMedia;
 return <section className="video-capture"><h3>{resumeVideo?'Upload fortsetzen':'Video aufnehmen oder hochladen'}</h3><p className="small-muted">Aufnahmen bis 5 Minuten · Dateien bis 50 MB · MP4, WebM oder MOV. Erst „Video hochladen“ speichert die Datei im Teamhub.</p>{error&&<p className="team-error" role="alert">{error}</p>}{notice&&<p className="team-notice" role="status">{notice}</p>}
 {pending&&<div className="video-pending-context"><strong>Upload: {pending.title}</strong><VideoFileDetails video={pending}/><p>Wähle zum Fortsetzen die ursprüngliche Datei mit identischem Dateinamen, Format und Größe.</p></div>}
 <div className="video-input-options">{!pending&&<><label className="field"><span>Kamera</span><select disabled={busy||mode==='camera'} value={facing} onChange={e=>setFacing(e.target.value)}><option value="environment">Rückkamera / Standardkamera</option><option value="user">Vorderkamera</option></select></label><label className="pilot-check"><input type="checkbox" checked={audio} disabled={busy||mode==='camera'} onChange={e=>setAudio(e.target.checked)}/>Mit Mikrofon aufnehmen</label><button type="button" className="button button-secondary" disabled={busy||!canRecord||mode==='camera'} onClick={openCamera}><Camera size={16}/>{mode==='opening'?'Kamera wird geöffnet …':'Kamera einschalten'}</button>{mode==='camera'&&<button className="button button-secondary" type="button" onClick={()=>{release();setMode(file?'preview':'idle');}}>Kamera ausschalten</button>}</>}
 <label className={'button button-secondary video-file-button'+(busy||!!file&&!!pending?' video-disabled':'')}><Upload size={16}/>{resumeVideo?'Ursprüngliche Datei wählen':'Videodatei wählen'}<input aria-label="Videodatei wählen" type="file" accept=".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime" disabled={busy||!!file&&!!pending} onChange={e=>{chooseFile(e.target.files?.[0]);e.target.value='';}}/></label>{!pending&&<label className={'button button-secondary video-file-button'+(busy?' video-disabled':'')}><Video size={16}/>Handykamera öffnen<input aria-label="Mit Handykamera aufnehmen" type="file" accept="video/*" capture={facing} disabled={busy} onChange={e=>{chooseFile(e.target.files?.[0]);e.target.value='';}}/></label>}</div>
 {(mode==='camera'||capturing)&&<div className="video-live"><video ref={camera} muted autoPlay playsInline aria-label="Kameravorschau"/><div className="video-record-controls">{capturing?<><span role="status" className="video-record-indicator">Aufnahme · {recordingTime(seconds)}</span><button className="button" type="button" onClick={stopRecording}><Square size={16}/>Aufnahme stoppen</button><button className="button button-secondary" type="button" onClick={discard}><X size={15}/>Aufnahme verwerfen</button></>:<button className="button" type="button" onClick={startRecording}><Video size={16}/>Aufnahme starten</button>}</div></div>}
 {file&&url&&<div className="video-local-preview"><h4>Vorschau · noch nicht hochgeladen</h4><video src={url} controls playsInline preload="metadata" aria-label="Vorschau deiner Videodatei"/><p className="small-muted">{file.name} · {videoSize(file.size)}</p><a className="text-link" href={url} download={file.name}><Download size={14}/>Video auf diesem Gerät sichern</a></div>}
 {file&&mode!=='saved'&&<form className="video-upload-form" onSubmit={upload}><div className="form-grid"><label className="field"><span>Videotitel</span><input value={title} required maxLength={180} disabled={busy||!!pending} onChange={e=>setTitle(e.target.value)}/></label><label className="field"><span>Freigabe für Studio</span><select value={site} disabled={busy||!!pending} onChange={e=>setSite(e.target.value)} required={profile.role!=='admin'}>{profile.role==='admin'&&<option value="">Alle Studios</option>}{sites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label></div>{uploading&&<div className="video-upload-progress" role="status"><progress value={progress} max="100" aria-label="Video-Upload-Fortschritt"/><span>{progress<100?`${progress} % hochgeladen`:'Upload übertragen · Serverbestätigung wird geprüft …'}</span></div>}<div className="button-group">{uploading?<button type="button" className="button button-secondary" onClick={e=>{e.preventDefault();uploader.current?.abort();}}><Pause size={15}/>Upload unterbrechen</button>:<><button className="button" type="submit" disabled={busy||file.size>maxVideoBytes||!title.trim()||profile.role!=='admin'&&!site}><Upload size={16}/>{pending?'Upload fortsetzen':'Video hochladen'}</button><button type="button" className="button button-secondary" disabled={busy} onClick={()=>pending?setReviewRemoval(true):discard()}>{pending?'Unvollständigen Upload entfernen':'Auswahl verwerfen'}</button></>}</div></form>}
 {reviewRemoval&&pending&&<VideoRemovalReview video={pending} busy={busy} onCancel={()=>setReviewRemoval(false)} onConfirm={discard}/>}
 {!canRecord&&!pending&&<p className="small-muted">Die direkte Browseraufnahme ist hier nicht verfügbar. Du kannst weiterhin die Handykamera öffnen oder ein vorhandenes Video wählen.</p>}
 </section>;
}
