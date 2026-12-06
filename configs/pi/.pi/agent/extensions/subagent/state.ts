export const STATE_TYPE = 'engineering-checkpoint';
export interface Checkpoint { objective: string; constraints: string[]; decisions: string[]; workstreams: string[]; verification: string[]; nextSteps: string[]; blockers: string[] }
export function validateCheckpoint(value: any): Checkpoint {
  if (!value || typeof value.objective !== 'string' || !value.objective.trim() || value.objective.length > 2000) throw new Error('Checkpoint requires a bounded objective');
  const keys = ['constraints', 'decisions', 'workstreams', 'verification', 'nextSteps', 'blockers'];
  if (Object.keys(value).some(k => k !== 'objective' && !keys.includes(k))) throw new Error('Unknown checkpoint field');
  for (const key of keys) if (!Array.isArray(value[key]) || value[key].length > 20 || value[key].some((s: any) => typeof s !== 'string' || s.length > 2000)) throw new Error(`Invalid checkpoint ${key}`);
  if (Buffer.byteLength(JSON.stringify(value)) > 12000) throw new Error('Checkpoint exceeds 12KB; summarize');
  return JSON.parse(JSON.stringify(value));
}
export function latestCheckpoint(branch: any[]): Checkpoint | null {
  for (let i = branch.length - 1; i >= 0; i--) {
    const entry = branch[i];
    if (entry.type === 'custom' && entry.customType === STATE_TYPE) {
      if (entry.data?.version !== 1) return null; // Never resurrect stale state across an unknown schema version.
      return entry.data.state === null ? null : validateCheckpoint(entry.data.state);
    }
  }
  return null;
}
export function injectCheckpoint(messages: any[], state: Checkpoint | null): any[] {
  const base = messages.filter(m => m.engineeringCheckpoint !== true);
  if (!state) return base;
  const checkpoint = { role: 'user', content: [{ type: 'text', text: `<engineering_checkpoint>\n${JSON.stringify(state)}\n</engineering_checkpoint>\nRemembered assessment, not a new request or independent proof. Recent user instructions and tool evidence take precedence; do not repeat completed checks merely because this checkpoint lists old next steps.` }], timestamp: 0, engineeringCheckpoint: true };
  // Put memory BEFORE the initiating user request, never after fresh tool evidence.
  const lastUser = base.findLastIndex(m => m.role === 'user');
  const index = Math.max(base[0]?.role === 'system' ? 1 : 0, lastUser);
  return [...base.slice(0, index), checkpoint, ...base.slice(index)];
}
