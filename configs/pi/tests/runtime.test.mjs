import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { policy, handoff, clip, loadLimits, Scheduler, runProcess, finalAnswer } from '../.pi/agent/extensions/subagent/runtime.ts';
const sleep = ms => new Promise(r => setTimeout(r, ms));
test('empty final answer clears intermediate output instead of reporting success', () => {
  const result = finalAnswer({ content: [{ type: 'text', text: 'Investigating' }, { type: 'toolCall', name: 'read' }] });
  Object.assign(result, finalAnswer({ content: [] }));
  assert.equal(result.output, ''); assert.equal(Boolean(result.finished && result.output), false);
});
test('immutable tool boundaries and context validation', () => {
  assert.throws(() => policy({ name: 'oracle', access: 'read-only', tools: ['bash'] }), /Read-only/);
  assert.throws(() => policy({ name: 'oracle', access: 'read-only', tools: ['codemode'] }), /Invalid tool/);
  assert.throws(() => policy({ name: 'oracle', tools: ['read'] }), /Explicit/);
  assert.deepEqual(policy({ name: 'legacy', tools: ['read', 'bash'] }), { tools: ['read', 'bash'], writer: true });
  assert.throws(() => handoff('x', { objective: 'goal' }), /Incomplete/);
  const context = { objective: 'goal', relevantPaths: ['src'], constraints: ['no installs'], background: 'architecture', deliverable: 'report' };
  assert.match(handoff('inspect', context), /architecture/);
  assert(Buffer.byteLength(clip('😀'.repeat(200), 128)) <= 128);
  assert(!clip('😀'.repeat(200), 128).includes('\ufffd'));
});
test('settings reject malformed, unknown and invalid limits', () => {
  const root = mkdtempSync(resolve(tmpdir(), 'pi-limits-'));
  try {
    assert.equal(loadLimits(root).maxTurns, 20);
    for (const text of ['{', '{"concurrency":0}', '{"maxTurns":"20"}', '{"oops":2}', '[]']) {
      writeFileSync(resolve(root, 'subagent-settings.json'), text); assert.throws(() => loadLimits(root));
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});
test('global queue overlaps readers and makes writers exclusive', async () => {
  const queue = new Scheduler(2); let readers = 0, writer = false, maximum = 0;
  const read = () => queue.run(false, undefined, async () => { assert(!writer); readers++; maximum = Math.max(maximum, readers); await sleep(20); readers--; });
  const write = () => queue.run(true, undefined, async () => { assert.equal(readers, 0); assert(!writer); writer = true; await sleep(10); writer = false; });
  await Promise.all([read(), read(), write(), read(), write()]); assert.equal(maximum, 2);
});
test('queued abort and rejected work release slots', async () => {
  const queue = new Scheduler(1), controller = new AbortController();
  const first = queue.run(true, undefined, () => sleep(30));
  const aborted = queue.run(false, controller.signal, () => { throw Error('must not run'); });
  controller.abort(); await assert.rejects(aborted, /Aborted/); await first;
  await assert.rejects(queue.run(true, undefined, async () => { throw Error('failure'); }), /failure/);
  await queue.run(false, undefined, async () => 'ok');
});
const execute = (source, opts = {}) => runProcess(process.execPath, ['-e', source], { cwd: process.cwd(), timeoutMs: 2000, onEvent: () => {}, ...opts });
test('native JSON driver preserves events, spawn errors and pre-abort', async () => {
  const events = [];
  const r = await execute('console.log(JSON.stringify({type:"message_end",message:{role:"assistant",content:[{type:"text",text:"done"}]}}))', { onEvent: e => events.push(e) });
  assert.equal(r.exitCode, 0); assert.equal(events.length, 1);
  const c = new AbortController(); c.abort(); assert.match((await execute('', { signal: c.signal })).reason, /Aborted before/);
  const bad = await runProcess('/definitely-missing-pi', [], { cwd: process.cwd(), timeoutMs: 1000, onEvent: () => {} }); assert.match(bad.reason, /Spawn failed/);
});
test('driver bounds JSON buffers and stderr; invalid JSON is failure', async () => {
  const large = await execute('process.stdout.write("x".repeat(5000)); setInterval(()=>{},100)', { maxLineBytes: 1000 }); assert.match(large.reason, /exceeds limit/);
  const invalid = await execute('console.log("not json")'); assert.notEqual(invalid.exitCode, 0);
  const delivered = [];
  const malformed = await execute('process.stdout.write("bad\\n{\\\"type\\\":\\\"late\\\"}\\n")', { onEvent: e => delivered.push(e) });
  assert.match(malformed.reason, /Invalid child event/);
  assert.equal(delivered.length, 0, 'No events after a stop, even in the same chunk');
  const stderr = await execute('process.stderr.write("x".repeat(50000))'); assert(Buffer.byteLength(stderr.stderr) <= 8192);
});
test('inherited pipes cannot hang settlement after the root exits', async () => {
  let descendant;
  try {
    const r = await execute(`const {spawn}=require('node:child_process');const p=spawn(process.execPath,['-e','setTimeout(()=>{},5000)'],{stdio:['ignore',process.stdout,process.stderr]});console.log(JSON.stringify({pid:p.pid}));process.exit(0)`, { timeoutMs: 200, onEvent: e => descendant = e.pid });
    assert.match(r.reason, /Timed out/); assert(r.elapsedMs < 2500);
  } finally { if(descendant) { try { process.kill(descendant, 'SIGKILL'); } catch {} } }
});
test('deadline escalates and stops a SIGTERM-resistant descendant', async () => {
  let descendant;
  const source = `const {spawn}=require('node:child_process'); const p=spawn(process.execPath,['-e','process.on("SIGTERM",()=>{}); setInterval(()=>{},100)'],{stdio:'ignore'}); console.log(JSON.stringify({pid:p.pid})); process.on('SIGTERM',()=>{}); setInterval(()=>{},100);`;
  const r = await execute(source, { timeoutMs: 200, onEvent: e => descendant = e.pid });
  assert.match(r.reason, /Timed out/); assert(descendant);
  let state = ''; try { state = execFileSync('ps', ['-p', String(descendant), '-o', 'stat='], { encoding: 'utf8' }).trim(); } catch {}
  assert(!state || state.startsWith('Z'), `descendant still running: ${state}`);
});
