// Checks every Linie / Bingo call: was the TV's verdict right?
// Truth = what the player sees on the phone when pressing the button: a full row/column (or the
// whole card) whose pictures have all been drawn on the TV. Simulates the real path: phone ->
// api/room (serverless, variable delay, sometimes a slow cold start) -> Ably -> TV, with the
// phone's 150 ms state debounce and the TV's 400 ms call buffer. Virtual clock, real TV code.
// Run: node tools/sim/sim-calls.cjs [games=300] [seed]
const serve = require('./serve.cjs'), { chromium } = serve.playwright();
const GAMES = +(process.argv[2] || 300), SEED = +(process.argv[3] || 777);
(async () => { const web = await serve(); const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.route('https://main.realtime.ably.net/sse**', r => r.fulfill({ status: 200, contentType: 'text/event-stream', body: '' }));
await p.goto(web.url); await p.waitForTimeout(1000);
const r = await p.evaluate(async ([GAMES, SEED]) => {
  localStorage.setItem('bingoMusic', 'off');
  let verdicts = []; window.tellPhone = (id, ev) => verdicts.push({ id, ev });
  startGame(false); await new Promise(r => setTimeout(r, 300)); clearTimeout(drawTimer); setPaused('rules'); document.getElementById('rulesOverlay').hidden = true;
  const realJudge = judgeCall; const judged = new Map(); window.judgeCall = e => { const pp = players.get(e.id) || {}, used = new Set([...(pp.lines || []), ...(pp.spent || [])]); const r = realJudge(e); if (e.nonce) judged.set(e.nonce, { r, used, drawnAtTv: new Set(drawn.keys()), onAtTv: pp.on || '' }); return r; };
  window.updateScores = () => {}; window.remoteCall = () => {}; window.fakeCall = () => {}; window.infoBanner = () => {};
  let T = Date.now(); Date.now = () => T;
  let seed = SEED;
  const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const gauss = () => { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
  const logn = (m, s) => m * Math.exp(s * gauss()), chance = x => rnd() < x;
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const all = theme().symbols.map(s => s.emoji);
  const net = () => logn(250, .5) + (chance(.06) ? 1000 + rnd() * 1500 : 0);   // phone -> api/room -> Ably -> TV
  const stats = { outOfOrder: 0, calls: 0, right: 0, wrongFake: 0, wrongOk: 0, reasons: {}, examples: [] };
  const why = (k, ex) => { stats.reasons[k] = (stats.reasons[k] || 0) + 1; if (stats.examples.filter(x => x.startsWith(k)).length < 3) stats.examples.push(k + ': ' + ex); };

  function game() {
    drawn.clear(); shownNow = shownBefore = null; lineFor.clear(); bingoWinner = null; players.clear(); playerCount = 0;
    gameRunning = true; gameStartAt = T; verdicts = [];
    const q = [], at = (t, f) => q.push({ t: Math.max(t, T), f });
    let buf = [], flushGen = 0;
    // the TV's onmessage, as in connectRoom()
    const lastSeq = {};
    const deliver = d => {
      if (d.seq < (lastSeq[d.id] || 0)) stats.outOfOrder++; else lastSeq[d.id] = d.seq;
      if (d.type === 's') return playerState(d);
      if (d.id && d.cells) playerState(d);
      buf.push(d); const g = ++flushGen;
      at(T + 400, () => { if (g !== flushGen) return; const ev = buf; buf = []; handleCalls(ev); });
    };
    const P = Array.from({ length: 8 }, (_, k) => ({ id: ('cal' + k).padEnd(10, 'x'), name: 'S' + k, react: [1200, 2000, 3000, 5000][k % 4],
      cells: shuffle(all).slice(0, 16), on: Array(16).fill(0), stateGen: 0, seq: 0, called: new Set() }));
    const post = (pl, msg) => { msg.seq = ++pl.seq; at(T + net(), () => deliver(msg)); };
    const snapshot = pl => ({ id: pl.id, name: pl.name, cells: pl.cells, on: pl.on.join('') });
    const sendState = pl => { const g = ++pl.stateGen; at(T + 150, () => { if (g === pl.stateGen) post(pl, { type: 's', ...snapshot(pl) }); }); };
    P.forEach(pl => playerState(snapshot(pl)));
    const tap = (pl, i, v) => { if (pl.on[i] === v) return; pl.on[i] = v; sendState(pl); if (v) at(T + 300, () => look(pl)); };
    const pending = [];
    function look(pl) {   // the player sees a full row on the phone -> presses Linie (2 taps)
      if (!gameRunning) return;
      if (pl.on.every(Boolean) && !pl.called.has('b')) { pl.called.add('b'); at(T + logn(1500, .5), () => call(pl, 'b')); }
      LINES.forEach((l, k) => { if (l.every(i => pl.on[i]) && !pl.called.has(k)) { pl.called.add(k); at(T + logn(1200, .6), () => call(pl, 'l', k)); } });
    }
    function call(pl, type, k) {
      if (!gameRunning) return;
      // the call does not say which line: true if ANY full line on the phone is all drawn
      const good = l => l.every(i => pl.on[i] && drawn.has(pl.cells[i]));
      const cellsIdx = type === 'b' ? [...Array(16).keys()] : LINES[k];
      const truth = type === 'b' ? good(cellsIdx) : LINES.some(good);
      const pre = cellsIdx.some(i => pl.pre && pl.pre.has(i));
      const nonce = Math.random().toString(36).slice(2); pending.push({ nonce, pl, type, truth, pre, sentAt: T, on: pl.on.slice(), lines: type === 'b' ? [[...Array(16).keys()]] : LINES, missing: cellsIdx.filter(i => !(pl.on[i] && drawn.has(pl.cells[i]))).map(i => pl.cells[i]) });
      post(pl, { type, nonce, ...snapshot(pl) });
    }
    const order = shuffle(all); let t = T + 1000;
    order.forEach(emoji => {
      at(t, () => {
        showOnTv(emoji);
        P.forEach(pl => {
          const i = pl.cells.indexOf(emoji);
          if (i >= 0 && !pl.on[i]) at(T + logn(pl.react, .5), () => tap(pl, i, 1));
          // a hunch: taps a picture that is not drawn yet and leaves it (it comes later)
          if (chance(.015)) { const j = pl.on.findIndex((v, x) => !v && !drawn.has(pl.cells[x])); if (j >= 0) { (pl.pre = pl.pre || new Set()).add(j); tap(pl, j, 1); } }
        });
      });
      t += 6000 + rnd() * 5000;
    });
    while (q.length && gameRunning) {
      q.sort((a, b) => a.t - b.t); const e = q.shift(); T = Math.max(T, e.t); e.f();
      if (bingoWinner) { // finish remaining verdicts for 3 s then stop
        const end = T + 3000; while (q.length) { q.sort((a, b) => a.t - b.t); if (q[0].t > end) break; const e2 = q.shift(); T = Math.max(T, e2.t); e2.f(); }
        break;
      }
    }
    gameRunning = false;
    // each call's verdict (judgeCall wrapped, matched by nonce)
    pending.forEach(c => {
      const j = judged.get(c.nonce);
      if (!j) return;
      const ev = j.r;
      // a picture can come, or the player can tap the missing field, while the call is on its way
      // (the TV judges the newest state it has): then the TV is right to accept it
      if (!c.truth && c.lines.some(l => l.every(i => (c.on[i] || j.onAtTv[i] === '1') && j.drawnAtTv.has(c.pl.cells[i])))) c.truth = true;
      // a Linie the player already got, or was already told "zu spät" for, is used up: only a new one counts
      if (c.type === 'l' && c.truth && LINES.every((l, k) => j.used.has(k) || !l.every(i => (c.on[i] || j.onAtTv[i] === '1') && j.drawnAtTv.has(c.pl.cells[i])))) c.truth = false;
      stats.calls++;
      const fake = ev.endsWith('fake'), ok = ev.endsWith('ok');
      if (c.truth && fake) { stats.wrongFake++; why(c.pre ? 'vorab getippt' : 'Netz-Reihenfolge / alter Stand', c.type + ' ' + c.pl.name); }
      else if (!c.truth && ok) { stats.wrongOk++; why('falsch als ok', c.type + ' ' + c.pl.name + ' fehlte beim Senden: ' + c.missing.map(e => e + (drawn.has(e) ? '(später gezogen @' + (drawn.get(e).at - c.sentAt) + 'ms)' : '')).join(',')); }
      else stats.right++;
    });
  }
  for (let g = 0; g < GAMES; g++) game();
  return stats;
}, [GAMES, SEED]);
console.log('Meldungen geprüft:', r.calls, '· richtig beurteilt:', r.right, '· fälschlich FALSCH:', r.wrongFake, '· fälschlich OK:', r.wrongOk);
console.log('Nachrichten in falscher Reihenfolge angekommen (ältere ignoriert der Fernseher):', r.outOfOrder); console.log('Gründe:', r.reasons); r.examples.forEach(x => console.log('  ' + x));
if (errs.length) console.log('Fehler auf der Seite:', errs);
await b.close(); web.close(); process.exit(r.wrongFake || r.wrongOk || errs.length ? 1 : 0); })();
