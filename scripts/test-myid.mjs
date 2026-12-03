import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const tests = readdirSync(root).filter(name =>
  /^test-.+\.cjs$/.test(name) && name !== 'test-dashboard-api.cjs'
).sort();
if (!tests.length) throw new Error('MyID regression tests not found.');

// test-dashboard-api.cjs remains an alias for test-myid-integration.cjs.
const run = spawnSync(process.execPath, ['--test', '--test-concurrency=2', ...tests], {
  cwd: root,
  stdio: 'inherit',
});
if (run.error) throw run.error;
process.exitCode = run.status ?? 1;
