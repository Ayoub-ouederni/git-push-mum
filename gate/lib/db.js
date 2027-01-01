// The registry. It lives on the gate, so rewinding production never erases it.
import { DatabaseSync } from 'node:sqlite';

export function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS asks (
      id INTEGER PRIMARY KEY,
      sha TEXT NOT NULL, old TEXT NOT NULL,
      tar_hash TEXT NOT NULL,          -- fingerprint of the exact files that were checked
      plea TEXT NOT NULL DEFAULT '',   -- what the son typed with git push -o
      facts TEXT NOT NULL,             -- JSON, computed by code
      sentence TEXT NOT NULL DEFAULT '', sentence_en TEXT NOT NULL DEFAULT '', -- the same facts, for readers of the registry
      status TEXT NOT NULL,            -- checking blocked ringing held shown approved published refused replaced failed undone
      reason TEXT NOT NULL DEFAULT '',
      words TEXT NOT NULL DEFAULT '',  -- her exact words
      channel TEXT NOT NULL DEFAULT '',
      stand_in INTEGER NOT NULL DEFAULT 0, -- 1 = rehearsal by somebody who is not mum
      kind TEXT NOT NULL DEFAULT 'push', -- push = her son asks, wish = she asks
      seal TEXT NOT NULL DEFAULT '',   -- who said yes, as WorkOS knows her; not a name
      message_id INTEGER,
      checkpoint TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL, answered_at INTEGER, published_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);
  `);
  const columns = db
    .prepare('PRAGMA table_info(asks)')
    .all()
    .map((c) => c.name);
  for (const [name, value] of [
    ['seal', ''],
    ['kind', 'push'],
    ['sentence_en', ''],
  ])
    if (!columns.includes(name)) db.exec(`ALTER TABLE asks ADD COLUMN ${name} TEXT NOT NULL DEFAULT '${value}'`);
  const get = db.prepare('SELECT v FROM settings WHERE k = ?');
  const put = db.prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v');
  const del = db.prepare('DELETE FROM settings WHERE k = ?');
  return {
    raw: db,
    setting: (k) => {
      const r = get.get(k);
      return r ? JSON.parse(r.v) : null;
    },
    set: (k, v) => (v === null ? del.run(k) : put.run(k, JSON.stringify(v))),
    addAsk(a) {
      const r = db
        .prepare(
          `INSERT INTO asks (sha, old, tar_hash, plea, facts, status, created_at)
        VALUES (?, ?, ?, ?, ?, 'checking', ?)`,
        )
        .run(a.sha, a.old, a.tarHash, a.plea, JSON.stringify(a.facts), a.now);
      return this.ask(Number(r.lastInsertRowid));
    },
    ask(id) {
      const r = db.prepare('SELECT * FROM asks WHERE id = ?').get(id);
      return r && { ...r, facts: JSON.parse(r.facts) };
    },
    where(sql, ...args) {
      return db
        .prepare(`SELECT * FROM asks WHERE ${sql}`)
        .all(...args)
        .map((r) => ({ ...r, facts: JSON.parse(r.facts) }));
    },
    update(id, fields) {
      const keys = Object.keys(fields);
      db.prepare(`UPDATE asks SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(
        ...Object.values(fields),
        id,
      );
    },
    // Moves an ask from one status to another only if it is still there: an answer can count once.
    claim(id, from, to) {
      const marks = from.map(() => '?').join(', ');
      return (
        db.prepare(`UPDATE asks SET status = ? WHERE id = ? AND status IN (${marks})`).run(to, id, ...from).changes ===
        1
      );
    },
  };
}
