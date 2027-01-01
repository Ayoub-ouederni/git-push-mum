// Production. Port 8080 is the public site. Port 8081 only answers the gate, through a Sprite permission.
import http from 'node:http';
import { spawn } from 'node:child_process';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { extname, join, normalize } from 'node:path';

const DATA = process.env.PROD_DATA,
  state = `${DATA}/live.json`;
mkdirSync(`${DATA}/versions`, { recursive: true });
const live = () => (existsSync(state) ? JSON.parse(readFileSync(state, 'utf8')) : null);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json',
};

http
  .createServer((q, r) => {
    let path;
    try {
      path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    } catch {
      return r.writeHead(400, { 'content-type': 'text/plain' }).end('I cannot read this address.\n');
    }
    const now = live();
    if (path === '/live/version.json') {
      r.setHeader('content-type', TYPES['.json']);
      r.setHeader('cache-control', 'no-store');
      return r.end(JSON.stringify(now ?? {}));
    }
    if (!now) return r.writeHead(503, { 'content-type': 'text/plain' }).end('Mum has not approved anything yet.\n');
    const root = `${DATA}/versions/${now.sha}`,
      file = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path));
    if (!file.startsWith(`${root}/`) || !existsSync(file) || !statSync(file).isFile())
      return r.writeHead(404, { 'content-type': 'text/plain' }).end('Not here.\n');
    r.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
      'x-content-type-options': 'nosniff',
    });
    createReadStream(file).pipe(r);
  })
  .listen(Number(process.env.PORT || 8080), '0.0.0.0');

http
  .createServer(async (q, r) => {
    if (q.method !== 'POST' || q.url !== '/release') return r.writeHead(404).end();
    const info = JSON.parse(q.headers['x-release']);
    if (!/^[0-9a-f]{40}$/.test(info.sha)) return r.writeHead(400).end();
    const dir = `${DATA}/versions/${info.sha}`,
      tmp = `${dir}.new`;
    rmSync(tmp, { recursive: true, force: true });
    mkdirSync(tmp);
    const tar = spawn('tar', ['-x', '--no-same-owner', '-C', tmp]);
    q.pipe(tar.stdin);
    tar.stdin.on('error', () => {});
    if (await new Promise((d) => tar.on('close', d))) {
      rmSync(tmp, { recursive: true, force: true });
      return r.writeHead(400).end('bad archive');
    }
    rmSync(dir, { recursive: true, force: true });
    renameSync(tmp, dir);
    writeFileSync(`${state}.new`, JSON.stringify(info));
    renameSync(`${state}.new`, state); // the switch happens in one move
    r.setHeader('content-type', 'application/json');
    r.end(JSON.stringify(info));
  })
  .listen(Number(process.env.DEPLOY_PORT || 8081), '0.0.0.0');
