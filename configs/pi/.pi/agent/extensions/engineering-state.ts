import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { Type } from 'typebox';
import { STATE_TYPE, validateCheckpoint, latestCheckpoint, injectCheckpoint } from './subagent/state.ts';
const List = Type.Array(Type.String({ maxLength: 2000 }), { maxItems: 20 });
const State = Type.Object({ objective: Type.String({ maxLength: 2000 }), constraints: List, decisions: List, workstreams: List, verification: List, nextSteps: List, blockers: List });
export default function (pi: ExtensionAPI) {
  if (process.env.PI_SUBAGENT_CHILD === '1') return;
  pi.registerTool({
    name: 'engineering_state', label: 'Engineering state',
    description: 'Get, set, or clear a bounded session checkpoint. On complex tasks record objective, constraints, decisions, workstreams, verification evidence, nextSteps and blockers. State survives compaction/resume and follows the active branch. Start a new objective with clear or a complete replacement. Verification fields are your assessment, not proof.',
    promptSnippet: 'Maintain objective, decisions, progress and verification across long tasks.',
    parameters: Type.Object({ action: Type.Union([Type.Literal('get'), Type.Literal('set'), Type.Literal('clear')]), state: Type.Optional(State) }),
    async execute(_id, params, _signal, _update, ctx) {
      let state;
      if (params.action === 'set') { state = validateCheckpoint(params.state); pi.appendEntry(STATE_TYPE, { version: 1, state }); }
      else if (params.action === 'clear') { state = null; pi.appendEntry(STATE_TYPE, { version: 1, state }); }
      else state = latestCheckpoint(ctx.sessionManager.getBranch());
      return { content: [{ type: 'text', text: JSON.stringify(state) }], details: { state } };
    },
  });
  // Request-local state avoids replacing compaction or rewriting the cached system prompt.
  // Rebuilt from the current branch before EVERY request, including between-turn compaction.
  let warned = false;
  pi.on('context_with_system', (event, ctx) => {
    try { const state = latestCheckpoint(ctx.sessionManager.getBranch()); warned = false; return { messages: injectCheckpoint(event.messages, state) }; }
    catch (error) {
      if (!warned) { ctx.ui.notify(`Checkpoint unreadable: ${String(error)}. Use engineering_state clear or set to recover.`, 'warning'); warned = true; }
      return { messages: injectCheckpoint(event.messages, null) };
    }
  });
}
