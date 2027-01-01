// The certificate in the frame is not typed by hand: production knows which version is live, when, and who said yes.
(async () => {
  const $ = (id) => document.getElementById(id), when = (ms, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Tunis', ...o }).format(ms);
  const get = (u) => fetch(u).then((r) => r.json()).catch(() => null);
  const v = await get('/live/version.json');
  if (v?.at) {
    $('date').textContent = `${when(v.at, { day: 'numeric', month: 'long', year: 'numeric' })}\n${when(v.at, { hour: '2-digit', minute: '2-digit' })} in Tunis\nversion ${v.sha.slice(0, 7)}`;
    if (v.by !== 'mum') { $('paper').classList.add('rehearsal'); $('stamp').lang = 'en'; $('stamp').textContent = v.by === 'stand-in' ? 'rehearsal' : 'daylight'; $('by').textContent = v.by === 'stand-in' ? 'in rehearsal, by her son' : 'by the tests, in daylight'; }
  }
  const asks = (await get('https://git-push-mum-caup7.sprites.app/registry.json')) ?? [], said = asks.filter((a) => a.words).slice(0, 3);
  $('yet').hidden = asks.some((a) => a.words && !a.rehearsal);
  if (!said.length) return;
  $('last').replaceChildren(...said.map((a) => {
    const li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('small');
    b.dir = 'auto'; b.textContent = `“${a.words.replace(/\.$/, '')}”`;
    s.textContent = [when(a.answered_at ?? a.asked_at, { weekday: 'long', hour: '2-digit', minute: '2-digit' }), a.by_voice ? 'out loud' : '', a.rehearsal ? 'rehearsal, not her' : ''].filter(Boolean).join(', ');
    li.append(b, s); return li;
  }));
})();
