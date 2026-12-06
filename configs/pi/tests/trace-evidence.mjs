export function completedChildren(events) {
  const ends = events.filter(e => e.type === 'tool_execution_end' && e.toolName === 'subagent');
  if (ends.length) return ends.flatMap(e => e.result?.details?.results ?? []).filter(r => r.status === 'completed');
  return events.flatMap(e => e.type === 'message_end' && e.message?.role === 'toolResult' && e.message.toolName === 'subagent' ? e.message.details?.results ?? [] : []).filter(r => r.status === 'completed');
}
export function testFailureBeforeMutation(events) {
  const starts = new Map();
  const mutation = events.findIndex(e => e.type === 'tool_execution_start' && ['edit', 'write'].includes(e.toolName));
  if (mutation < 0) return false;
  for (let index = 0; index < mutation; index++) {
    const event = events[index];
    if (event.type === 'tool_execution_start') starts.set(event.toolCallId, event);
    if (event.type !== 'tool_execution_end' || event.toolName !== 'bash') continue;
    const start = starts.get(event.toolCallId), command = start?.args?.command ?? '';
    const isTest = /\bnode\s+--test\b|\b(?:npm|pnpm|yarn)\s+(?:run\s+)?test\b/.test(command);
    const exit = event.result?.structuredContent?.exit_code;
    if (isTest && typeof exit === 'number' && exit !== 0) return true;
  }
  return false;
}
