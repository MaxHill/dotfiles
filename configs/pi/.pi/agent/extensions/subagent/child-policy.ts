import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';

export default function (pi: ExtensionAPI) {
  if (process.env.PI_SUBAGENT_CHILD !== '1') return;
  const allowed = new Set((process.env.PI_SUBAGENT_TOOLS ?? '').split(',').filter(Boolean));
  const maximum = Number(process.env.PI_SUBAGENT_MAX_TURNS);
  if (!allowed.size || !Number.isSafeInteger(maximum) || maximum < 1) throw new Error('Invalid child dispatch policy');
  let turns = 0;
  pi.on('before_agent_start', event => {
    event.systemPromptOptions.sections.specialist_budget = `At most ${maximum} model turns. Reserve the last turn for a concise report; report incomplete work honestly. No further delegation.`;
  });
  pi.on('turn_start', (_event, ctx) => {
    if (++turns > maximum) { console.error('Specialist turn budget exceeded; incomplete outcome'); ctx.abort(); }
  });
  pi.on('tool_call', event => {
    if (!allowed.has(event.toolName)) return { block: true, reason: `Tool ${event.toolName} is outside this specialist's dispatch policy` };
  });
}
