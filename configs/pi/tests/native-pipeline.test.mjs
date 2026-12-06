import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { sdk } from './support.mjs';

test('native nested-call hooks release a blocked writer reservation', async () => {
  const root = mkdtempSync(join(tmpdir(), 'pi-native-pipeline-'));
  let session;
  try {
    const events = [];
    const settingsManager = sdk.SettingsManager.inMemory({ defaultProjectTrust: 'never' });
    const resourceLoader = new sdk.DefaultResourceLoader({
      cwd: process.cwd(), agentDir: process.env.HOME + '/.pi/agent', settingsManager, noExtensions: true,
      additionalExtensionPaths: [resolve('configs/pi/.pi/agent/extensions/subagent/index.ts')],
      extensionFactories: [pi => {
        pi.on('tool_call', event => { if (event.toolName === 'subagent') return { block: true, reason: 'Intentional test block' }; });
        pi.on('tool_execution_end', event => events.push({ tool: event.toolName, isError: event.isError }));
        pi.registerTool({
          name: 'test_blocked_call', label: 'Test', description: 'Local test only', parameters: { type: 'object', properties: {} },
          async execute(_id, _params, _signal, _update, ctx) {
            const blocked = await ctx.executeTool('subagent', { agent: 'default', task: 'Must not spawn: intentionally blocked' });
            assert.equal(blocked.isError, true);
            const written = await ctx.executeTool('write', { path: join(root, 'canary'), content: 'released' });
            assert.notEqual(written.isError, true);
            return { content: [{ type: 'text', text: 'passed' }], details: {} };
          },
        });
      }],
    });
    await resourceLoader.reload();
    assert.deepEqual(resourceLoader.getExtensions().errors, []);
    ({ session } = await sdk.createAgentSession({ resourceLoader, settingsManager, sessionManager: sdk.SessionManager.inMemory() }));
    await session.bindExtensions({});
    // A synthetic parent message supplies native tool-call authority. No model request is made.
    session.agent.state.messages.push({ role: 'assistant', content: [{ type: 'toolCall', id: 'local-test', name: 'test_blocked_call', arguments: {} }], api: 'openai-responses', provider: 'github-copilot', model: 'gpt-6.2-sol', stopReason: 'toolUse', timestamp: Date.now(), usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } } });
    await session.agent.state.tools.find(tool => tool.name === 'test_blocked_call').execute('local-test', {}, new AbortController().signal);
    assert.equal(readFileSync(join(root, 'canary'), 'utf8'), 'released');
    assert(events.some(event => event.tool === 'subagent' && event.isError));
    assert(events.some(event => event.tool === 'write' && !event.isError));
  } finally {
    if (session) { await session.abort(); session.dispose(); }
    rmSync(root, { recursive: true, force: true });
  }
});
