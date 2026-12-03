import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { projectRoot } from './sites-env.mjs';

const envFile = new URL('../.dev.vars', import.meta.url);
const hasEnvFile = existsSync(envFile);
const wrangler = new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url);
const port = '8787';
const { CODESPACES, CODESPACE_NAME, GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN } = process.env;
const codespacesOrigin = CODESPACES === 'true' &&
  /^[a-z0-9-]+$/.test(CODESPACE_NAME ?? '') &&
  /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN ?? '')
  ? 'https://' + CODESPACE_NAME + '-' + port + '.' + GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN
  : null;
const run = spawnSync(process.execPath, [fileURLToPath(wrangler), 'dev',
  '--config', 'dist/server/wrangler.json', '--local', '--persist-to', '.wrangler/state',
  '--ip', '127.0.0.1', '--port', port, '--inspector-port', '0',
  ...(codespacesOrigin ? ['--var', 'MYID_CODESPACES_AUTO_ORIGIN:'+codespacesOrigin] : []),
  ...(hasEnvFile ? ['--env-file', fileURLToPath(envFile)] : []),
], { cwd: projectRoot, stdio: 'inherit' });
if (run.error) throw run.error;
process.exitCode = run.status ?? 1;
