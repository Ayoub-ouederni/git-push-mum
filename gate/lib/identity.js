// Who is really answering. WorkOS signs people in; the gate is a public client, so there is no key to steal here.
import { createHash, randomBytes } from 'node:crypto';

const sha = (s, enc) => createHash('sha256').update(s).digest(enc);
// Shown in the public registry: the same person always gets the same seal, and nobody can read a name in it.
export const seal = (id) => sha(id, 'hex').slice(0, 8);
// me+mum@gmail.com and m.e@gmail.com are still me.
const mailbox = (email) => {
  const [name, host] = String(email).toLowerCase().split('@'),
    bare = name.split('+')[0];
  return `${/^(gmail|googlemail)\.com$/.test(host) ? bare.replaceAll('.', '') : bare}@${host}`;
};
export const samePerson = (a, b) => a.id === b.id || a.mailbox === b.mailbox;

export function workos({ base = 'https://api.workos.com', clientId, redirect }) {
  async function token(body) {
    const r = await fetch(`${base}/user_management/authenticate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ client_id: clientId, ...body }),
      signal: AbortSignal.timeout(20000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok)
      throw Object.assign(new Error(`WorkOS: ${j.error ?? j.code ?? r.status}`), { over: j.error === 'invalid_grant' });
    return {
      id: j.user.id,
      mailbox: sha(mailbox(j.user.email), 'hex'),
      verified: j.user.email_verified === true,
      refresh: j.refresh_token,
    };
  }
  return {
    ready: Boolean(clientId && redirect),
    begin() {
      const state = randomBytes(24).toString('base64url'),
        verifier = randomBytes(32).toString('base64url');
      const q = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirect,
        response_type: 'code',
        provider: 'authkit',
        state,
        code_challenge: sha(verifier, 'base64url'),
        code_challenge_method: 'S256',
      });
      return { state, verifier, url: `${base}/user_management/authorize?${q}` };
    },
    finish: (code, verifier) => token({ grant_type: 'authorization_code', code, code_verifier: verifier }),
    renew: (refresh) => token({ grant_type: 'refresh_token', refresh_token: refresh }),
  };
}
