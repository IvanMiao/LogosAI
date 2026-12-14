import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

if (existsSync('backend/.dev.vars') || !existsSync('backend/.env') || !existsSync('frontend/dist/index.html')) {
  throw new Error('Run npm run setup before starting the local stack.');
}

const grouped = process.platform !== 'win32';
const children = new Set();
let stopping = false;

function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) {
    if (!child.pid) continue;
    if (!grouped) {
      spawn('taskkill', ['/pid', String(child.pid), '/t', '/f']).on('error', () => child.kill());
      continue;
    }
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
  }
}

process.once('SIGINT', () => stop(0));
process.once('SIGTERM', () => stop(0));
for (const workspace of ['backend', 'frontend']) {
  const args = [process.env.npm_execpath, 'run', 'dev', '-w', workspace, '--'];
  if (workspace === 'frontend') args.push('--strictPort');
  else args.push('--port', '8787');
  const child = spawn(process.execPath, args, { stdio: ['ignore', 'inherit', 'inherit'], detached: grouped });
  children.add(child);
  child.once('error', error => {
    console.error(error.message);
    stop(1);
  });
  child.once('exit', code => {
    stop(code ?? 1);
    children.delete(child);
  });
}
