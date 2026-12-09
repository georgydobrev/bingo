// Checks the Linie rules with scripted players: first per picture only, 5 s window, +5, -2 false call.
// Run: node tools/sim/rules-check.cjs
const serve = require('./serve.cjs'), { chromium } = serve.playwright();
(async () => { const web = await serve(); const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs=[]; p.on('pageerror', e => errs.push(e.message));
await p.route('https://main.realtime.ably.net/sse**', r => r.fulfill({ status: 200, contentType: 'text/event-stream', body: '' }));
await p.goto(web.url); await p.waitForTimeout(1200);
const r = await p.evaluate(async () => {
  localStorage.setItem('bingoMusic','off');
  const sent = []; window.tellPhone = (id, ev) => { if (!ev.endsWith('blitz')) sent.push(id[0] + ':' + ev); };
  startGame(false); await new Promise(r => setTimeout(r, 300)); setPaused('rules'); document.getElementById('rulesOverlay').hidden = true; drawn.clear(); shownNow = null;
  const cells = theme().symbols.slice(0,16).map(s=>s.emoji); const on = idx => { const a = Array(16).fill('0'); idx.forEach(i => a[i]='1'); return a.join(''); };
  const marks = {}; const tap = (id, i) => { (marks[id] = marks[id] || []).push(i); playerState({ id, name: id, cells, on: on(marks[id]) }); };
  const call = id => handleCalls([{ id, name: id, type: 'l', cells, on: on(marks[id] || []) }]);
  const reset = () => { closeAfterBingo(); setPaused('rules'); };
  const out = {};
  // row 0 completed by picture 3: A first -> ok, B -> late (only first per picture)
  for (let i = 0; i < 4; i++) { showOnTv(cells[i]); tap('Anna0000',i); tap('Ben00000',i); tap('Carla000',i); }
  const before = scoreOf(players.get('Anna0000')).score;
  call('Anna0000'); reset(); call('Ben00000'); reset();
  out.firstOnly = sent.join(' ') + ' annaPlus=' + (scoreOf(players.get('Anna0000')).score - before); sent.length = 0;
  // Carla (same row, same picture) 3 s after picture 3 left -> still late because taken
  showOnTv(cells[4]); drawn.get(cells[3]).until -= 3000; call('Carla000'); reset();
  out.carlaTaken = sent.join(' '); sent.length = 0;
  // column 0 (0,4,8,12) completed by picture 12 for Ben; reported 4 s after it left -> ok
  for (const i of [4,8,12]) { if (!drawn.get(cells[i]) || i!==4) showOnTv(cells[i]); tap('Ben00000', i); }
  showOnTv(cells[13]); drawn.get(cells[12]).until -= 4000; call('Ben00000'); reset();
  out.within5s = sent.join(' ') + ' benLines=' + players.get('Ben00000').lines.size; sent.length = 0;
  // Anna column 0 too, but 6 s after picture 12 left -> late
  for (const i of [4,8,12]) tap('Anna0000', i);
  drawn.get(cells[12]).until -= 2000; call('Anna0000'); reset();
  out.after5s = sent.join(' '); sent.length = 0;
  // Dora has no line but calls one: false call, -2
  playerState({ id: 'Dora0000', name: 'Dora', cells, on: on([]) }); const d0 = scoreOf(players.get('Dora0000')).score;
  handleCalls([{ id: 'Dora0000', name: 'Dora', type: 'l', cells, on: on([]) }]);
  out.falseCall = sent.join(' ') + ' doraDelta=' + (scoreOf(players.get('Dora0000')).score - d0); sent.length = 0;
  // Anna again with only the old line (it was answered "zu spät" before): used up, false call -2
  const a0 = scoreOf(players.get('Anna0000')).score; call('Anna0000'); reset();
  out.usedUp = sent.join(' ') + ' annaDelta=' + (scoreOf(players.get('Anna0000')).score - a0); sent.length = 0;
  out.scores = ['Anna0000','Ben00000','Carla000'].map(id => id + '=' + scoreOf(players.get(id)).score).join(' ');
  return out; });
console.log(r);
await p.keyboard.press('9'); await p.waitForTimeout(1200);   // diagnosis window (key 9) must show every line, not an error
r.diag = await p.evaluate(() => (document.getElementById('diag') || {}).textContent || ''); await p.keyboard.press('9');
const m = await b.newPage({ viewport: { width: 390, height: 780 } }); m.on('pageerror', e => errs.push('karte: ' + e.message));
await m.addInitScript(() => { localStorage.setItem('bingoPlayer', 'zzzzzzzzz2'); });
await m.route('https://main.realtime.ably.net/sse**', r => r.fulfill({ status: 200, contentType: 'text/event-stream', body: 'id: 1\ndata: {"type":"x","id":"zzzzzzzzz2","ev":"l-late"}\n\n' }));
await m.goto(web.url + 'karte.html?t=silvester&r=testroom1234'); await m.waitForTimeout(1400);
console.log('phone', await m.evaluate(() => document.getElementById('callLinie').textContent));
const want = { firstOnly: /^A:l-ok B:l-taken annaPlus=5$/, carlaTaken: /^C:l-taken$/, within5s: /^B:l-ok benLines=1$/, after5s: /^A:l-late$/, falseCall: /^D:l-fake doraDelta=-2$/, usedUp: /^A:l-fake annaDelta=-2$/, diag: /Roboter:.*gesagt[\s\S]*Läuft seit/ };
const bad = Object.entries(want).filter(([k, re]) => !re.test(r[k])).map(([k]) => k);
console.log(bad.length || errs.length ? 'FEHLER: ' + bad.join(', ') + ' ' + errs.join('; ') : 'Alle Regeln ok');
await b.close(); web.close(); process.exit(bad.length || errs.length ? 1 : 0); })();
