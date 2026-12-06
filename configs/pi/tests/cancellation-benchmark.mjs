import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
const { runProcess } = await import(pathToFileURL(resolve(process.env.PI_BENCH_RUNTIME ?? 'configs/pi/.pi/agent/extensions/subagent/runtime.ts')));
for (const count of [1, 10, 50]) {
  let maximumDelayMs = 0, previous = performance.now(), pids = [];
  const heartbeat = setInterval(() => { const now = performance.now(); maximumDelayMs = Math.max(maximumDelayMs, now - previous - 5); previous = now; }, 5);
  const controller = new AbortController();
  try {
    const source = `const {spawn}=require('node:child_process');const children=Array.from({length:${count}},()=>spawn('sleep',['5'],{stdio:'ignore'}));process.on('SIGTERM',()=>{});console.log(JSON.stringify({pids:children.map(p=>p.pid)}));setInterval(()=>{},100);`;
    const result = await runProcess(process.execPath, ['-e', source], { cwd: process.cwd(), timeoutMs: 5000, signal: controller.signal, onEvent: event => { pids = event.pids ?? []; controller.abort(); } });
    console.log(JSON.stringify({ descendants: count, maximumHeartbeatDelayMs: Math.round(maximumDelayMs), abortToSettlementMs: result.elapsedMs, reason: result.reason }));
    if (result.reason !== 'Aborted') process.exitCode = 1;
  } finally { clearInterval(heartbeat); for (const pid of pids) { try { process.kill(pid, 'SIGKILL'); } catch {} } }
}
