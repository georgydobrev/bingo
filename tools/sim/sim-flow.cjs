// Game flow under chaos, with the TV's real timers (Playwright's fake clock, so a 9-minute game
// takes a few seconds). Players tap, report right / wrong / late Linien and Bingos at any moment,
// the host presses Pause / Weiter and opens the QR window. Rules that must always hold:
//  - a real Bingo ends the game (ranking within 15 s), nothing can make it continue afterwards
//  - the game never gets stuck: while it runs and nothing pauses it, something happens within 20 s
//  - after the last picture the final countdown comes and the game ends
// Exit code 1 if a rule is broken. Run: node tools/sim/sim-flow.cjs [games=40] [seed]
const serve = require('./serve.cjs'), { chromium } = serve.playwright();
const GAMES = +(process.argv[2] || 40), SEED = +(process.argv[3] || 99);
(async () => {
  const web = await serve(); const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('https://main.realtime.ably.net/sse**', r => r.fulfill({ status: 200, contentType: 'text/event-stream', body: '' }));
  await p.route('**/api/room**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  await p.addInitScript(seed => {   // reproducible: the TV's own Math.random is seeded too
    let s = seed; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    localStorage.setItem('bingoMusic', 'off');
  }, SEED);
  await p.emulateMedia({ reducedMotion: 'reduce' });   // picture changes without the fly animation (its timing is not on the fake clock)
  await p.clock.install({ time: new Date('2026-12-24T18:00:00') });
  await p.goto(web.url); await p.clock.runFor(2500);
  await p.evaluate(() => { window.tellPhone = () => {}; window.connectRoom = () => {}; });
  const broken = []; const bad = m => { if (broken.length < 25) broken.push(m); };
  // fixed scenarios first (each one was a real bug at a party)
  const scenario = async (name, setup, waitMs, check) => {
    await p.evaluate(setup); await p.clock.runFor(waitMs);
    const msg = await p.evaluate(check); if (msg) bad('Szenario "' + name + '": ' + msg);
    await p.evaluate(() => { if (gameRunning) { stopGame(); } }); await p.clock.runFor(12000);
  };
  await scenario('Bingo, 1 s später meldet jemand Linie', () => {
    startGame(false); document.getElementById('rulesOverlay').hidden = true; clearTimeout(drawTimer);
    const c = theme().symbols.slice(0, 16).map(s => s.emoji); c.forEach(e => showOnTv(e));
    playerState({ id: 'winnerxxxx', name: 'Win', cells: c, on: '1'.repeat(16), seq: 1 });
    playerState({ id: 'linerxxxxx', name: 'Lin', cells: c, on: '1111' + '0'.repeat(12), seq: 1 });
    handleCalls([{ id: 'winnerxxxx', name: 'Win', type: 'b', seq: 2 }]);
    setTimeout(() => handleCalls([{ id: 'linerxxxxx', name: 'Lin', type: 'l', seq: 2 }]), 1000);
  }, 20000, () => gameRunning ? 'das Spiel läuft nach 20 s noch weiter' : (document.getElementById('endstand') ? '' : 'kein Endstand'));
  await scenario('Gastgeber drückt 2 (Bingo) und nochmal 2', () => {
    startGame(false); document.getElementById('rulesOverlay').hidden = true;
    const key = k => document.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
    setTimeout(() => key('2'), 9000); setTimeout(() => key('2'), 11000); setTimeout(() => key('7'), 12000); setTimeout(() => key('1'), 13000);
  }, 30000, () => gameRunning ? 'das Spiel läuft nach Bingo weiter' : (document.getElementById('endstand') ? '' : 'kein Endstand'));
  await scenario('jemand drückt alle 2 s auf Linie (zu spät)', () => {
    startGame(false); document.getElementById('rulesOverlay').hidden = true;
    const c = theme().symbols.slice(0, 16).map(s => s.emoji); window.SCN = { c, n: drawn.size, seq: 1 };
    playerState({ id: 'spamxxxxxx', name: 'Spam', cells: c, on: '1111' + '0'.repeat(12), seq: 1 });
    SCN.iv = setInterval(() => handleCalls([{ id: 'spamxxxxxx', name: 'Spam', type: 'l', seq: ++SCN.seq }]), 2000);
  }, 60000, () => { clearInterval(SCN.iv); return drawn.size < 4 ? 'in 60 s nur ' + drawn.size + ' Bilder: das Spiel wird von den Meldungen angehalten' : ''; });
  let games = 0, bingos = 0, ends = 0, steps = 0;
  for (let g = 0; g < GAMES; g++) {
    await p.evaluate(g => {
      startGame(false); document.getElementById('rulesOverlay').hidden = true;
      const all = theme().symbols.map(s => s.emoji);
      const sh = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      window.SIM = { g, players: ['Anna', 'Ben', 'Carla', 'Dora', 'Emil', 'Fritz'].map((n, k) => ({ id: (n + 'xxxxxxxxx').slice(0, 10), name: n, cells: sh(all).slice(0, 16), on: Array(16).fill(0), seq: 0, react: [1500, 3000, 6000, 2500, 2000, 4000][k] })),
        pending: [], lastChange: Date.now(), lastShown: null, bingoAt: 0, hostPausedAt: 0, events: [] };
      SIM.players.forEach(pl => playerState({ id: pl.id, name: pl.name, cells: pl.cells, on: pl.on.join(''), seq: ++pl.seq }));
    }, g);
    let over = false, t = 0;
    while (!over && t < 20 * 60000) {
      await p.clock.runFor(250); t += 250; steps++;
      const r = await p.evaluate(() => {
        const S = SIM, now = Date.now(), out = [];
        const send = pl => { const msg = { id: pl.id, name: pl.name, cells: pl.cells, on: pl.on.join(''), seq: ++pl.seq }; S.pending.push({ at: now + 200 + Math.random() * 900, f: () => playerState(msg) }); };
        const call = (pl, type) => { const msg = { id: pl.id, name: pl.name, type, cells: pl.cells, on: pl.on.join(''), seq: ++pl.seq }; S.pending.push({ at: now + 300 + Math.random() * 1500, f: () => { playerState(msg); handleCalls([msg]); S.events.push(type + ':' + pl.name); } }); };
        // network deliveries that are due
        S.pending.sort((a, b) => a.at - b.at); while (S.pending.length && S.pending[0].at <= now) S.pending.shift().f();
        // players react to the picture on the TV
        if (shownNow !== S.lastShown) {
          S.lastShown = shownNow; S.lastChange = now;
          if (shownNow) S.players.forEach(pl => { const i = pl.cells.indexOf(shownNow); if (i >= 0 && Math.random() > (pl.name === 'Fritz' || pl.name === 'Anna' ? 0 : .1)) S.pending.push({ at: now + pl.react * (0.6 + Math.random()), f: () => { pl.on[i] = 1; send(pl); } }); });
        }
        if (gameRunning) S.players.forEach(pl => {
          const p = players.get(pl.id); if (!p) return; const s = scoreOf(p);
          if (s.have === 16 && Math.random() < .2) call(pl, 'b');                                      // real Bingo
          s.rows.forEach((n, k) => { if (n === 4 && !(pl.called ||= new Set()).has(k) && Math.random() < .15) { pl.called.add(k); call(pl, 'l'); } });   // real (maybe late) Linie, once
          if (pl.name === 'Dora' && s.rows.some(n => n === 4) && Math.random() < .08) call(pl, 'l');   // Dora presses Linie again and again
          if (Math.random() < .0015) call(pl, Math.random() < .8 ? 'l' : 'b');                          // pressed by mistake
          if (Math.random() < .002) { const j = Math.floor(Math.random() * 16); if (!pl.on[j]) { pl.on[j] = 1; send(pl); S.pending.push({ at: now + 3000, f: () => { if (!drawn.has(pl.cells[j])) { pl.on[j] = 0; send(pl); } } }); } }   // wrong tap, taken back when it turns red
        });
        // the host: Pause and later Weiter, the QR window open and closed
        if (gameRunning && document.body.classList.contains('playing')) {
          if (!S.hostPausedAt && !isPaused && Math.random() < .0008) { pauseGame(...fixedMessages.p); S.hostPausedAt = now; S.events.push('host-pause'); }
          else if (S.hostPausedAt && now - S.hostPausedAt > 4000 + Math.random() * 20000) { if (pauseKind === 'announce') resumeGame(); S.hostPausedAt = 0; S.events.push('host-weiter'); }
          if (!S.hostPausedAt && Math.random() < .0005) { togglePhone(); S.qrAt = now; S.events.push('qr'); }
          if (S.qrAt && now - S.qrAt > 5000) { if (!document.getElementById('phoneOverlay').hidden) togglePhone(); S.qrAt = 0; }
        }
        // rules
        if (bingoWinner && !S.bingoAt) S.bingoAt = now;
        if (S.bingoAt && gameRunning && now - S.bingoAt > 15000) out.push('Bingo gemeldet, aber das Spiel läuft nach 15 s noch (' + S.events.slice(-6).join(' ') + ')');
        const banner = document.getElementById('finalBanner');
        if (banner) S.lastChange = now;
        if (heldLeft !== null) S.heldSince ||= now; else S.heldSince = 0;
        const blocked = isPaused || (S.heldSince && now - S.heldSince < 5000) || !!S.hostPausedAt || S.qrAt;   // a Meldung may hold for a moment, not for good
        if (blocked) S.lastChange = now;
        if (gameRunning && !blocked && now - S.lastChange > 20000) { out.push('Spiel hängt: 20 s nichts passiert (Bilder ' + drawn.size + '/' + theme().symbols.length + ', ' + S.events.slice(-6).join(' ') + ')'); S.lastChange = now; }
        return { running: gameRunning, out, bingo: !!bingoWinner, ended: !gameRunning };
      });
      r.out.forEach(m => bad('Spiel ' + (g + 1) + ': ' + m));
      if (!r.running) { over = true; ends++; if (r.bingo) bingos++; }
      if (r.out.length) { await p.evaluate(() => { stopGame(); endByBingo(); }); over = true; }
    }
    if (!over) bad('Spiel ' + (g + 1) + ': nach 20 min nicht zu Ende ' + await p.evaluate(() => JSON.stringify({ drawn: drawn.size, isPaused, pauseKind, heldLeft, nextAt, frozenMs, nextUp: !!nextUp, banner: !!document.getElementById('finalBanner'), ev: SIM.events.slice(-8), host: SIM.hostPausedAt, qr: SIM.qrAt })));
    await p.clock.runFor(12000);   // finale, ranking
    games++;
  }
  errs.forEach(e => bad('Fehler auf der Seite: ' + e));
  console.log(`Spiele: ${games} · zu Ende: ${ends} · davon mit Bingo: ${bingos}`);
  console.log(broken.length ? '\nREGELN VERLETZT:\n- ' + broken.join('\n- ') : '\nSpielablauf ok: jedes Spiel endete, Bingo beendet immer, nie hängen geblieben.');
  await b.close(); web.close(); process.exit(broken.length ? 1 : 0);
})();
