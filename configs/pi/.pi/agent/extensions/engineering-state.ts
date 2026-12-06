import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { Type } from 'typebox';

const ENTRY_TYPE = 'engineering-checkpoint';

export default function (pi: ExtensionAPI) {
  if (process.env.PI_SUBAGENT_CHILD === '1') return;
  pi.registerTool({
    name: 'engineering_state', label: 'Checkpoint',
    description: 'Save a short Markdown checkpoint: what you are doing, what you learned or decided, and what remains. An empty string clears it.',
    promptSnippet: 'Save a short Markdown checkpoint for long tasks.',
    parameters: Type.Object({ checkpoint: Type.String() }),
    async execute(_id, params) {
      pi.appendEntry(ENTRY_TYPE, params.checkpoint);
      return { content: [{ type: 'text', text: params.checkpoint ? 'Checkpoint saved.' : 'Checkpoint cleared.' }], details: undefined };
    },
  });
  pi.on('context_with_system', (event, ctx) => {
    // Pi selects the active branch. We only read its latest checkpoint entry.
    const entry = ctx.sessionManager.getBranch().findLast(entry => entry.type === 'custom' && entry.customType === ENTRY_TYPE);
    const text = entry?.type === 'custom' && typeof entry.data === 'string' ? entry.data : '';
    const head = event.messages[0];
    if (head?.role !== 'system') return;
    return { messages: [
      { ...head, sections: { ...head.sections, engineering_checkpoint: text ? `## Engineering checkpoint\n${text}` : null } },
      ...event.messages.slice(1),
    ] };
  });
}
