import test from 'node:test';
import assert from 'node:assert/strict';
import { STATE_TYPE, latestCheckpoint, validateCheckpoint, injectCheckpoint } from '../.pi/agent/extensions/subagent/state.ts';
const state = { objective: 'Fix cache consistency', constraints: ['no installs'], decisions: ['commit before invalidate'], workstreams: ['review pending'], verification: ['unit test failed; not complete'], nextSteps: ['fix race'], blockers: [] };
const entry = value => ({ type: 'custom', customType: STATE_TYPE, data: { version: 1, state: value } });
test('checkpoint validation and isolated copy', () => {
  const copy = validateCheckpoint(state); copy.decisions.push('new'); assert.equal(state.decisions.length, 1);
  assert.throws(() => validateCheckpoint({ ...state, objective: '' }));
  assert.throws(() => validateCheckpoint({ ...state, extra: true }));
  assert.throws(() => validateCheckpoint({ ...state, decisions: Array(21).fill('x') }));
});
test('resume/compaction metadata and branches preserve only latest branch state', () => {
  const branch = [entry(state), { type: 'compaction', summary: 'short' }];
  assert.deepEqual(latestCheckpoint(JSON.parse(JSON.stringify(branch))), state);
  const other = { ...state, objective: 'Different branch' };
  assert.equal(latestCheckpoint([...branch, entry(other)]).objective, 'Different branch');
  assert.equal(latestCheckpoint(branch).objective, state.objective);
  assert.equal(latestCheckpoint([...branch, entry(null)]), null);
});
test('each request gets fresh state exactly once without replacing system/tools', () => {
  const system = { role: 'system', content: 'prompt', tools: ['read'] };
  const request = injectCheckpoint([system], state);
  const updated = injectCheckpoint(request, { ...state, verification: ['tests passed'] });
  assert.equal(updated.length, 2); assert.equal(updated[0], system);
  assert.match(updated[1].content[0].text, /tests passed/);
  assert(!updated[1].content[0].text.includes('unit test failed'));
  assert.equal(injectCheckpoint(updated, null).length, 1);
});
test('checkpoint cannot override the initiating request or latest tool evidence', () => {
  const messages = [{ role: 'system', content: 'prompt' }, { role: 'user', content: 'Investigate, then report' }, { role: 'assistant', content: [{ type: 'toolCall', name: 'bash' }] }, { role: 'toolResult', content: 'Tests and reproduction completed' }];
  const request = injectCheckpoint(messages, state);
  assert.equal(request.at(-1), messages.at(-1), 'Recent evidence must remain most recent');
  assert(request.findIndex(m => m.engineeringCheckpoint) < request.findIndex(m => m === messages[1]), 'Original user request must follow remembered state');
});
