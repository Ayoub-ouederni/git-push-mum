// The cell: no internet, no keys. It runs a stranger's code and only says "ok" or "broken".
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

const here = import.meta.dirname,
  asNobody = process.env.CELL_USER === 'nobody';
// The house tests come from the cell and run first, alone: the pushed code cannot remove or disturb them.
async function run(dir) {
  const house = await tests(dir, `${dir}/house/`);
  if (!house.ok || !existsSync(`${dir}/site/tests`)) return house;
  const own = await tests(dir, `${dir}/site/tests/`);
  return { ...own, passed: house.passed + own.passed };
}
function tests(dir, folder) {
  const own = ['--test', '--test-timeout=15000', '--test-reporter=tap', folder];
  const [cmd, args] = asNobody
    ? ['sudo', ['-n', '-u', 'nobody', 'env', '-i', 'PATH=/usr/bin:/bin', `SITE=${dir}/site`, process.execPath, ...own]]
    : [process.execPath, own];
  return new Promise((done) => {
    const p = spawn(cmd, args, {
      cwd: `${dir}/site`,
      env: asNobody ? { PATH: process.env.PATH } : { PATH: process.env.PATH, SITE: `${dir}/site` },
    });
    let out = '';
    const keep = (d) => {
      if (out.length < 200000) out += d;
    };
    p.stdout.on('data', keep);
    p.stderr.on('data', keep);
    const t = setTimeout(() => {
      p.kill('SIGKILL');
      if (asNobody) spawnSync('sudo', ['-n', 'pkill', '-9', '-u', 'nobody']);
    }, 25000);
    p.on('close', (code) => {
      clearTimeout(t);
      const failed = [...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)]
        .map((m) => m[1])
        .filter((n) => !n.startsWith('/') && !n.endsWith('.js'));
      const passed = Number(out.match(/^# pass (\d+)/m)?.[1] ?? 0);
      done({
        ok: code === 0 && passed > 0,
        passed,
        why: code === 0 ? '' : (failed[0] ?? (code === null ? 'too slow' : 'the tests could not run')).slice(0, 160),
      });
    });
  });
}
http
  .createServer(async (q, r) => {
    if (q.method !== 'POST' || q.url !== '/run') return r.writeHead(404).end();
    const dir = mkdtempSync(`${tmpdir()}/version-`);
    try {
      chmodSync(dir, 0o755);
      mkdirSync(`${dir}/site`);
      cpSync(`${here}/house`, `${dir}/house`, { recursive: true });
      const tar = spawn('tar', ['-x', '--no-same-owner', '-C', `${dir}/site`]);
      q.pipe(tar.stdin);
      tar.stdin.on('error', () => {});
      const code = await new Promise((d) => tar.on('close', d));
      const result = code === 0 ? await run(dir) : { ok: false, passed: 0, why: 'the files could not be opened' };
      r.setHeader('content-type', 'application/json');
      r.end(JSON.stringify(result));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  })
  .listen(Number(process.env.PORT || 8080), '0.0.0.0', () => console.log('cell ready'));
