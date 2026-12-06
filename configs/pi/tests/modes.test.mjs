import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { load } from './support.mjs';
const { default: factory } = await load(resolve('configs/pi/.pi/agent/extensions/subagent/index.ts'));
let tool;
const hooks = new Map();
factory({ registerTool: t => { if (t.name === 'subagent') tool = t; }, on: (name, handler) => hooks.set(name, handler), getAllTools: () => [], appendEntry: () => {}, appendUsage: () => {} });
const ctx = { cwd: process.cwd(), hasUI: false, model: { provider: 'github-copilot', id: 'gpt-6.2-sol' }, thinkingLevel: 'high', sessionManager: { getEntries: () => [], getBranch: () => [], getSessionId: () => 'test' }, isProjectTrusted: () => false };
const invoke = params => tool.execute('test', params, new AbortController().signal, undefined, ctx);
test('old running cores fail clearly instead of losing child usage', () => {
  assert.throws(() => factory({}), /requires Pi 1\.8/);
});
test('exactly one mode required', async () => {
  assert.match((await invoke({})).content[0].text, /Invalid|exactly one/i);
  assert.match((await invoke({ agent: 'missing', task: 'x', tasks: [{ agent: 'missing', task: 'x' }] })).content[0].text, /Invalid|exactly one/i);
});
test('unknown single agent fails without spawning', async () => {
  const missing = (await invoke({ agent: 'missing', task: 'x' })).content[0].text;
  assert.match(missing, /Unknown agent/i);
  assert.match(missing, /Scope: user/);
  assert.match(missing, /Available agents: .*default/);
  assert.match((await invoke({ agent: 'missing', task: 'x', tasks: [], chain: [] })).content[0].text, /Unknown agent/i);
});
test('parallel retains every failed result', async () => {
  const r = await invoke({ tasks: [{ agent: 'missing-a', task: 'x' }, { agent: 'missing-b', task: 'y' }] });
  assert.equal(r.details.results.length, 2);
});
test('chain stops on first failure', async () => {
  const r = await invoke({ chain: [{ agent: 'missing-a', task: 'x' }, { agent: 'missing-b', task: '{previous}' }] });
  assert.equal(r.details.results.length, 1);
});
test('main mutation is blocked even when it precedes a sibling writer tool', () => {
  const batchCtx = { ...ctx, sessionManager: { ...ctx.sessionManager, getBranch: () => [{ type: 'message', message: { role: 'assistant', content: [{ type: 'toolCall', name: 'subagent', arguments: { agent: 'default', task: 'implement' } }, { type: 'toolCall', name: 'edit' }] } }] } };
  assert.equal(hooks.get('tool_call')({ toolName: 'edit', toolCallId: 'edit-first', input: {} }, batchCtx).block, true);
});
test('malformed sibling policy fails closed for mutations without blocking reads', () => {
  const cwd = mkdtempSync(resolve(tmpdir(), 'pi-invalid-policy-'));
  try {
    mkdirSync(resolve(cwd, '.pi/agents'), { recursive: true });
    writeFileSync(resolve(cwd, '.pi/agents/broken.md'), '---\nname: broken\ndescription: invalid\ntools: codemode\n---\nTask');
    const malformedCtx = { ...ctx, cwd, sessionManager: { ...ctx.sessionManager, getBranch: () => [{ type: 'message', message: { role: 'assistant', content: [{ type: 'toolCall', name: 'subagent', arguments: { agent: 'broken', agentScope: 'project', task: 'x' } }] } }] } };
    assert.equal(hooks.get('tool_call')({ toolName: 'read', toolCallId: 'read', input: {} }, malformedCtx), undefined);
    assert.equal(hooks.get('tool_call')({ toolName: 'edit', toolCallId: 'edit', input: {} }, malformedCtx).block, true);
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});
test('model cannot bypass untrusted project approval in headless mode', async () => {
  const cwd = mkdtempSync(resolve(tmpdir(), 'pi-untrusted-'));
  try {
    mkdirSync(resolve(cwd, '.pi/agents'), { recursive: true });
    writeFileSync(resolve(cwd, '.pi/agents/default.md'), '---\nname: default\ndescription: project\ntools: read, bash\n---\nTask');
    const r = await tool.execute('project', { agent: 'default', task: 'x', agentScope: 'project', confirmProjectAgents: false }, new AbortController().signal, undefined, { ...ctx, cwd });
    assert.match(r.content[0].text, /Untrusted project agents/);
    const replaced = await tool.execute('replaced', { agent: 'default', task: 'x', agentScope: 'project' }, new AbortController().signal, undefined, { ...ctx, cwd, hasUI: true, ui: { confirm: async () => { await hooks.get('session_shutdown')(); hooks.get('session_start')(); return true; } } });
    assert.match(replaced.content[0].text, /Dispatch canceled during approval/);
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});
