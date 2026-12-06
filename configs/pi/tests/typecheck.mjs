import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { hostRoot } from './support.mjs';
const root = mkdtempSync(resolve(tmpdir(), 'pi-types-'));
try {
  const paths = { '@earendil-works/pi-coding-agent': [resolve(hostRoot,'dist/index.d.ts')], 'typebox': [resolve(hostRoot,'node_modules/typebox/build/index.d.mts')] };
  for (const name of ['pi-agent-core','pi-ai','pi-tui']) paths[`@earendil-works/${name}`] = [resolve(hostRoot,`node_modules/@earendil-works/${name}/dist/index.d.ts`)];
  const config = { compilerOptions: { strict: true, noEmit: true, skipLibCheck: true, target: 'ES2023', module: 'ESNext', moduleResolution: 'Bundler', allowImportingTsExtensions: true, paths, typeRoots: [resolve(hostRoot,'node_modules/@types')] }, files: ['index.ts','agents.ts','runtime.ts','child-policy.ts','state.ts'].map(f=>resolve('configs/pi/.pi/agent/extensions/subagent',f)).concat(resolve('configs/pi/.pi/agent/extensions/engineering-state.ts')) };
  writeFileSync(resolve(root,'tsconfig.json'),JSON.stringify(config));
  const result = spawnSync('tsc',['-p',resolve(root,'tsconfig.json')],{encoding:'utf8',timeout:30000});
  process.stdout.write(result.stdout || '');process.stderr.write(result.stderr || '');
  if(result.error) console.error(result.error); process.exitCode = result.status ?? 1;
} finally { rmSync(root,{recursive:true,force:true}); }
process.exit(process.exitCode ?? 0);
