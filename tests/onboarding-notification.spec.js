import {test,expect} from '@playwright/test';
import {sharedBackend,sharedIds} from './shared-backend';
import catalog from '../src/function-catalog.json' with {type:'json'};
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const target=id(84001),other=id(84002),foreign=id(84003);
async function backend(page,{missing=false,failLookup=false,failRead=false,denied=false,missingExtension=false,withCourse=false,role='employee'}={}){
 await sharedBackend(page,{role});
 const make=(tid,title,learner=sharedIds.user)=>({id:tid,template_id:id(84010),learner_id:learner,mentor_id:sharedIds.colleague,studio_id:sharedIds.studio,starts_on:'2026-11-29',created_at:'2026-11-29T12:00:00Z',title,description:`Persönlicher Plan ${title}`,learner_name:'Patrick Test',mentor_name:'Leitung Beispiel',studio_name:'Dörpen',total:1,done:0,steps:[{id:id(Number(tid.slice(-5))+100),enrollment_id:tid,position:0,kind:'check',category:'welcome',title:`Startschritt ${title}`,description:'Ansprechpartner kennenlernen.',due_date:'2026-12-01',requires_review:false,completed_at:null,reviewed_at:null,done:false}]});
 const state={missing,failLookup,failRead,denied,missingExtension,returnForeign:false,version:12,plans:[make(target,'Start im Studio'),make(other,'Aufbauplan'),make(foreign,'Fremder Plan',sharedIds.colleague)],read:false,calls:[],lookupGate:null,readGate:null,pages:['dashboard','tasks','calendar','learning','knowledge','chat','feedback']};
 await page.route('https://teamhub-test.supabase.co/rest/v1/learning_*',async route=>{
  const course=id(84020),assignment=id(84021),name=new URL(route.request().url()).pathname.split('/').at(-1);
  if(!['learning_courses','learning_assignments','learning_progress','learning_material','learning_reads','learning_attempts'].includes(name))return route.fallback();
  if(!withCourse)return route.fulfill({json:[]});
  const tables={learning_courses:[{id:course,title:'Erste Studioeinführung',lesson_count:1,active:true}],learning_assignments:[{id:assignment,course_id:course,learner_id:sharedIds.user,studio_id:sharedIds.studio,requires_practice:false}],learning_progress:[{assignment_id:assignment,lessons_read:1,quiz_passed:false,practice_confirmed:false}],learning_material:[{course_id:course,revision:1,lessons:[{title:'Ansprechpartner',body:'Dein Team hilft dir.'}],questions:[{prompt:'Wo findest du Ansprechpartner?',options:['Im Teamhub','Nirgends']}],pass_percent:80}],learning_reads:[{assignment_id:assignment,lesson_index:0}],learning_attempts:[]};
  return route.fulfill({json:tables[name]||[]});
 });
 await page.route('https://teamhub-test.supabase.co/rest/v1/rpc/**',async route=>{
  const name=new URL(route.request().url()).pathname.split('/').at(-1),body=route.request().postDataJSON();
  state.calls.push({name,body});if(!['team_access_context','my_onboarding','team_notification_inbox','mark_team_notifications_read','team_onboarding','onboarding_template_library'].includes(name))return route.fallback();const send=(json,status=200)=>route.fulfill({status,json});
  if(name==='team_access_context')return send({version:state.version,pages:state.pages,capabilities:catalog.filter(c=>role==='admin'||c.roles.includes(role)).map(c=>c.key),can_design:role==='admin'});
  if(name==='team_notification_inbox')return send({items:[{id:1,kind:'onboarding',target_id:target,title:'Dein Onboarding ist bereit',body:'Start im Studio',occurred_at:'2026-11-29T12:00Z',read_at:state.read?'2026-11-29T13:00Z':null}],total:1,unread:state.read?0:1});
  if(name==='mark_team_notifications_read'){if(state.readGate)await state.readGate;if(state.failRead)return send({code:'42501'},403);state.read=true;return send(null);}
  if(name==='team_onboarding')return send({plans:state.plans.filter(p=>p.learner_id!==sharedIds.user),total:1});
  if(name==='onboarding_template_library')return send({templates:[],total:0});
  if(name==='my_onboarding'){if(state.lookupGate)await state.lookupGate;if(state.missingExtension)return send({code:'PGRST202'},404);if(state.denied)return send({code:'42501'},403);if(state.failLookup)return send({message:'Not confirmed'},503);return send({plans:state.plans.filter(p=>(state.returnForeign||p.learner_id===sharedIds.user)&&(!state.missing||p.id!==target))});}
 });return state;
}
async function bell(page){await page.getByRole('button',{name:/^Benachrichtigungen: \d+ ungelesen$/}).click();return page.getByRole('dialog',{name:'Benachrichtigungen',exact:true});}
async function openTarget(page){const d=await bell(page);await d.getByRole('button',{name:'Onboarding öffnen',exact:true}).click();return d;}
const hero=page=>page.locator('.onboarding-plan-hero');
test.beforeEach(async({page})=>{await page.clock.setFixedTime(new Date('2026-11-29T12:00Z'));});
for(const issue of ['missing','denied','failLookup','failRead','missingExtension'])test(`onboarding target ${issue} stays unread in the bell and preserves navigation`,async({page})=>{
 const state=await backend(page,{[issue]:true});await page.goto('/tests/workspace.html');const d=await openTarget(page);await expect(d.getByRole('alert')).toContainText(issue==='missing'?'Einarbeitungsplan ist nicht mehr':issue==='missingExtension'?'012':issue==='failLookup'?'nicht bestätigt':'Freigabe');await expect(hero(page)).toHaveCount(0);expect(state.read).toBe(false);if(issue!=='failRead')expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(0);state[issue]=false;await d.getByRole('button',{name:'Onboarding öffnen',exact:true}).click();await expect(hero(page).getByRole('heading',{name:'Start im Studio',exact:true})).toBeVisible();
});
test('a legacy interface context keeps courses usable and explains 012 before any onboarding lookup',async({page})=>{
 const state=await backend(page,{withCourse:true});state.version=11;await page.goto('/tests/workspace.html');const d=await openTarget(page);await expect(d.getByRole('alert')).toContainText('012');expect(state.calls.some(c=>c.name==='my_onboarding'||c.name==='mark_team_notifications_read')).toBe(false);await d.getByRole('button',{name:'Fenster schließen',exact:true}).click();await page.getByRole('button',{name:'Lernhub',exact:true}).click();await expect(page.getByRole('button',{name:/^Erste Studioeinführung /})).toBeVisible();await expect(page.getByRole('button',{name:'Mein Onboarding',exact:true})).toHaveCount(0);
});
test('an onboarding notification opens the exact own plan and confirms read only after the source lookup',async({page})=>{
 const state=await backend(page);await page.goto('/tests/workspace.html');await openTarget(page);await expect(hero(page).getByRole('heading',{name:'Start im Studio',exact:true})).toBeVisible();await expect(page.getByRole('alert')).toHaveCount(0);expect(state.read).toBe(true);expect(state.calls.findIndex(c=>c.name==='my_onboarding')).toBeLessThan(state.calls.findIndex(c=>c.name==='mark_team_notifications_read'));await expect(page.getByRole('heading',{name:'Fremder Plan',exact:true})).toHaveCount(0);expect(state.calls.some(c=>/^(enroll_|complete_|save_)/.test(c.name))).toBe(false);
});
test('the same already read notification reselects its plan after another personal plan was chosen',async({page})=>{
 const state=await backend(page);await page.goto('/tests/workspace.html');await openTarget(page);await expect(hero(page).getByRole('heading',{name:'Start im Studio',exact:true})).toBeVisible();await page.getByRole('button',{name:/^Aufbauplan Dörpen/}).click();await expect(hero(page).getByRole('heading',{name:'Aufbauplan',exact:true})).toBeVisible();await openTarget(page);await expect(hero(page).getByRole('heading',{name:'Start im Studio',exact:true})).toBeVisible();expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(1);
});
test('the same onboarding notification leaves the courses tab on a second visit',async({page})=>{
 await backend(page);await page.goto('/tests/workspace.html');await openTarget(page);await expect(hero(page)).toBeVisible();await page.getByRole('button',{name:'Meine Kurse',exact:true}).click();await expect(hero(page)).toHaveCount(0);await openTarget(page);await expect(hero(page).getByRole('heading',{name:'Start im Studio',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Mein Onboarding',exact:true})).toHaveAttribute('aria-pressed','true');
});
test('a management view switches to the exact older personal plan rather than the first own plan',async({page})=>{
 const state=await backend(page,{role:'admin'});state.plans=[state.plans[1],state.plans[0],state.plans[2]];await page.goto('/tests/workspace.html?start=learning');await page.getByRole('button',{name:'Onboarding verwalten',exact:true}).click();await expect(hero(page).getByRole('heading',{name:'Fremder Plan',exact:true})).toBeVisible();await openTarget(page);await expect(hero(page).getByRole('heading',{name:'Start im Studio',exact:true})).toBeVisible();await expect(hero(page).getByText('DEIN PERSÖNLICHER PLAN',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Onboarding verwalten',exact:true}).click();await expect(hero(page).getByRole('heading',{name:'Fremder Plan',exact:true})).toBeVisible();await expect(page.getByText('Der ausgewählte Einarbeitungsplan ist auf dieser Seite nicht enthalten.',{exact:false})).toHaveCount(0);
});
test('a new personal plan is reloaded from an already open onboarding view',async({page})=>{
 const state=await backend(page,{missing:true});await page.goto('/tests/workspace.html?start=learning');await page.getByRole('button',{name:'Mein Onboarding',exact:true}).click();await expect(hero(page).getByRole('heading',{name:'Aufbauplan',exact:true})).toBeVisible();state.missing=false;await openTarget(page);await expect(hero(page).getByRole('heading',{name:'Start im Studio',exact:true})).toBeVisible();
});
test('a mismatched learner DTO never becomes a personal onboarding target',async({page})=>{
 const state=await backend(page,{role:'admin'});state.plans.find(p=>p.id===target).learner_id=sharedIds.colleague;state.returnForeign=true;await page.goto('/tests/workspace.html');const d=await openTarget(page);await expect(d.getByRole('alert')).toContainText('Einarbeitungsplan ist nicht mehr');expect(state.read).toBe(false);expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(0);
});
test('a studio manager notification opens the managers own personal plan without a management assignment',async({page})=>{
 const state=await backend(page,{role:'studio_manager'});await page.goto('/tests/workspace.html');await openTarget(page);await expect(hero(page).getByRole('heading',{name:'Start im Studio',exact:true})).toBeVisible();await expect(hero(page).getByText('DEIN PERSÖNLICHER PLAN',{exact:true})).toBeVisible();expect(state.calls.some(c=>c.name==='team_onboarding'||c.name==='enroll_onboarding')).toBe(false);
});
test('a changed learning permission context during lookup cannot mark read or navigate',async({page})=>{
 await page.clock.install({time:new Date('2026-11-29T12:00Z')});const state=await backend(page);let release;state.lookupGate=new Promise(r=>release=r);await page.goto('/tests/workspace.html');const d=await openTarget(page);await expect.poll(()=>state.calls.some(c=>c.name==='my_onboarding')).toBe(true);state.pages=['tasks'];await page.clock.fastForward(31000);await expect(page.getByRole('button',{name:'Lernhub',exact:true})).toHaveCount(0);release();await expect(d.getByRole('alert')).toContainText('Freigabe');await expect(hero(page)).toHaveCount(0);expect(state.calls.filter(c=>c.name==='mark_team_notifications_read')).toHaveLength(0);
});
test('a changed context during onboarding read confirmation cannot open the prepared plan',async({page})=>{
 await page.clock.install({time:new Date('2026-11-29T12:00Z')});const state=await backend(page);let release;state.readGate=new Promise(r=>release=r);await page.goto('/tests/workspace.html');await openTarget(page);await expect.poll(()=>state.calls.some(c=>c.name==='mark_team_notifications_read')).toBe(true);state.pages=['tasks'];await page.clock.fastForward(31000);await expect(page.getByRole('button',{name:'Lernhub',exact:true})).toHaveCount(0);release();await expect(page.getByRole('dialog',{name:'Benachrichtigungen',exact:true})).toHaveCount(0);await expect(hero(page)).toHaveCount(0);await expect(page.getByRole('heading',{name:'Mein Onboarding',exact:true})).toHaveCount(0);
});
test('an unsubmitted course quiz choice survives onboarding notification navigation and return to the course',async({page})=>{
 const state=await backend(page,{withCourse:true});await page.goto('/tests/workspace.html?start=learning');await page.getByRole('button',{name:/^Erste Studioeinführung /}).click();await page.getByRole('radio',{name:'Im Teamhub',exact:true}).check();await openTarget(page);await expect(hero(page)).toBeVisible();await page.getByRole('button',{name:'Meine Kurse',exact:true}).click();await expect(page.getByRole('radio',{name:'Im Teamhub',exact:true})).toBeChecked();expect(state.calls.some(c=>c.name==='submit_learning_quiz')).toBe(false);
});
test('the targeted personal onboarding fits a mobile viewport',async({page})=>{
 await page.setViewportSize({width:390,height:844});await backend(page);await page.goto('/tests/workspace.html');await openTarget(page);await expect(hero(page).getByRole('heading',{name:'Start im Studio',exact:true})).toBeVisible();await expect(page.getByRole('alert')).toHaveCount(0);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/onboarding-notification-mobile.png',fullPage:true});
});
