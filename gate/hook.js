// Runs inside git's pre-receive hook, where the new commits are still in quarantine.
// A refusal makes git delete them, so the exact version is set aside first.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';

const say = (l) => console.log(l);
const die = (l) => { say(l); process.exit(1); };
const git = (args, opt = {}) => execFileSync('git', args, { maxBuffer: 64 << 20, ...opt });
const text = (args) => git(args).toString().trim();
const EMPTY = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

const refs = readFileSync(0, 'utf8').trim().split('\n').map((l) => l.split(' '));
if (refs.length !== 1 || refs[0][2] !== 'refs/heads/main') die('Mum only looks at one thing at a time: push main, and nothing else.');
const [old, sha] = refs[0];
if (/^0+$/.test(sha)) die('You cannot delete the site. Not even she can.');

const DATA = process.env.GATE_DATA, first = /^0+$/.test(old);
const range = first ? [sha] : [`${old}..${sha}`];
mkdirSync(`${DATA}/held`, { recursive: true });
writeFileSync(`${DATA}/held/${sha}.pack`, git(['pack-objects', '--revs', '--stdout', '-q'], { input: first ? `${sha}\n` : `${sha}\n^${old}\n` }));
const tar = git(['archive', '--format=tar', sha]);
writeFileSync(`${DATA}/held/${sha}.tar`, tar);

// Every new commit is searched, so a password added then removed is still found.
const leaks = spawnSync(process.env.GITLEAKS || 'gitleaks', ['stdin', '--no-banner', '--redact', '--exit-code', '3', '--log-level', 'error'],
  { input: git(['log', '-p', '--no-ext-diff', '--no-color', ...range]) });
const secrets = leaks.status === 0 ? 'none' : leaks.status === 3 ? 'found' : 'unknown';

const files = text(['diff', '--numstat', '--no-renames', first ? EMPTY : old, sha]).split('\n').filter(Boolean).map((l) => {
  const [add, del, name] = l.split('\t');
  return { name, add: Number(add) || 0, del: Number(del) || 0 };
});
const clean = (s) => s.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 140);
const body = JSON.stringify({
  old, sha, secrets, tarHash: createHash('sha256').update(tar).digest('hex'),
  plea: clean(process.env.GIT_PUSH_OPTION_COUNT > 0 ? process.env.GIT_PUSH_OPTION_0 : ''),
  facts: { files, commits: Number(text(['rev-list', '--count', ...range])), subject: clean(text(['log', '-1', '--format=%s', sha])) },
});

let verdict = 1, rest = '';
const req = http.request({ socketPath: process.env.GATE_SOCK || `${DATA}/gate.sock`, path: process.env.GATE_PUSH || '/push', method: 'POST' }, (res) => {
  res.setEncoding('utf8');
  res.on('data', (d) => {
    const lines = (rest + d).split('\n'); rest = lines.pop();
    for (const l of lines) { const m = JSON.parse(l); if ('say' in m) say(m.say); else verdict = m.exit; }
  });
  res.on('end', () => process.exit(verdict));
});
req.on('error', () => die('The line to mum is down. Nothing goes live.'));
req.end(body);
