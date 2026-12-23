import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTaskAuthority,validVideoDraft} from '../src/task-draft.js';
const own={user_id:'owner',studio_id:'studio'},other={user_id:'other',studio_id:'studio'};
function fixture(role='employee',studioId='studio'){
 const a=createTaskAuthority({},'owner'),data={profile:{id:'owner',full_name:'Synthetic owner',role,active:true},scope:{version:13,pages:['tasks','learning'],capabilities:['learning.videos','tasks.private'],can_design:false},sites:[{id:'studio',name:'Synthetic studio'}],people:[{id:'owner',full_name:'Synthetic owner',role,active:true}],memberships:[own,other]};
 const t=a.begin();for(const kind of Object.keys(data))a.observe(t,kind,{data:data[kind],status:200});a.videoDraft={userId:'owner',role,studioId,phase:'open'};assert.equal(validVideoDraft(a.videoDraft,a.bundle()),true);return a;
}
test('own membership negative remains authoritative after same-batch transport suspension',()=>{const a=fixture(),t=a.begin();a.observe(t,'scope',{error:{message:'network'},status:503});assert.equal(a.videoDraft.phase,'paused');assert.equal(a.observe(t,'memberships',{data:[],status:200}),true);assert.equal(a.videoDraft,null);assert.equal(a.reason,'changed');});
test('an older membership negative cannot supersede a newer confirmed allow',()=>{const a=fixture(),old=a.begin(),fresh=a.begin();a.observe(fresh,'memberships',{data:[own],status:200});assert.equal(a.observe(old,'memberships',{data:[],status:200}),false);assert.equal(a.videoDraft.phase,'open');assert.equal(a.blocked,false);});
test('another member removal does not remove current video or an unrelated task draft',()=>{const a=fixture();a.draft={phase:'active',fields:{private:true,studio_id:'studio',assignee_id:'owner',repeat_unit:'none'}};const task=a.draft,t=a.begin();a.observe(t,'memberships',{data:[own],status:200});assert.equal(a.videoDraft.phase,'open');assert.equal(a.draft,task);assert.equal(a.blocked,false);});
for(const studioId of ['studio',null])test(`admin video ${studioId||'all studios'} does not require own membership`,()=>{const a=fixture('admin',studioId),t=a.begin();a.observe(t,'memberships',{data:[],status:200});assert.equal(a.videoDraft.phase,'open');assert.equal(a.blocked,false);});
