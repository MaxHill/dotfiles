import { spawn } from 'node:child_process';
const models = [
  ['gpt-6.2-sol', 'high'], ['claude-opus-5.5', 'high'],
  ['claude-haiku-5.5', 'low'], ['claude-sonnet-5.5', 'medium'], ['gpt-6.1-sol', 'medium'],
];
async function check([model, thinking]) {
  const started = Date.now();
  const args = ['--offline', '--no-extensions', '--no-mcp', '--no-tools', '--no-skills', '--no-context-files', '--no-session', '--no-approve', '--model', `github-copilot/${model}`, '--thinking', thinking, '--mode', 'json', '-p',
    'A distributed cache invalidates before a database transaction commits. Name the stale-read race and the safe ordering. Answer in at most 60 words.'];
  const child = spawn('pi', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '', stderr = '', timedOut = false;
  const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, 120000);
  child.stdout.on('data', x => output += x); child.stderr.on('data', x => stderr += x);
  const code = await new Promise(resolve => { child.on('close', resolve); child.on('error', () => resolve(1)); });
  clearTimeout(timer);
  const messages = output.split('\n').flatMap(line => { try { const e = JSON.parse(line); return e.type === 'message_end' && e.message?.role === 'assistant' ? [e.message] : []; } catch { return []; } });
  const final = messages.at(-1);
  const result = { model, thinking, actualModel: final?.model, code, timedOut, durationMs: Date.now() - started, stopReason: final?.stopReason, answer: final?.content?.filter(x => x.type === 'text').map(x => x.text).join('\n'), error: final?.errorMessage || stderr || undefined };
  console.log(JSON.stringify(result));
  if (code !== 0 || timedOut || !final || ['error', 'aborted', 'length'].includes(final.stopReason)) process.exitCode = 1;
}
// Two concurrent calls at most. No retries or model fallback in this probe.
for (let i = 0; i < models.length; i += 2) await Promise.allSettled(models.slice(i, i + 2).map(check));
