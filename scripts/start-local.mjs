import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { projectRoot } from './sites-env.mjs';

const envFile = new URL('../.dev.vars', import.meta.url);
const wrangler = new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url);
const run = spawnSync(process.execPath, [fileURLToPath(wrangler), 'dev',
  '--config', 'dist/server/wrangler.json', '--local', '--persist-to', '.wrangler/state',
  '--ip', '127.0.0.1', '--port', '8787', '--inspector-port', '0',
  ...(existsSync(envFile) ? ['--env-file', fileURLToPath(envFile)] : []),
], { cwd: projectRoot, stdio: 'inherit' });
if (run.error) throw run.error;
process.exitCode = run.status ?? 1;
