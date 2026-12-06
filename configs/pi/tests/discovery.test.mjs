import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { load } from './support.mjs';
const { discoverAgents, formatAgentList } = await load(resolve('configs/pi/.pi/agent/extensions/subagent/agents.ts'));
test('legacy user agents still load', () => {
  const { agents } = discoverAgents(process.cwd(), 'user');
  for (const name of ['default', 'mh-review-safety', 'mh-review-performance', 'mh-review-developer-experience']) assert(agents.some(a => a.name === name));
  assert.equal(formatAgentList([], 5).text, 'none');
});
test('project scope discovers nearest parent and overrides user by name', () => {
  const root = mkdtempSync(resolve(tmpdir(), 'pi-discovery-'));
  try {
    mkdirSync(resolve(root, '.pi/agents'), { recursive: true }); mkdirSync(resolve(root, 'nested'));
    writeFileSync(resolve(root, '.pi/agents/default.md'), '---\nname: default\ndescription: project override\ntools: read, grep\n---\nInvestigate only.\n');
    writeFileSync(resolve(root, '.pi/agents/invalid.md'), 'No frontmatter.');
    const result = discoverAgents(resolve(root, 'nested'), 'both');
    assert.equal(result.agents.find(a => a.name === 'default').source, 'project');
    assert.deepEqual(result.agents.find(a => a.name === 'default').tools, ['read', 'grep']);
    assert.equal(discoverAgents(root, 'project').agents.length, 1);
    writeFileSync(resolve(root, '.pi/agents/default.md'), '---\nname: default\ndescription: block list\ntools:\n  - read\n  - grep\n---\nInvestigate');
    assert.deepEqual(discoverAgents(root, 'project').agents[0].tools, ['read', 'grep']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
