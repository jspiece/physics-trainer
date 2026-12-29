const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
const core = import('../pilot/core.mjs');
function adapter() {
  const map = new Map();
  return {get:key=>map.get(key)??null,set:(key,value)=>map.set(key,value),keys:()=>[...map.keys()]};
}
function result(overrides={}) {
  return {schemaVersion:1,id:'event-1',applicationId:'as-physics',questionId:'q1',sessionId:'session-1',
    recordedAt:'2026-12-29T10:00:00Z',assessmentKind:'auto-mcq',score:1,maxScore:1,chapters:[1],...overrides};
}
test('pilot state and result adapters never overwrite the classroom storage key', async () => {
  const {JsonStateStore,LocalResultStore} = await core, a=adapter();
  a.set('mms_physics_web_v05', '{"favs":["existing"]}');
  const state=new JsonStateStore(a,'mms:pilot:v1:as-state'), results=new LocalResultStore(a);
  state.save({favs:['pilot']}); results.append(result());
  assert.deepEqual(state.load(),{favs:['pilot']});
  assert.equal(a.get('mms_physics_web_v05'),'{"favs":["existing"]}');
  assert.equal(results.list().length,1);
});
test('events are idempotent and conflicting IDs are rejected; concurrent writers keep different IDs', async () => {
  const {LocalResultStore} = await core, a=adapter(), first=new LocalResultStore(a), second=new LocalResultStore(a);
  first.append(result()); second.append(result()); second.append(result({id:'event-2',score:0}));
  assert.equal(first.list().length,2);
  assert.throws(()=>first.append(result({score:0})),/Conflicting/);
});
test('results reject invalid scores and strip identity, tokens and arbitrary fields', async () => {
  const {validateResult} = await core;
  for (const changes of [{score:-1},{score:2},{score:0.5},{maxScore:0},{recordedAt:'bad'},{assessmentKind:'teacher'},{chapters:[0]}]) {
    assert.throws(()=>validateResult(result(changes)));
  }
  const clean=validateResult(result({email:'private',token:'secret',pdf:'content',chapters:[1,1]}));
  assert.equal(clean.email,undefined); assert.equal(clean.token,undefined); assert.equal(clean.pdf,undefined);
  assert.deepEqual(clean.chapters,[1]);
});
test('storage errors are surfaced and never represented as a successful write', async () => {
  const {LocalResultStore,JsonStateStore}=await core, a=adapter();
  a.set=()=>{throw Error('QuotaExceeded');};
  assert.throws(()=>new LocalResultStore(a).append(result()),/Quota/);
  assert.throws(()=>new JsonStateStore(a,'pilot').save({}),/Quota/);
});
test('dashboard keeps MCQ accuracy separate from revised self-assessments', async () => {
  const {summarise}=await core;
  const rows=[result(),result({id:'event-2',score:0}),
    result({id:'s1',questionId:'p2',assessmentKind:'self-assessed',score:2,maxScore:5}),
    result({id:'s2',questionId:'p2',assessmentKind:'self-assessed',score:4,maxScore:5,recordedAt:'2026-12-29T11:00:00Z'})];
  assert.deepEqual(summarise(rows),{mcqCount:2,mcqCorrect:1,selfCount:1,selfScore:4,selfMax:5});
});
test('remote adapter refuses reads and writes until deliberately implemented and validated', async () => {
  const {DisabledRemoteAdapter}=await core, remote=new DisabledRemoteAdapter();
  await assert.rejects(remote.list(),/not enabled/); await assert.rejects(remote.append(result()),/not enabled/);
});
test('pilot build is deterministic and leaves all classroom files unchanged', () => {
  const paths=['app.js','index.html','config.js','style.css','questions.json'];
  const before=paths.map(p=>fs.readFileSync(p));
  const appBefore=fs.readFileSync('pilot/app.js'), htmlBefore=fs.readFileSync('pilot/index.html');
  execFileSync(process.execPath,['scripts/build-pilot.cjs']);
  paths.forEach((p,i)=>assert.deepEqual(fs.readFileSync(p),before[i]));
  assert.deepEqual(fs.readFileSync('pilot/app.js'),appBefore);
  assert.deepEqual(fs.readFileSync('pilot/index.html'),htmlBefore);
  const app=appBefore.toString();
  assert.ok(!app.includes('localStorage.setItem('));
  assert.ok(!app.includes('mms_physics_web_v05'));
  assert.ok(!app.includes('indexedDB.open("physics-trainer-folders"'));
  assert.match(app,/fetch\("\.\.\/questions.json"\)/);
});
test('pilot MCQ integration records only accepted answers and preserves scoring when log fails', () => {
  const nodes=new Map(), events=[];
  const node=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',classList:{toggle(){},add(){},remove(){}},querySelector(){return node('child')},querySelectorAll(){return []}});return nodes.get(id);};
  const source=fs.readFileSync('pilot/app.js','utf8').replace(/^import .*;\n/gm,'').split('fetch("../questions.json")')[0];
  const context=vm.createContext({console,Date,JSON,Set,Map,Math,pdfjs:{GlobalWorkerOptions:{}},
    pilotState:{load:()=>({}),save(){}},recordPilotResult:(...args)=>{events.push(args);return false;},
    document:{getElementById:node},window:{},setTimeout,clearTimeout,alert(){},confirm(){return true}});
  vm.runInContext(source,context);
  vm.runInContext('stats=()=>{};syncClock=()=>{};refreshMcqEndButton=()=>{}; mcqSession={startedAt:"session-1",answers:[],pendingId:"q1",ended:false}; globalThis.q={id:"q1",answer:"A",chapters:"1"};',context);
  assert.equal(vm.runInContext('recordMcq(q,"B")',context),true);
  assert.equal(vm.runInContext('recordMcq(q,"A")',context),false);
  assert.equal(events.length,1); assert.equal(events[0][2],'auto-mcq'); assert.equal(events[0][3],0);
  assert.equal(vm.runInContext('mcqSession.answers.length',context),1);
});
test('demo activity contains only fictional participant labels and valid pedagogical results', async () => {
  const {demoResults}=await import('../pilot/demo-data.mjs'), {validateResult}=await core;
  const rows=demoResults(); assert.equal(rows.length,72);
  for (const row of rows) { validateResult(row); assert.match(row.learner,/^Demo learner [ABC]$/); }
});
