import test from 'node:test';
import assert from 'node:assert/strict';
import { testFailureBeforeMutation, completedChildren } from './trace-evidence.mjs';
const start = command => ({ type: 'tool_execution_start', toolName: 'bash', toolCallId: 'test', args: { command } });
const end = exit => ({ type: 'tool_execution_end', toolName: 'bash', toolCallId: 'test', result: { structuredContent: { exit_code: exit } } });
const edit = { type: 'tool_execution_start', toolName: 'edit' };
test('prompt text and unrelated errors cannot count as reproduced failures', () => {
  assert.equal(testFailureBeforeMutation([{ type: 'message_end', message: { role: 'user', content: 'failure, three calls, off by one' } }, edit]), false);
  assert.equal(testFailureBeforeMutation([start('git status'), end(128), edit]), false);
  assert.equal(testFailureBeforeMutation([start('npm test'), end(0), edit]), false);
});
test('a nonzero test result must precede an actual mutation', () => {
  assert.equal(testFailureBeforeMutation([start('npm test'), end(1), edit]), true);
  assert.equal(testFailureBeforeMutation([edit, start('node --test'), end(1)]), false);
  assert.equal(testFailureBeforeMutation([start('node --test'), end(1)]), false);
});
test('completed specialist evidence comes from actual tool results', () => {
  assert.deepEqual(completedChildren([{ type: 'message_end', message: { role: 'assistant', content: 'oracle completed' } }]), []);
  const event = { type: 'tool_execution_end', toolName: 'subagent', result: { details: { results: [{ agent: 'oracle', status: 'failed' }, { agent: 'reviewer', status: 'completed' }] } } };
  assert.deepEqual(completedChildren([event]), [{ agent: 'reviewer', status: 'completed' }]);
});
