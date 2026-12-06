import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { existsSync, realpathSync } from 'node:fs';
import { sdk, load } from './support.mjs';
const { discoverAgents } = await load(resolve('configs/pi/.pi/agent/extensions/subagent/agents.ts'));
const cwd = process.cwd(), agentDir = process.env.HOME + '/.pi/agent';
async function sessionFor(options = {}) {
  const settingsManager = sdk.SettingsManager.create(cwd, agentDir);
  settingsManager.applyOverrides({ defaultProjectTrust: 'never', cacheWarming: 'off' });
  const resourceLoader = new sdk.DefaultResourceLoader({ cwd, agentDir, settingsManager, ...options }); await resourceLoader.reload();
  assert.deepEqual(resourceLoader.getExtensions().errors, []);
  return sdk.createAgentSession({ cwd, agentDir, settingsManager, resourceLoader, sessionManager: sdk.SessionManager.inMemory(cwd), ...(options.tools ? { tools: options.tools } : {}) });
}
try {
  const homeTests = process.env.HOME + '/tests';
  assert(!existsSync(homeTests) || realpathSync(homeTests) !== resolve('configs/pi/tests'), 'Development tests must not be deployed into HOME');
  const { session: lead } = await sessionFor({ extensionFactories: [sdk.createCodemodeExtension({ mode: 'on' }), sdk.createToolSearchExtension()] });
  try {
    await lead.bindExtensions({});
    assert.equal(lead.model.id, 'gpt-6.2-sol'); assert.equal(lead.thinkingLevel, 'high');
    const names = lead.getActiveToolNames(); for (const name of ['subagent', 'engineering_state', 'codemode', 'webfetch', 'websearch']) assert(names.includes(name));
    assert(lead.systemPrompt.includes('Technical lead')); assert(!lead.systemPrompt.includes('single tmux pane'));
    console.log('PASS deployed lead:', JSON.stringify({ model: lead.model.id, thinking: lead.thinkingLevel, tools: names }));
  } finally { await lead.abort(); lead.dispose(); }
  for (const agent of discoverAgents(cwd, 'user').agents.filter(a => ['oracle','explorer','librarian','implementer','reviewer'].includes(a.name))) {
    process.env.PI_SUBAGENT_CHILD = '1'; process.env.PI_SUBAGENT_TOOLS = agent.tools.join(','); process.env.PI_SUBAGENT_MAX_TURNS = '20';
    const additionalExtensionPaths = [resolve('configs/pi/.pi/agent/extensions/subagent/child-policy.ts')];
    if (agent.name === 'librarian') additionalExtensionPaths.push(resolve(agentDir, 'git/github.com/MaxHill/pi-web-tools/index.ts'));
    if (agent.name === 'implementer') additionalExtensionPaths.push(resolve('configs/pi/.pi/agent/extensions/git-interceptor.ts'));
    const { session } = await sessionFor({ noExtensions: true, additionalExtensionPaths, tools: agent.tools, appendSystemPrompt: [agent.systemPrompt] });
    try { await session.bindExtensions({}); assert.deepEqual([...session.getActiveToolNames()].sort(), [...agent.tools].sort()); assert(!session.systemPrompt.includes('Technical lead')); console.log('PASS role tools:', agent.name, session.getActiveToolNames().join(',')); }
    finally { await session.abort(); session.dispose(); }
  }
  process.exit(0);
} catch(e) { console.error(e); process.exit(1); }
