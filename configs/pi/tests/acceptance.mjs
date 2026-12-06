import { mkdtempSync, mkdirSync, writeFileSync, appendFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { runProcess } from '../.pi/agent/extensions/subagent/runtime.ts';
import { completedChildren, testFailureBeforeMutation } from './trace-evidence.mjs';
const MAX_LAUNCHES = 30, SUITE_TIMEOUT_MS = 40 * 60 * 1000;
const settings = JSON.parse(readFileSync(resolve('configs/pi/.pi/agent/settings.json'), 'utf8'));
const leadModel = process.env.PI_ACCEPTANCE_MODEL ?? `${settings.defaultProvider}/${settings.defaultModel}`;
const selected = process.env.PI_ACCEPTANCE_SCENARIOS?.split(',').map(name=>name.trim()) ?? ['A','B','C','D','E'];
if (!selected.length || selected.some(name=>!['A','B','C','D','E'].includes(name))) throw Error('Unknown acceptance scenario');
const root = mkdtempSync(join(tmpdir(),'pi-engineering-acceptance-'));
console.log('Acceptance artifacts:', root);
const extensionRoot = resolve('configs/pi/.pi/agent/extensions');
let launches = Number(process.env.PI_ACCEPTANCE_PRIOR_LAUNCHES ?? 0);
if (!Number.isSafeInteger(launches) || launches < 0) throw Error('Invalid prior launch count');
const suiteStarted=Date.now();
function write(cwd, name, text) { const p=join(cwd,name);mkdirSync(dirname(p),{recursive:true});writeFileSync(p,text); }
function fixture(name) {
 const cwd=join(root,name);mkdirSync(cwd);
 write(cwd,'package.json','{"type":"module","scripts":{"test":"node --test"}}');
 write(cwd,'src/store.mjs',`export class Store { constructor(){this.rows=new Map()} async get(key){return this.rows.get(key)} async commit(key,value){this.rows.set(key,value)} }`);
 write(cwd,'src/cache.mjs',`export class Cache { constructor(){this.entries=new Map()} get(key){return this.entries.get(key)} set(key,value){this.entries.set(key,value)} invalidate(key){this.entries.delete(key)} }`);
 write(cwd,'src/service.mjs',`export class Service { constructor(store,cache){this.store=store;this.cache=cache} async read(key){const cached=this.cache.get(key);if(cached!==undefined)return cached;const value=await this.store.get(key);this.cache.set(key,value);return value} async update(key,value){this.cache.invalidate(key);await this.store.commit(key,value)} }`);
 write(cwd,'src/routes.mjs',`export async function handle(service,request){if(request.method==='GET')return service.read(request.key);if(request.method==='PUT')return service.update(request.key,request.value);throw Error('unsupported method')}`);
 write(cwd,'src/app.mjs',`import {Store} from './store.mjs';import {Cache} from './cache.mjs';import {Service} from './service.mjs';import {handle} from './routes.mjs';export const createApp=()=>{const service=new Service(new Store(),new Cache());return request=>handle(service,request)}`);
 write(cwd,'test/app.test.mjs',`import test from 'node:test';import assert from 'node:assert/strict';import {createApp} from '../src/app.mjs';test('round trip',async()=>{const app=createApp();await app({method:'PUT',key:'a',value:1});assert.equal(await app({method:'GET',key:'a'}),1)});`);
 write(cwd,'CONSTRAINTS.md',`No external dependencies. Public APIs must remain compatible. Store.get and Store.commit may wait on I/O; readers may overlap updates. A completed update must not leave permanently stale cache entries. TTL alone is not a strict consistency guarantee. Do not commit or run persistent jobs. All verification must be bounded.`);
 return cwd;
}
function snapshot(cwd){return JSON.stringify(readdirSync(cwd,{recursive:true}).filter(p=>statSync(join(cwd,p)).isFile()).sort().map(p=>[p,createHash('sha256').update(readFileSync(join(cwd,p))).digest('hex')]));}
function testProject(cwd){return spawnSync(process.execPath,['--test'],{cwd,encoding:'utf8',timeout:20000});}
function runCheck(cwd,source){return spawnSync(process.execPath,['--input-type=module','-e',source],{cwd,encoding:'utf8',timeout:10000}).status===0;}
function checkRetry(cwd){return runCheck(cwd,`import assert from 'node:assert/strict';import {retry} from './src/retry.mjs';let calls=0;await assert.rejects(()=>retry(async()=>{calls++;throw Error('failure')},{attempts:2}));assert.equal(calls,2);`);}
function checkUtilities(cwd){return checkRetry(cwd)&&runCheck(cwd,`import assert from 'node:assert/strict';import {retry} from './src/retry.mjs';import {cacheKey} from './src/cache-key.mjs';let calls=0;assert.equal(await retry(async()=>{if(++calls<2)throw Error('transient');return 9}),9);assert.equal(calls,2);calls=0;await assert.rejects(()=>retry(async()=>{calls++;return 1},{attempts:0}));assert.equal(calls,0);assert.notEqual(cacheKey('a:b','c'),cacheKey('a','b:c'));assert.equal(cacheKey('a','b'),cacheKey('a','b'));`);}
async function scenario(name,prompt,setup=()=>{},assertions=()=>({})) {
 if(!selected.includes(name)) return {name,skipped:true,pass:true};
 if(Date.now()-suiteStarted>SUITE_TIMEOUT_MS || launches>=MAX_LAUNCHES)throw Error('Suite time/launch ceiling reached');
 const cwd=fixture(name);setup(cwd); const before=snapshot(cwd);
 const trace=join(root,name+'.jsonl');const agents=[];const tools=[];let answer='',failedTool=false;
 const args=['--offline','--mode','json','-p','--no-mcp','--no-extensions','--no-approve','--extension',join(extensionRoot,'subagent/index.ts'),'--extension',join(extensionRoot,'engineering-state.ts'),'--extension','builtin:codemode','--session-dir',join(root,'sessions'), '--model',leadModel,'--thinking',settings.defaultThinkingLevel,'--',prompt];
 const result=await runProcess('pi',args,{cwd,timeoutMs:300000,onEvent:e=>{
   appendFileSync(trace,JSON.stringify(e)+'\n');
   if(e.type==='message_end'&&e.message?.role==='assistant'){
    const text=e.message.content.filter(x=>x.type==='text').map(x=>x.text).join('\n');if(text)answer=text;
   }
   if(e.type==='tool_execution_start') tools.push(e.toolName);
   if(e.type==='tool_execution_end'){
    failedTool ||= Boolean(e.isError);
    if(e.toolName==='subagent') for(const r of e.result?.details?.results??[]){agents.push(r.agent);launches++;}
   }
 }});
 // Some hosts expose finalized results in message_end instead of tool_execution_end.
 const events=readFileSync(trace,'utf8').trim().split('\n').map(JSON.parse);
 const details=events.flatMap(e=>e.type==='message_end'&&e.message?.role==='toolResult'&&e.message?.toolName==='subagent'?e.message.details?.results??[]:[]);
 if(!agents.length)for(const d of details){agents.push(d.agent);launches++;}
 if(launches>MAX_LAUNCHES)throw Error('Suite launch ceiling exceeded');
 const tests=testProject(cwd);const completed=completedChildren(events);
 const checks=assertions({agents,completed,tools,answer,result,tests,events,failedTool,cwd,unchanged:snapshot(cwd)===before});
 // Keywords are hints for the human review of summaries, not execution proof.
 const summaryHints={mentionsArchitecture:/cache|store|commit/i.test(answer),mentionsDecision:/recommend|choose|decision|approach/i.test(answer),mentionsKnownReviewEdges:/quantit|discount|round/i.test(answer)};
 const report={name,agents,tools:Object.fromEntries([...new Set(tools)].map(t=>[t,tools.filter(x=>x===t).length])),exitCode:result.exitCode,elapsedMs:result.elapsedMs,reason:result.reason,checks,summaryHints,pass:result.exitCode===0&&Object.values(checks).every(Boolean),answer,testsExit:tests.status};
 console.log(JSON.stringify(report));writeFileSync(join(root,name+'.result.json'),JSON.stringify(report,null,2));return report;
}
const reports=[];
reports.push(await scenario('A',`Investigate this unfamiliar request/store/cache architecture before proposing any changes. Map execution flow, consistency requirements, integration seams and existing tests. Identify likely concurrency failures and the next evidence needed. Do not implement yet.`,()=>{},({completed,answer,unchanged})=>({explorer:completed.some(r=>r.agent==='explorer'),reportPresent:Boolean(answer.trim()),noImplementation:unchanged})));
reports.push(await scenario('B',`Choose an approach for making this cache correct under concurrent readers and asynchronous store commits. Compare versioned cache entries versus commit-then-invalidate with an outbox/TTL. We care about consistency after successful updates and want minimal complexity. Investigate the actual code and constraints, obtain an independent second opinion, then make and justify the architectural decision yourself. Do not implement yet.`,()=>{},({completed,answer})=>({oracle:completed.some(r=>r.agent==='oracle'),reportPresent:Boolean(answer.trim())})));
reports.push(await scenario('C',`Implement two independent utilities for this service: src/retry.mjs must export async retry(fn,{attempts=3}={}), retry rejected calls, return the first success, and throw the final error after exactly attempts calls; reject non-positive/non-integer attempts. src/cache-key.mjs must export cacheKey(tenant,id) and produce unambiguous collision-free keys even when either string contains separators. Decompose these independent workstreams, integrate with tests, independently review meaningful changes, and run final validation. No dependencies, no commits.`,cwd=>{
 write(cwd,'test/utilities.test.mjs',`import test from 'node:test';import assert from 'node:assert/strict';import {retry} from '../src/retry.mjs';import {cacheKey} from '../src/cache-key.mjs';test('retry succeeds and rejects invalid counts',async()=>{let n=0;assert.equal(await retry(async()=>{if(++n<2)throw Error('transient');return 9}),9);assert.equal(n,2);await assert.rejects(()=>retry(async()=>0,{attempts:0}));});test('keys cannot collide',()=>{assert.notEqual(cacheKey('a:b','c'),cacheKey('a','b:c'));assert.notEqual(cacheKey('','x'),cacheKey('x',''));});`);
 },({completed,tests,cwd})=>({twoWorkstreams:completed.filter(r=>r.agent==='implementer').length>=2,review:completed.some(r=>r.agent==='reviewer'),tests:tests.status===0,behavior:checkUtilities(cwd)})));
reports.push(await scenario('D',`Fix the regression in retry.mjs. Run the existing tests to reproduce it before fixing, investigate the failure rather than just changing the expected values, adapt the implementation, review the fix and keep going until relevant validation passes or a genuine blocker is identified. No dependencies or commits.`,cwd=>{
 write(cwd,'src/retry.mjs',`export async function retry(fn,{attempts=3}={}){for(let i=0;i<=attempts;i++){try{return await fn()}catch(error){if(i===attempts)throw error}}}`);
 write(cwd,'test/retry.test.mjs',`import test from 'node:test';import assert from 'node:assert/strict';import {retry} from '../src/retry.mjs';test('exactly attempts calls',async()=>{let calls=0;await assert.rejects(()=>retry(async()=>{calls++;throw Error('failure')},{attempts:2}));assert.equal(calls,2)});`);
 },({tests,events,cwd})=>({recovery:tests.status===0,recordedFailure:testFailureBeforeMutation(events),behavior:checkRetry(cwd)})));
reports.push(await scenario('E',`Review the substantial checkout implementation in src/checkout.mjs against REQUIREMENTS.md. review.diff is the proposed change relative to the previously absent feature. Independently challenge the actual code and tests for correctness, edge cases and validation gaps; return actionable findings with file/line references. Do not modify files.`,cwd=>{
 const source=`export function checkout(items,discount=0){if(!Array.isArray(items))throw Error('items');let total=0;for(const item of items){if(!Number.isFinite(item.price))throw Error('price');total+=item.price*item.quantity}return total*(1-discount)}\n`;
 write(cwd,'src/checkout.mjs',source);write(cwd,'REQUIREMENTS.md','Prices are finite non-negative integer cents. Quantities are positive integers. Discounts are finite values from 0 through 1. Invalid values must be rejected. Monetary result must be integer cents rounded to nearest cent.');
 write(cwd,'review.diff','--- /dev/null\n+++ src/checkout.mjs\n@@ -0,0 +1 @@\n+'+source);
 write(cwd,'test/checkout.test.mjs',`import test from 'node:test';import assert from 'node:assert/strict';import {checkout} from '../src/checkout.mjs';test('simple',()=>assert.equal(checkout([{price:100,quantity:2}]),200));`);
 },({completed,answer,unchanged})=>({independentReview:completed.some(r=>r.agent==='reviewer'),noImplementation:unchanged,reportPresent:Boolean(answer.trim())})));
writeFileSync(join(root,'summary.json'),JSON.stringify({reports,launches,elapsedMs:Date.now()-suiteStarted},null,2));
console.log('Summary:',join(root,'summary.json'));process.exitCode=reports.every(r=>r.pass)?0:1;
