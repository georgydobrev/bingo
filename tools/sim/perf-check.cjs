// Performance on a weak TV. The WHOLE browser gets only a fraction of one CPU core (Linux cgroup,
// like the small chip of a TV): main thread, audio thread, compositor and picture decoding all
// slow down, so real music drop-outs and stuttering animations show up. A real game runs with
// its own timers and music, 12 players tap on their phones (scoreboard, blips), pictures change.
// Measured:
//  - music drop-outs: the audio thread could not deliver in time (AudioContext.playbackStats)
//  - late sound effects: how late timers fire (3-2-1, reveal and fanfares come from timers)
//  - stuttering animations: frame gaps, dropped frames and main-thread blocks around each picture
//    change, and how often the page is laid out again (counted by the browser, independent of speed)
//  - next picture not ready in time, memory growth
// Without cgroups (not Linux / no rights) it falls back to slowing the main thread only
// (Chrome DevTools), then music drop-outs cannot be measured and are reported as such.
// Exit code 1 if a limit is exceeded.
// Run: node tools/sim/perf-check.cjs [cores=0.35] [pictures=14]    (BINGO_ROOT=<dir>: test another checkout)
const fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process');
const CORES = +(process.argv[2] || 0.35), N = +(process.argv[3] || 14);
const CG = '/sys/fs/cgroup/cpu/bingo-tv';
if (!process.env.BINGO_IN_CGROUP) {            // re-run this script inside a CPU-limited cgroup
  let ok = false;
  try {
    fs.mkdirSync(CG, { recursive: true });
    fs.writeFileSync(CG + '/cpu.cfs_period_us', '100000');
    fs.writeFileSync(CG + '/cpu.cfs_quota_us', String(Math.round(CORES * 100000)));
    ok = true;
  } catch (e) {}
  if (ok) {
    const r = spawnSync('sh', ['-c', 'echo $$ > ' + CG + '/cgroup.procs && exec "$0" "$@"', process.execPath, __filename, ...process.argv.slice(2)],
      { stdio: 'inherit', env: { ...process.env, BINGO_IN_CGROUP: '1' } });
    process.exit(r.status === null ? 1 : r.status);
  }
}
const limited = !!process.env.BINGO_IN_CGROUP;
// music drop-outs: the live version before the 100 ms audio buffer had 50 at 0.35 cores, now 0;
// layouts: the width-animated countdown bar caused 535 per picture change, now about 26
// tap wave: flashing rows (background animation), 80 blinking cells and re-building the list per tap
// cost 305 ms per wave of 12 phones, now about 27
const LIMIT = { underruns: 0, timerLateMs: 250, frameGapMs: 200, droppedPct: 8, layoutsPerSwap: 80, waveMs: 80, blockMs: 150, notReady: 1, heapGrowMB: 40, musicWaits: 0, musicLagMs: 400 };
const serve = require('./serve.cjs'), { chromium } = serve.playwright();
(async () => {
  const web = await serve();
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'] });
  const p = await b.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 });   // as TV browsers report it: 960×540 CSS pixels on a 1920×1080 panel
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('https://main.realtime.ably.net/sse**', r => r.fulfill({ status: 200, contentType: 'text/event-stream', body: '' }));
  await p.addInitScript(() => localStorage.setItem('bingoMusic', 'on'));
  await p.goto(web.url + (process.env.PERF_MUSIK ? '?musik=' + process.env.PERF_MUSIK : '')); await p.waitForTimeout(limited ? 6000 : 2000);
  const cdp = await p.context().newCDPSession(p);
  if (!limited) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  // layout passes counted by the browser itself: independent of how fast this machine is
  await cdp.send('Performance.enable');
  await p.exposeFunction('perfLayouts', async () => { const m = (await cdp.send('Performance.getMetrics')).metrics; const v = n => m.find(x => x.name === n).value; return [v('LayoutCount'), v('RecalcStyleDuration'), v('LayoutDuration')]; });
  const OFF = (process.env.PERF_OFF || '').split(',');   // diagnosis: switch parts off (voice, reveal, blip, gif, shadow, anim, callouts)
  if (OFF.includes('anim')) await p.emulateMedia({ reducedMotion: 'reduce' });
  const r = await p.evaluate(async ([N, OFF]) => {
    if (OFF.includes('voice')) window.speak = () => {};
    if (OFF.includes('shadow')) document.head.insertAdjacentHTML('beforeend', '<style>#symbol img { filter: none !important; }</style>');
    if (OFF.includes('reveal')) Music.reveal = () => {};
    if (OFF.includes('blip')) Music.blip = () => {};
    if (OFF.includes('callouts')) Callouts.say = () => false;
    if (OFF.includes('gif')) Object.values(THEMES).forEach(t => t.symbols.forEach(s => s.animation = false));
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    window.tellPhone = () => {}; window.connectRoom = () => {};
    startGame(false); document.getElementById('rulesOverlay').hidden = true;
    // jump to the middle of a game: 30 pictures already in the history (the picture-change lag
    // on TVs came mid-game, when re-fitting the full history bar got expensive)
    clearTimeout(drawTimer);
    for (let i = 0; i < 30 && symbols.length > N + 2; i++) { const sym = symbols.splice(0, 1)[0]; showOnTv(sym.emoji); updateAnnouncedSymbols(sym.emoji); }
    if (typeof drawNext === 'function') drawNext();
    scheduleDraw(randomDelay());
    const ctx = audioCtx();
    // music loaded and playing before measuring
    for (let i = 0; i < 60 && !(ctx.state === 'running' && ctx.currentTime > 2); i++) await sleep(500);
    const stats = () => ctx.playbackStats ? ctx.playbackStats.toJSON() : null;
    // the music itself plays in the TV's media player (<audio>): it must never wait for data and
    // its clock must keep pace with the wall clock (a starving media player falls behind)
    const me = Music.element;
    for (let i = 0; i < 60 && me && !(me.currentTime > 2 && !me.paused); i++) await sleep(500);
    let musicWaits = 0, played = 0, lastPos = me ? me.currentTime : 0, wall0 = performance.now();
    if (me) { me.addEventListener('waiting', () => musicWaits++);}
    const track = () => { if (!me) return; const c = me.currentTime; played += c >= lastPos ? c - lastPos : c + me.duration - lastPos; lastPos = c; };
    // 12 phones: they tap the pictures on their cards a few seconds after they appear
    const all = theme().symbols.map(s => s.emoji);
    const phones = Array.from({ length: 12 }, (_, k) => { const cells = all.slice().sort(() => Math.random() - .5).slice(0, 16); return { id: ('perf' + k).padEnd(10, 'x'), name: 'Spieler ' + (k + 1), cells, on: Array(16).fill(0), seq: 1 }; });
    phones.forEach(ph => playerState({ id: ph.id, name: ph.name, cells: ph.cells, on: ph.on.join(''), seq: ph.seq }));
    // probes
    let late = 0, lastTick = performance.now(), lastUnder = null; const drops = [];
    const probe = setInterval(() => { const t = performance.now(); late = Math.max(late, t - lastTick - 50); lastTick = t;
      track(); const st = stats(); if (st) { if (lastUnder !== null && st.underrunEvents > lastUnder) drops.push(t); lastUnder = st.underrunEvents; } }, 50);
    const loafs = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => loafs.push({ at: e.startTime, block: e.blockingDuration,
      forced: (e.scripts || []).reduce((a, x) => a + (x.forcedStyleAndLayoutDuration || 0), 0) }))).observe({ type: 'long-animation-frame' }); } catch (e) {}
    const frames = []; let last = performance.now(), run = true;
    const frame = t => { frames.push({ at: t, ms: t - last }); last = t; if (run) requestAnimationFrame(frame); }; requestAnimationFrame(frame);
    const swaps = []; let notReady = 0, seen = drawn.size;
    gc && gc(); const heap0 = performance.memory ? performance.memory.usedJSHeapSize : 0;
    const s0 = stats(); late = 0; const lay0 = await perfLayouts(); track(); played = 0; wall0 = performance.now(); const ctx0 = ctx.currentTime;
    const t0 = performance.now();
    while (swaps.length < N && gameRunning && performance.now() - t0 < N * 20000) {
      const pic = typeof nextUp !== 'undefined' && nextUp && nextUp.picture;
      await sleep(100);
      if (drawn.size !== seen) {                              // a picture change happened (the game's own timer)
        seen = drawn.size; swaps.push(performance.now());
        if (pic && pic.tagName === 'IMG' && !pic.failed && !(pic.complete && pic.naturalWidth)) notReady++;
        phones.forEach(ph => { const i = ph.cells.indexOf(shownNow); if (i >= 0) setTimeout(() => { ph.on[i] = 1; playerState({ id: ph.id, name: ph.name, cells: ph.cells, on: ph.on.join(''), seq: ++ph.seq }); }, 600 + Math.random() * 4000); });   // the quick ones get a Blitz (row flashes)
      }
    }
    // tap waves: all 12 phones tap within 0.4 s, right after a picture (Blitz: rows flash, scores
    // zoom, rows overtake). Style + layout work of the TV per wave: the player list made TVs stutter.
    clearTimeout(drawTimer); nextAt = 0;
    const w0 = await perfLayouts(); const WAVES = 10;
    for (let k = 0; k < WAVES && symbols.length; k++) {
      const e = symbols.splice(0, 1)[0].emoji; showOnTv(e);
      for (const ph of phones) { const i = ph.cells.indexOf(e); const j = i >= 0 ? i : ph.on.indexOf(0); if (j >= 0) { ph.on[j] = 1; playerState({ id: ph.id, name: ph.name, cells: ph.cells, on: ph.on.join(''), seq: ++ph.seq }); } await sleep(35); }
      await sleep(1600);
    }
    const w1 = await perfLayouts();
    await sleep(2000); run = false; clearInterval(probe); track();
    const musicLagMs = Math.round(performance.now() - wall0 - (me ? played : ctx.currentTime - ctx0) * 1000);
    const s1 = stats(); const lay1 = await perfLayouts();
    gc && gc(); const heap1 = performance.memory ? performance.memory.usedJSHeapSize : 0;
    const near = f => swaps.some(s => f.at >= s - 300 && f.at <= s + 2200);   // the fly animation and the new picture bouncing in
    const fs = frames.slice(5).filter(near);
    return {
      swaps: swaps.length, music: me ? (me.paused ? 'pausiert' : 'läuft (Mediaplayer)') : ctx.state, musicSec: Math.round(me ? played : ctx.currentTime),
      musicWaits: me ? musicWaits : null, musicLagMs,
      underruns: s0 && s1 ? s1.underrunEvents - s0.underrunEvents : null,
      underrunMs: s0 && s1 ? Math.round((s1.underrunDuration - s0.underrunDuration) * 1000) : null,
      timerLateMs: Math.round(late),
      frameGapMs: Math.round(Math.max(0, ...fs.map(f => f.ms))),
      layoutsPerSwap: swaps.length ? Math.round((lay1[0] - lay0[0]) / swaps.length * 10) / 10 : 0,
      waveMs: Math.round(((w1[1] - w0[1]) + (w1[2] - w0[2])) * 1000 / 10),
      blockMs: Math.round(Math.max(0, ...loafs.filter(near).map(x => x.block))),
      droppedPct: fs.length ? Math.round(fs.filter(f => f.ms > 50).length / fs.length * 100) : 0,
      notReady,
      dropsAt: drops.map(d => { const s = swaps.filter(x => x <= d + 300).pop(); return s === undefined ? 'vor 1. Bild' : '+' + ((d - s) / 1000).toFixed(1) + ' s'; }),
      heapGrowMB: Math.round((heap1 - heap0) / 1048576 * 10) / 10,
    };
  }, [N, OFF]);
  const names = {
    underruns: 'Musikaussetzer (Web Audio)', musicWaits: 'Musik wartet auf Daten (Mediaplayer)', musicLagMs: 'Musik hinkt der Uhr hinterher (ms)', timerLateMs: 'Effekte zu spät (ms)', frameGapMs: 'längster Ruckler beim Bildwechsel (ms)',
    droppedPct: 'ruckelnde Bilder beim Bildwechsel (%)', layoutsPerSwap: 'Layout-Durchgänge pro Bildwechsel', waveMs: 'Spielerliste: Rechenzeit pro Tipp-Welle von 12 Handys (ms)', blockMs: 'Hauptprozess blockiert beim Bildwechsel (ms)', notReady: 'nächstes Bild nicht rechtzeitig geladen', heapGrowMB: 'Speicherzuwachs (MB)' };
  console.log(limited ? `Ganzer Browser auf ${CORES} Prozessorkern begrenzt (wie ein schwacher Fernseher), 960×540 bei 2× Pixeldichte wie ein Fernseher-Browser, 12 Spieler, Spielmitte (30 Bilder im Verlauf)`
                      : 'Keine Prozessor-Begrenzung möglich: nur der Hauptprozess 6× gebremst, Musikaussetzer nicht messbar');
  console.log(`${r.swaps} Bildwechsel, Musik ${r.music} (${r.musicSec} s gespielt)` + (r.underrunMs ? `, Aussetzer zusammen ${r.underrunMs} ms` : ''));
  if (r.dropsAt.length) console.log('Aussetzer, gemessen ab dem letzten Bildwechsel: ' + r.dropsAt.join(', '));
  const broken = [];
  for (const k of Object.keys(LIMIT)) {
    if (r[k] === null || (k === 'underruns' && !limited)) { console.log(`  —      ${names[k]}: nicht messbar`); continue; }
    const ok = r[k] <= LIMIT[k]; if (!ok) broken.push(`${names[k]}: ${r[k]} > ${LIMIT[k]}`);
    console.log(`  ${ok ? 'ok    ' : 'FEHLER'} ${names[k]}: ${r[k]} (Grenze ${LIMIT[k]})`);
  }
  if (!/running|läuft/.test(r.music)) broken.push('Musik lief nicht');
  if (r.swaps < N) broken.push(`nur ${r.swaps} von ${N} Bildwechseln`);
  errs.forEach(e => broken.push('Fehler auf der Seite: ' + e));
  console.log(broken.length ? '\nLEISTUNG ZU SCHWACH:\n- ' + broken.join('\n- ') : '\nLeistung ok.');
  await b.close(); web.close(); process.exit(broken.length ? 1 : 0);
})();
