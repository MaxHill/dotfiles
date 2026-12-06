import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { sdk, load } from './support.mjs';
import { latestCheckpoint, STATE_TYPE } from '../.pi/agent/extensions/subagent/state.ts';
const state = { objective: 'Original goal', constraints: [], decisions: [], workstreams: [], verification: [], nextSteps: [], blockers: [] };
test('native SessionManager tree navigation selects checkpoint on the active branch', () => {
  const manager = sdk.SessionManager.inMemory(process.cwd());
  const base = manager.appendCustomEntry(STATE_TYPE, { version: 1, state });
  manager.appendCustomEntry(STATE_TYPE, { version: 1, state: { ...state, objective: 'Abandoned branch' } });
  assert.equal(latestCheckpoint(manager.getBranch()).objective, 'Abandoned branch');
  manager.branch(base);
  assert.equal(latestCheckpoint(manager.getBranch()).objective, 'Original goal');
  manager.appendCustomEntry(STATE_TYPE, { version: 1, state: null });
  assert.equal(latestCheckpoint(manager.getBranch()), null);
});
test('unknown schema cannot resurrect an older checkpoint', () => {
  const manager = sdk.SessionManager.inMemory();manager.appendCustomEntry(STATE_TYPE, { version: 1, state });
  manager.appendCustomEntry(STATE_TYPE, { version: 2, state: null });assert.equal(latestCheckpoint(manager.getBranch()), null);
});
test('corrupted state is recoverable with clear and does not block model context', async () => {
  const { default: factory } = await load(resolve('configs/pi/.pi/agent/extensions/engineering-state.ts'));
  const manager = sdk.SessionManager.inMemory();manager.appendCustomEntry(STATE_TYPE, { version: 1, state: {} });
  const hooks = new Map();let tool,warnings=0;
  factory({ registerTool:t=>tool=t, appendEntry:(type,data)=>manager.appendCustomEntry(type,data), on:(name,fn)=>hooks.set(name,fn) });
  const ctx={sessionManager:manager,ui:{notify:()=>warnings++}};const messages=[{role:'system',content:'prompt'},{role:'user',content:'original request'}];
  assert.deepEqual(hooks.get('context_with_system')({messages},ctx).messages,messages);assert.equal(warnings,1);
  await tool.execute('clear',{action:'clear'},undefined,undefined,ctx);assert.equal(latestCheckpoint(manager.getBranch()),null);
});
