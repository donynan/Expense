import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const expoCli = resolve(projectRoot, 'node_modules/expo/bin/cli');
const processes = [
  {
    name: 'Gemini bill API',
    child: spawn(process.execPath, ['server/gemini-bill-api.mjs'], {
      cwd: projectRoot,
      stdio: 'inherit',
    }),
  },
  {
    name: 'Expo',
    child: spawn(process.execPath, [expoCli, 'start', ...process.argv.slice(2)], {
      cwd: projectRoot,
      stdio: 'inherit',
    }),
  },
];

let isShuttingDown = false;
function shutdown(exitCode) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  for (const { child } of processes) {
    if (child.exitCode === null) child.kill();
  }
  setTimeout(() => process.exit(exitCode), 10000).unref();
}

for (const { name, child } of processes) {
  child.on('error', error => {
    console.error(`Unable to start ${name}: ${error.message}`);
    shutdown(1);
  });
  child.on('exit', (code, signal) => {
    if (!isShuttingDown) {
      if (code !== 0) console.error(`${name} stopped (${signal || `exit code ${code}`}).`);
      shutdown(code ?? 1);
    }
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
