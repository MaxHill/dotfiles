import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { load } from './support.mjs';
import { policy } from '../.pi/agent/extensions/subagent/runtime.ts';
const { discoverAgents } = await load(resolve('configs/pi/.pi/agent/extensions/subagent/agents.ts'));
test('five roles have provider-qualified models, thinking and strict tools', () => {
  const agents = discoverAgents(process.cwd(), 'user').agents;
  for (const name of ['oracle', 'explorer', 'librarian', 'implementer', 'reviewer']) {
    const a = agents.find(a => a.name === name); assert(a); assert(a.model.startsWith('github-copilot/')); assert(a.thinking); assert.equal(policy(a).writer, name === 'implementer');
    if (name !== 'implementer') assert(!a.tools.includes('bash'));
  }
});
test('lead prompt removes tmux, retains process/codemode rules and ownership', () => {
  const prompt = readFileSync('configs/pi/.pi/agent/APPEND_SYSTEM.md', 'utf8');
  assert(!prompt.includes('tmux')); for (const word of ['Oracle', 'Reviewer', 'engineering_state', 'Promise.allSettled', 'Verification']) assert(prompt.includes(word));
  const settings = JSON.parse(readFileSync('configs/pi/.pi/agent/settings.json', 'utf8'));assert.equal(settings.defaultModel, 'gpt-6.2-sol');assert.equal(settings.defaultThinkingLevel, 'high');
});
