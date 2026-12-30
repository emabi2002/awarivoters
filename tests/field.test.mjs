import {sameAccess} from '../app/access.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync('app/main.js','utf8').replace(/^import .*$/gm,'');
const html=readFileSync('app/index.html','utf8');
test('one save path, server unreachable while connected, automatic recovery',async()=>{
  assert.equal(html.includes('Work offline'),false);
  assert.equal(html.includes('id="saveDraft"'),false);
  const elements={}, handlers={}, events={}, jobs=new Map();
  let timer=0;
  function get(id){
    return elements[id]??={hidden:true,disabled:false,value:'',classList:{toggle(){}},
      addEventListener(name,fn){handlers[id+name]=fn;},querySelectorAll(){return []},
      reportValidity(){return true},reset(){},elements:{namedItem:()=>({value:'Test'})}};
  }
  const queue=new Map(), server=new Map();
  let up=false;
  const api={session:{user:{id:'admin'}},staff:async()=>{
    if(!up)throw Error('timeout');return {active:true,user_id:'admin',role:'admin'};
  }};
  const context=vm.createContext({sameAccess,
    navigator:{onLine:true},window:{addEventListener(n,fn){events[n]=fn}},
    document:{getElementById:get,querySelectorAll:()=>[],addEventListener(){}},
    localStorage:{getItem:()=>null},AwariApi:class{constructor(){return api}},config:{},
    crypto:{randomUUID:()=>String(queue.size+1)},queue,server,
    setTimeout(fn,ms){jobs.set(++timer,{fn,ms});return timer},clearTimeout(id){jobs.delete(id)},
    deliverDraft:async(client,owner,draft)=>{server.set(draft.id,draft);queue.delete(draft.id);return 'sent'}
  });
  vm.runInContext(source+`
    vault={userId:'admin',save:async d=>queue.set(d.id,d),list:async()=>[...queue.values()],load:async id=>queue.get(id)};
    modules={load:async()=>{},validateHousehold(){}};
    renderDrafts=async()=>{pendingAreas={all:{count:queue.size}}};
    refreshRecords=async()=>{};refreshSummary=async()=>{};clearPreview=()=>{};applyScope=()=>{};
  `,context);
  get('workspace').hidden=false;
  const save=()=>handlers.personFormsubmit({preventDefault(){},currentTarget:get('personForm')});
  const run=async()=>{const job=[...jobs.values()][0];jobs.clear();await job.fn()};
  await save();assert.equal(queue.size,1);await run();
  assert.equal(queue.size,1);assert.equal(server.size,0);assert.ok(jobs.size);
  context.navigator.onLine=false;events.offline();await save();await run();
  assert.equal(queue.size,2);assert.equal(server.size,0);
  context.navigator.onLine=true;events.online();await run();assert.equal(queue.size,2);
  up=true;await run();assert.equal(server.size,2);assert.equal(queue.size,0);
  await save();assert.equal(queue.size,1);await run();assert.equal(queue.size,0);
});
