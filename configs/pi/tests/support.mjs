import { realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
export const hostRoot = process.env.PI_TEST_PACKAGE || resolve(dirname(realpathSync(execFileSync('which', ['pi'], { encoding: 'utf8' }).trim())), '../..');
export const sdk = await import(pathToFileURL(resolve(hostRoot, 'dist/index.js')).href);
const require = createRequire(resolve(hostRoot, 'package.json'));
const { createJiti } = require('jiti');
const aliases = {
  '@earendil-works/pi-coding-agent': resolve(hostRoot, 'dist/index.js'),
  ...Object.fromEntries(['pi-agent-core', 'pi-ai', 'pi-tui'].map(name => [`@earendil-works/${name}`, resolve(hostRoot, `node_modules/@earendil-works/${name}/dist/index.js`)])),
  typebox: require.resolve('typebox'),
};
export const load = file => createJiti(import.meta.url, { alias: aliases }).import(file);
// Standalone SDK imports keep workers alive; tests exit after their assertions via the runner.
