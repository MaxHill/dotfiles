import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { sdk } from './support.mjs';
import { latestCheckpoint } from '../.pi/agent/extensions/subagent/state.ts';
const source=process.argv[2];if(!source)throw Error('Pass an acceptance sessions directory');
const folder=mkdtempSync(join(tmpdir(),'pi-continuity-'));
const file=join(folder,'session.jsonl');const original=readdirSync(source).find(x=>x.endsWith('.jsonl'));assert(original);copyFileSync(join(source,original),file);
async function open(){
 const manager=sdk.SessionManager.open(file);const cwd=manager.getCwd(),agentDir=process.env.HOME+'/.pi/agent';
 const settingsManager=sdk.SettingsManager.inMemory({defaultProvider:'github-copilot',defaultModel:'gpt-6.2-sol',defaultThinkingLevel:'high',defaultProjectTrust:'never',cacheWarming:'off',compaction:{enabled:true,keepRecentTokens:1}});
 const resourceLoader=new sdk.DefaultResourceLoader({cwd,agentDir,settingsManager,noExtensions:true,additionalExtensionPaths:[resolve('configs/pi/.pi/agent/extensions/engineering-state.ts')]});await resourceLoader.reload();
 const result=await sdk.createAgentSession({cwd,agentDir,settingsManager,resourceLoader,sessionManager:manager,noTools:true});await result.session.bindExtensions({});return {session:result.session,manager};
}
try{
 let {session,manager}=await open();const before=latestCheckpoint(manager.getBranch());assert(before);
 assert.equal(session.settingsManager.getCompactionSettings(session.model).keepRecentTokens,1);
 const summary=await session.compact('Preserve the user objective, no-implementation constraint, observed cache race, verification actually completed, and pending work.');
 assert(summary.summary);assert.deepEqual(latestCheckpoint(manager.getBranch()),before);await session.abort();session.dispose();
 ({session,manager}=await open());assert.deepEqual(latestCheckpoint(manager.getBranch()),before);
 try{await session.prompt('Report the original objective, established concurrency finding, latest completed verification and remaining work. Do not inspect files, repeat tests, call tools or implement anything. Under 150 words.');const answer=session.getLastAssistantText();assert(/cache|consistency/i.test(answer));assert(/stale|race/i.test(answer));assert(/test|verif|probe/i.test(answer));console.log(JSON.stringify({pass:true,checkpointSurvived:true,resumed:true,summary:summary.summary,answer,sessionFile:file}));}
 finally{await session.abort();session.dispose();}
 process.exit(0);
}catch(e){console.error(e);process.exit(1);}
