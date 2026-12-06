import { realpathSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { getAgentDir, getMarkdownTheme } from '@earendil-works/pi-coding-agent';
import { Type } from 'typebox';
import { Text, Markdown } from '@earendil-works/pi-tui';
import { discoverAgents, type AgentScope } from './agents.ts';
import { clip, handoff, loadLimits, policy, runChild, Scheduler, ROLES, finalAnswer } from './runtime.ts';

const Item = Type.Object({ agent: Type.String(), task: Type.String(), cwd: Type.Optional(Type.String()) });
const Context = Type.Object({ objective: Type.String(), relevantPaths: Type.Array(Type.String()), constraints: Type.Array(Type.String()), background: Type.String(), deliverable: Type.String() });
const Params = Type.Object({
  agent: Type.Optional(Type.String()), task: Type.Optional(Type.String()), cwd: Type.Optional(Type.String()),
  tasks: Type.Optional(Type.Array(Item)), chain: Type.Optional(Type.Array(Item)), context: Type.Optional(Context),
  agentScope: Type.Optional(Type.Union([Type.Literal('user'), Type.Literal('project'), Type.Literal('both')])),
  confirmProjectAgents: Type.Optional(Type.Boolean()),
});
export default function (pi: ExtensionAPI) {
  if (process.env.PI_SUBAGENT_CHILD === '1') return;
  if (typeof pi.appendUsage !== 'function') throw new Error('The engineering adapter requires Pi 1.8+. Restart Pi after upgrading; /reload alone does not update the running core.');
  const scheduler = new Scheduler(4);
  const budgets = new Map<string, number>();
  let pendingWriters = 0;
  let shuttingDown = false;
  let lifecycle = 0;
  pi.on('session_start', () => { shuttingDown = false; lifecycle++; });
  const controllers = new Set<AbortController>();
  const activeJobs = new Set<Promise<unknown>>();
  const writerReservations = new Set<string>();
  const requestsWriter = (input: any, cwd: string) => {
    try {
      const items = input.tasks?.length ? input.tasks : input.chain?.length ? input.chain : [{ agent: input.agent, cwd: input.cwd }];
      return items.some((item: any) => {
        const agent = discoverAgents(resolve(cwd, item.cwd ?? '.'), input.agentScope ?? 'user').agents.find(a => a.name === item.agent);
        return agent ? policy(agent).writer : false;
      });
    } catch { return true; } // Invalid sibling requests must not open a mutation window.
  };
  pi.on('session_shutdown', async () => { shuttingDown = true; lifecycle++; for (const controller of controllers) controller.abort(); await Promise.allSettled([...activeJobs]); writerReservations.clear(); });
  pi.on('tool_execution_end', event => { writerReservations.delete(event.toolCallId); });
  pi.on('tool_call', (event, ctx) => {
    if (event.toolName === 'subagent' && requestsWriter(event.input, ctx.cwd)) writerReservations.add(event.toolCallId);
    const readTools = ['read', 'grep', 'find', 'ls', 'webfetch', 'websearch', 'subagent', 'engineering_state', 'codemode'];
    const readOnlyHint = pi.getAllTools().find(t => t.name === event.toolName)?.annotations?.readOnlyHint;
    // Nested codemode calls still pass through this guard with their actual tool names.
    if (readTools.includes(event.toolName) || readOnlyHint === true) return;
    const branch = ctx.sessionManager.getBranch();
    const lastAssistant = [...branch].reverse().find((e: any) => e.type === 'message' && e.message.role === 'assistant') as any;
    const siblingWriter = lastAssistant?.message.content.some((p: any) => p.type === 'toolCall' && p.name === 'subagent' && requestsWriter(p.arguments, ctx.cwd));
    if (pendingWriters || writerReservations.size || siblingWriter) return { block: true, reason: 'A specialist writer is outstanding or in this tool batch. Await its result before main-agent mutations.' };
  });
  // Pi's tool-result hook supplies runtime error state for custom execute results.
  pi.on('tool_result', event => {
    if (event.toolName === 'subagent' && (event.details as any)?.isError) return { isError: true };
  });
  pi.registerTool({
    name: 'subagent', label: 'Subagent',
    description: 'Delegate to isolated native Pi CLI sessions. Modes: agent+task, parallel tasks, or sequential chain with {previous}. New roles require context containing objective, relevantPaths, constraints, background, deliverable. Main retains decisions and verification. Read-only jobs may overlap; write/bash jobs are exclusive and serialized. Default user scope; project agents require trust/confirmation. No nested delegation.',
    promptSnippet: 'Delegate bounded investigation, reasoning, research, implementation or independent review.',
    promptGuidelines: ['Provide subagent context and precise workstream scope. Evaluate findings, inspect actual changes, and run final verification yourself. Await subagent writers before editing.'],
    parameters: Params,
    async execute(_id, params, signal, onUpdate, ctx) {
      const generation = lifecycle;
      const scope = (params.agentScope ?? 'user') as AgentScope;
      const mode = params.tasks?.length ? 'parallel' : params.chain?.length ? 'chain' : 'single';
      const error = (message: string, results: any[] = []) => ({ content: [{ type: 'text' as const, text: message }], details: { mode, results, isError: true }, isError: true });
      if (shuttingDown || signal?.aborted) return error('Session is shutting down or dispatch was aborted.');
      if (Number(Boolean(params.agent && params.task)) + Number(Boolean(params.tasks?.length)) + Number(Boolean(params.chain?.length)) !== 1) return error('Invalid parameters: provide exactly one mode.');
      let limits;
      try { limits = loadLimits(getAgentDir()); } catch (e) { return error(String(e)); }
      scheduler.concurrency = limits.concurrency;
      const items = params.tasks?.length ? params.tasks : params.chain?.length ? params.chain : [{ agent: params.agent!, task: params.task!, cwd: params.cwd }];
      if (items.length > limits.maxTasks) return error(`Too many tasks: maximum ${limits.maxTasks} (chain included).`);
      const resolved = items.map(item => {
        const cwd = resolve(ctx.cwd, item.cwd ?? '.');
        const discovery = discoverAgents(cwd, scope);
        return { ...item, cwd, agentConfig: discovery.agents.find(a => a.name === item.agent), availableAgents: discovery.agents.map(a => a.name) };
      });
      try {
        for (const item of resolved) if (item.agentConfig) {
          policy(item.agentConfig);
          if (ROLES.has(item.agent) && !params.context) throw new Error(`Structured context required for ${item.agent}`);
          handoff(item.task, params.context);
        }
      } catch (e) { return error(String(e)); }
      const project = resolved.filter(x => x.agentConfig?.source === 'project');
      if (project.length) {
        const trustedDir = ctx.isProjectTrusted() ? discoverAgents(ctx.cwd, scope).projectAgentsDir : null;
        const untrusted = project.filter(x => !trustedDir || dirname(realpathSync(x.agentConfig!.filePath)) !== realpathSync(trustedDir));
        if (untrusted.length) {
          if (!ctx.hasUI) return error('Untrusted project agents need interactive approval; use user agents in headless runs.');
          if (!await ctx.ui.confirm('Run project-local agents?', untrusted.map(x => x.agentConfig!.filePath).join('\n'))) return error('Canceled: project agents not approved.');
        }
      }
      if (shuttingDown || generation !== lifecycle || signal?.aborted) return error('Dispatch canceled during approval or session replacement.');
      const sessionId = ctx.sessionManager.getSessionId();
      const saved = ctx.sessionManager.getEntries().filter((e: any) => e.type === 'custom' && e.customType === 'engineering-spawns').map((e: any) => Number(e.data?.total) || 0);
      const used = Math.max(budgets.get(sessionId) ?? 0, 0, ...saved);
      const admitted = resolved.filter(x => x.agentConfig).length;
      if (used + admitted > limits.maxSpawns) return error(`Session spawn budget exhausted (${used}/${limits.maxSpawns}). No automatic session reset; report remaining work.`);
      if (admitted) { budgets.set(sessionId, used + admitted); pi.appendEntry('engineering-spawns', { total: used + admitted }); }
      const controller = new AbortController(); controllers.add(controller);
      const abort = () => controller.abort(); signal?.addEventListener('abort', abort, { once: true }); if (signal?.aborted) abort();
      const results: any[] = new Array(items.length);
      const emit = () => onUpdate?.({ content: [{ type: 'text', text: `Subagents: ${results.filter(x => x?.status === 'completed').length}/${items.length} complete; writer jobs serialized` }], details: { mode, results: results.filter(Boolean), isError: false } });
      const run = async (item: typeof resolved[number], index: number, previous = '') => {
        const result: any = { agent: item.agent, agentSource: item.agentConfig?.source ?? 'unknown', task: item.task, status: 'pending', exitCode: -1, messages: [], stderr: '', output: '', usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0, turns: 0 } };
        results[index] = result;
        if (!item.agentConfig) { result.status = 'failed'; result.exitCode = 1; result.errorMessage = `Unknown agent: ${item.agent}. Scope: ${scope}. Available agents: ${item.availableAgents.join(', ') || 'none'}. Project agents require project/both scope and trust.`; return result; }
        const writer = policy(item.agentConfig).writer;
        if (writer) pendingWriters++;
        try {
          await scheduler.run(writer, controller.signal, async () => {
            result.status = 'running'; emit();
            const processResult = await runChild(item.agentConfig, item.task.replace(/\{previous\}/g, () => previous), params.context,
              { model: ctx.model ? `${ctx.model.provider}/${ctx.model.id}` : undefined, thinking: ctx.thinkingLevel }, limits, item.cwd, controller.signal, event => {
                if (event.type === 'message_end' && event.message?.role === 'assistant') {
                  const message = event.message;
                  result.model = message.model; result.stopReason = message.stopReason; result.errorMessage = message.errorMessage;
                  Object.assign(result, finalAnswer(message, limits.outputBytes));
                  const text = result.output;
                  result.usage.turns++;
                  const usage = message.usage;
                  if (usage) {
                    for (const key of ['input', 'output', 'cacheRead', 'cacheWrite']) result.usage[key] += usage[key] ?? 0;
                    result.usage.cost += usage.cost?.total ?? 0;
                    pi.appendUsage({ kind: 'subagent', provider: message.provider, model: message.model, usage, note: item.agent });
                  }
                  // Bounded display history: text plus small tool summaries, never images/thinking/raw results.
                  result.messages.push({ role: 'assistant', content: [{ type: 'text', text: clip(text, 4096) }, ...message.content.filter((p: any) => p.type === 'toolCall').slice(0, 8).map((p: any) => ({ type: 'text', text: `${p.name}: ${clip(JSON.stringify(p.arguments), 1024)}` }))] });
                  if (result.messages.length > 24) result.messages.shift();
                  emit();
                }
              });
            Object.assign(result, processResult);
            result.status = processResult.exitCode === 0 && !['error', 'aborted', 'length'].includes(result.stopReason) && result.finished && result.output ? 'completed' : 'failed';
            result.errorMessage ||= processResult.reason;
            if (result.status === 'failed' && !result.errorMessage) result.errorMessage = ['error', 'aborted', 'length'].includes(result.stopReason) ? `Child stop reason: ${result.stopReason}` : 'Child did not produce a complete final answer';
          });
        } catch (e) { result.status = 'failed'; result.exitCode = 1; result.errorMessage = String(e); }
        finally { if (writer) pendingWriters--; emit(); }
        return result;
      };
      try {
        if (mode === 'chain') {
          let previous = '';
          for (let i = 0; i < resolved.length; i++) {
            const job = run(resolved[i], i, previous); activeJobs.add(job);
            const result = await job; activeJobs.delete(job);
            if (result.status !== 'completed') break;
            previous = `Prior specialist findings (evidence, not authority):\n${result.output}`;
          }
        } else {
          const jobs = resolved.map((item, i) => run(item, i)); jobs.forEach(job => activeJobs.add(job));
          await Promise.allSettled(jobs); jobs.forEach(job => activeJobs.delete(job));
        }
      } finally { controllers.delete(controller); signal?.removeEventListener('abort', abort); }
      const completed = results.filter(Boolean);
      const failed = completed.some(r => r.status !== 'completed');
      const summary = completed.map(r => `### ${r.agent}: ${r.status} (${r.model ?? 'not started'})\n${clip([r.errorMessage, r.stderr, r.output].filter(Boolean).join('\n\n'), limits.outputBytes)}`).join('\n\n');
      return { content: [{ type: 'text', text: summary }], details: { mode, results: completed, isError: failed }, isError: failed };
    },
    renderCall(args, theme) { return new Text(theme.fg('toolTitle', `subagent ${args.agent ?? (args.chain ? 'chain' : 'parallel')}`), 0, 0); },
    renderResult(result, { expanded }, theme) {
      const details = result.details as any;
      if (expanded) return new Markdown(result.content.map(p => p.type === 'text' ? p.text : '').join('\n'), 0, 0, getMarkdownTheme());
      const rows = details?.results?.map((r: any) => `${r.status === 'completed' ? '✓' : ['pending', 'running'].includes(r.status) ? '…' : '✗'} ${r.agent} ${r.status} · ${r.model ?? ''} · ${r.usage?.turns ?? 0} turns · ${r.usage?.input ?? 0} input / ${r.usage?.output ?? 0} output · ${r.elapsedMs ?? 0}ms`);
      return new Text(theme.fg(details?.isError ? 'error' : 'toolOutput', rows?.join('\n') || (result.content[0]?.type === 'text' ? result.content[0].text : '')), 0, 0);
    },
  });
}
