// Human-like party players against the TV's real scoring code (judge/playerState/judgeCall/scoreOf).
// Virtual clock. One detailed game (endstand screenshot) + many games for statistics.
// Run: node tools/sim/sim-human.cjs [games=500] [seed]
const serve = require('./serve.cjs'), { chromium } = serve.playwright();
const OUT = require('node:path').join(require('node:os').tmpdir(), 'sim-human-endstand.png');
const GAMES = +(process.argv[2] || 500), SEED = +(process.argv[3] || 20261207);
(async () => { const web = await serve(); const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs=[]; p.on('pageerror', e => errs.push(e.message));
await p.route('https://main.realtime.ably.net/sse**', r => r.fulfill({ status: 200, contentType: 'text/event-stream', body: '' }));
await p.goto(web.url); await p.waitForTimeout(1200);
const r = await p.evaluate(async ([GAMES, SEED]) => {
  localStorage.setItem('bingoMusic','off');
  window.tellPhone = () => {};
  startGame(); await new Promise(r => setTimeout(r, 300)); clearTimeout(drawTimer); setPaused('rules'); document.getElementById('rulesOverlay').hidden = true;
  const realUpdate = window.updateScores;
  let T = Date.now(); Date.now = () => T;
  let seed = SEED;
  const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const gauss = () => { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
  const logn = (median, spread) => median * Math.exp(spread * gauss());     // human reaction times: skewed
  const chance = x => rnd() < x;
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const all = theme().symbols.map(s => s.emoji);

  // react: median reaction (ms), spread; overlook: does not see the picture on the card at first;
  // confuse: taps a look-alike / wrong picture of the card; fat: hits the neighbour cell;
  // undo: taps a marked cell again by accident (unmarks it); away: chance per picture to get
  // distracted (talking, drinks) for 15-60 s; scan: how well they check their card against the TV
  // (catch missed pictures, see red cells); eager: calls Linie when 3 of 4 are marked (miscounts);
  // forget: forgets to call a real Linie; callMs: how long until "Linie!" is pressed; tire: slower over time
  const PROFILES = [
    { name: 'Flink',        react: 1100, spread: .35, overlook: .04, confuse: .05, fat: .06, undo: .02, away: .01, scan: .6, eager: .10, forget: .05, callMs: 1200, tire: 0 },
    { name: 'Schnecke',     react: 6500, spread: .45, overlook: .10, confuse: .01, fat: .01, undo: .01, away: .02, scan: .9, eager: .02, forget: .10, callMs: 6000, tire: .1 },
    { name: 'Chaot',        react: 2200, spread: .6,  overlook: .08, confuse: .09, fat: .09, undo: .05, away: .03, scan: .3, eager: .25, forget: .10, callMs: 2500, tire: .2 },
    { name: 'Plaudertasche',react: 2500, spread: .5,  overlook: .05, confuse: .03, fat: .03, undo: .02, away: .12, scan: .5, eager: .08, forget: .25, callMs: 3500, tire: 0 },
    { name: 'Oma Gerda',    react: 5000, spread: .4,  overlook: .08, confuse: .02, fat: .12, undo: .04, away: .02, scan: .7, eager: .05, forget: .15, callMs: 5000, tire: .2 },
    { name: 'Kind Mia',     react: 1500, spread: .5,  overlook: .06, confuse: .07, fat: .05, undo: .03, away: .05, scan: .3, eager: .35, forget: .02, callMs: 1000, tire: .3 },
    { name: 'Beschwipst',   react: 2000, spread: .5,  overlook: .05, confuse: .03, fat: .04, undo: .03, away: .05, scan: .5, eager: .10, forget: .10, callMs: 2500, tire: 1.2 },
    { name: 'Anna',         react: 2600, spread: .45, overlook: .05, confuse: .03, fat: .03, undo: .02, away: .03, scan: .7, eager: .08, forget: .08, callMs: 2500, tire: .1 },
    { name: 'Ben',          react: 3000, spread: .45, overlook: .05, confuse: .02, fat: .04, undo: .02, away: .04, scan: .7, eager: .06, forget: .10, callMs: 3000, tire: .1 },
    { name: 'Carla',        react: 2300, spread: .4,  overlook: .04, confuse: .03, fat: .02, undo: .01, away: .03, scan: .8, eager: .05, forget: .05, callMs: 2000, tire: .1 },
  ];

  function game(detail) {
    drawn.clear(); shownNow = shownBefore = null; lineFor.clear(); bingoWinner = null; players.clear(); playerCount = 0;
    gameRunning = true; gameStartAt = T;
    const q = []; const at = (t, f) => q.push({ t: Math.max(t, T), f });
    const net = () => 150 + rnd() * 700;                       // phone -> TV
    const stats = {};
    const P = PROFILES.map((pr, k) => {
      const pl = { ...pr, id: ('hum' + k).padEnd(10, 'x'), cells: shuffle(all).slice(0, 16), on: Array(16).fill(0), awayUntil: 0, called: new Set(), seen: new Set() };
      stats[pl.name] = { fake: 0, late: 0, ok: 0, taps: 0, wrongTaps: 0 };
      return pl;
    });
    const send = pl => at(T + net(), () => { playerState({ id: pl.id, name: pl.name, cells: pl.cells, on: pl.on.join('') }); });
    const setCell = (pl, i, v) => { if (pl.on[i] === v) return; pl.on[i] = v; send(pl); if (v) { stats[pl.name].taps++; if (!drawn.has(pl.cells[i])) stats[pl.name].wrongTaps++; at(T + 900, () => callCheck(pl)); } };
    const tired = pl => 1 + pl.tire * (T - gameStartAt) / 600000;   // e.g. +120 % after 10 min for "Beschwipst"
    P.forEach(pl => playerState({ id: pl.id, name: pl.name, cells: pl.cells, on: pl.on.join('') }));
    const nb = i => { const c = [i - 1, i + 1, i - 4, i + 4].filter(j => j >= 0 && j < 16 && (j >> 2 === i >> 2 || j % 4 === i % 4)); return c[Math.floor(rnd() * c.length)]; };

    // a player looks at the TV for a picture
    function see(pl, emoji) {
      const i = pl.cells.indexOf(emoji);
      if (T < pl.awayUntil) return;                                 // distracted: does not see it
      if (i < 0) {                                                  // not on the card
        if (chance(pl.confuse)) { const j = pl.on.findIndex((v, x) => !v && !drawn.has(pl.cells[x]) && chance(.3)); if (j >= 0) at(T + logn(pl.react, pl.spread) * tired(pl), () => setCell(pl, j, 1)); }
        return;
      }
      if (pl.on[i] || chance(pl.overlook)) return;
      at(T + logn(pl.react, pl.spread) * tired(pl), () => {
        if (T < pl.awayUntil) return;
        if (chance(pl.fat)) { const j = nb(i); if (!pl.on[j]) { setCell(pl, j, 1); if (chance(pl.scan)) at(T + 1500 + rnd() * 4000, () => { setCell(pl, j, drawn.has(pl.cells[j]) ? 1 : 0); setCell(pl, i, 1); }); return; } }
        if (pl.on[i]) return;
        setCell(pl, i, 1);
        if (chance(pl.undo)) at(T + 300 + rnd() * 600, () => setCell(pl, i, 0));   // double tap
      });
    }
    // every 15-35 s the player compares the card with the TV (history, red cells in the list)
    function scan(pl) {
      if (T >= pl.awayUntil) {
        const s = scoreOf(players.get(pl.id));
        pl.cells.forEach((c, i) => {
          if (pl.on[i] && s.cls[i] === 'wrong' && chance(pl.scan)) setCell(pl, i, 0);                  // red: tap away
          else if (pl.on[i] && s.cls[i] === 'void' && chance(pl.scan * .4)) { setCell(pl, i, 0); at(T + 800, () => setCell(pl, i, 1)); }  // grey: re-tap
          else if (!pl.on[i] && drawn.has(c) && chance(pl.scan * .5)) at(T + rnd() * 3000, () => setCell(pl, i, 1));   // missed: catch up
        });
      }
      at(T + 15000 + rnd() * 20000, () => scan(pl));
    }
    // Linie / Bingo by what the player THINKS is marked (their own taps, not the TV's judgement)
    function callCheck(pl) {
      if (over) return;
      if (pl.on.every(Boolean) && !pl.called.has('b')) { pl.called.add('b'); at(T + logn(pl.callMs, .4), () => call(pl, 'b')); return; }
      LINES.forEach((l, k) => {
        const n = l.filter(i => pl.on[i]).length;
        if (pl.called.has(k)) return;
        if (n === 4) { pl.called.add(k); if (!chance(pl.forget)) at(T + logn(pl.callMs, .5) * tired(pl), () => call(pl, 'l', k)); }
        else if (n === 3 && chance(pl.eager * .3)) { pl.called.add('e' + k + T); at(T + logn(pl.callMs, .5), () => call(pl, 'l', k)); }
      });
    }
    function call(pl, type, k) {
      if (over) return;
      const res = judgeCall({ id: pl.id, name: pl.name, type });
      const st = stats[pl.name];
      if (res === 'fake') { st.fake++; if (k !== undefined) pl.called.delete(k); at(T + 2000 + rnd() * 3000, () => scan(pl)); }   // looks at the card after "FALSCH"
      else if (res === 'late') st.late++; else st.ok++;
      if (type === 'b' && res === 'fake') pl.called.delete('b');
      if (type === 'b' && res === 'ok') { over = true; winner = pl.name; }
    }
    let over = false, winner = null;
    const order = shuffle(all); let t = T + 1000;
    order.forEach(emoji => {
      at(t, () => { showOnTv(emoji); P.forEach(pl => { if (chance(pl.away)) pl.awayUntil = T + 15000 + rnd() * 45000; see(pl, emoji); }); });
      t += 6000 + rnd() * 5000;
    });
    P.forEach(pl => at(T + 10000 + rnd() * 20000, () => scan(pl)));
    while (q.length && !over) { q.sort((a, b) => a.t - b.t); const e = q.shift(); if (e.t > t + 60000) break; T = Math.max(T, e.t); e.f(); }
    const res = P.map(pl => { const pp = players.get(pl.id), s = scoreOf(pp); return { name: pl.name, score: s.score, valid: s.valid, inTime: s.inTime, blitz: s.blitz, wrong: s.wrong, lines: pp.lines.size, bingo: !!pp.bingo, ...stats[pl.name] }; })
      .sort((a, b) => b.score - a.score);
    return { res, pictures: drawn.size, minutes: (T - gameStartAt) / 60000, winner };
  }

  window.updateScores = () => {};
  const agg = {}; let pics = 0, mins = 0, noBingo = 0;
  PROFILES.forEach(pr => agg[pr.name] = { pts: 0, rank: 0, wins: 0, bingo: 0, lines: 0, blitz: 0, wrong: 0, fake: 0, late: 0, wrongTaps: 0, top3: 0 });
  for (let g = 0; g < GAMES; g++) {
    const G = game(false); pics += G.pictures; mins += G.minutes; if (!G.winner) noBingo++;
    G.res.forEach((x, rank) => { const a = agg[x.name]; a.pts += x.score; a.rank += rank + 1; if (rank === 0) a.wins++; if (rank < 3) a.top3++; if (x.bingo) a.bingo++;
      a.lines += x.lines; a.blitz += x.blitz; a.wrong += x.wrong; a.fake += x.fake; a.late += x.late; a.wrongTaps += x.wrongTaps; });
  }
  const f = (v, d = 1) => (v / GAMES).toFixed(d);
  const table = Object.entries(agg).sort((a, b) => b[1].pts - a[1].pts).map(([n, a]) =>
    [n, f(a.pts), f(a.rank), Math.round(a.wins / GAMES * 100) + '%', Math.round(a.top3 / GAMES * 100) + '%', Math.round(a.bingo / GAMES * 100) + '%', f(a.lines), f(a.blitz), f(a.wrongTaps), f(a.wrong), f(a.fake), f(a.late)]);
  // one game in detail with the real scoreboard and endstand
  window.updateScores = realUpdate;
  seed = 4242;
  const G = game(true); updateScores(); gameRunning = false; showEndstand();
  return { table, avgPics: (pics / GAMES).toFixed(0), avgMin: (mins / GAMES).toFixed(1), noBingo, detail: G };
}, [GAMES, SEED]);
console.log('Spiele:', GAMES, '· Ø Bilder', r.avgPics, '· Ø Minuten', r.avgMin, '· ohne Bingo', r.noBingo);
console.log('Spieler | Ø Punkte | Ø Rang | Sieg | Top3 | Bingo | Ø Linien | Ø Blitz | Ø Fehltipps | Ø Rot am Ende | Ø falsche Meldungen | Ø zu spät');
r.table.forEach(x => console.log(x.join(' | ')));
console.log('\nEINZELSPIEL', r.detail.pictures, 'Bilder,', r.detail.minutes.toFixed(1), 'min, Bingo:', r.detail.winner);
r.detail.res.forEach((x, i) => console.log(i + 1, x.name, 'P' + x.score, 'T' + x.valid, 'I' + x.inTime, 'B' + x.blitz, 'F' + x.wrong, 'L' + x.lines, x.bingo ? 'BINGO' : '', 'fake' + x.fake, 'late' + x.late, 'wrongTaps' + x.wrongTaps));
await p.waitForTimeout(600); await p.screenshot({ path: OUT }); console.log('Endstand-Bild:', OUT);
if (errs.length) console.log('Fehler auf der Seite:', errs); await b.close(); web.close(); })();
