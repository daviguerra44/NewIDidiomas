import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { fileURLToPath } from 'node:url';
import { projectRoot } from './sites-env.mjs';

const envFile = new URL('../.dev.vars', import.meta.url);
const hasEnvFile = existsSync(envFile);
const configuredOrigin = hasEnvFile ? parseEnv(readFileSync(envFile, 'utf8')).MYID_CODESPACES_ORIGIN : undefined;
if (configuredOrigin) {
  const url = new URL(configuredOrigin);
  if (url.protocol !== 'https:' || url.origin !== configuredOrigin) {
    throw new Error('MYID_CODESPACES_ORIGIN deve conter apenas a origem HTTPS aberta no navegador.');
  }
}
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
  ...(codespacesOrigin && !configuredOrigin ? ['--var', 'MYID_CODESPACES_ORIGIN:'+codespacesOrigin] : []),
  ...(hasEnvFile ? ['--env-file', fileURLToPath(envFile)] : []),
], { cwd: projectRoot, stdio: 'inherit' });
if (run.error) throw run.error;
process.exitCode = run.status ?? 1;
