// Performance on a weak TV: the CPU is slowed down (Chrome DevTools throttling) and the real game
// runs 40 picture changes with music. Measures what makes picture and sound stutter:
// main-thread blocks around the change, frame gaps, history re-fitting, whether the next picture
// was decoded in time, memory growth and (if the browser reports it) audio drop-outs.
// Exit code 1 if a limit is exceeded. Run: node tools/sim/perf-check.cjs [slowdown=6] [pictures=40]
const serve = require('./serve.cjs'), { chromium } = serve.playwright();
const SLOW = +(process.argv[2] || 6), N = +(process.argv[3] || 40);
// limits, calibrated on the cloud container with slowdown 6 (well above the measured values,
// a real regression such as 20 layout passes per change or GIFs decoded at the change exceeds them)
const LIMIT = { blockMs: 450, frameGapMs: 700, fitMs: 60, notDecoded: 2, heapGrowMB: 40, audioDropEvents: 0 };
(async () => {
  const web = await serve();
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('https://main.realtime.ably.net/sse**', r => r.fulfill({ status: 200, contentType: 'text/event-stream', body: '' }));
  await p.addInitScript(() => localStorage.setItem('bingoMusic', 'on'));
  await p.goto(web.url); await p.waitForTimeout(1500);
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW });
  const r = await p.evaluate(async N => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    window.tellPhone = () => {};
    startGame(); await sleep(500); clearTimeout(drawTimer);
    const realSchedule = window.scheduleDraw; window.scheduleDraw = () => {};   // we change the pictures ourselves
    const longs = []; new PerformanceObserver(l => l.getEntries().forEach(e => longs.push({ at: e.startTime, ms: e.duration }))).observe({ type: 'longtask', buffered: true });
    const gaps = []; let last = performance.now(), run = true;
    const frame = t => { gaps.push({ at: t, ms: t - last }); last = t; if (run) requestAnimationFrame(frame); }; requestAnimationFrame(frame);
    const fits = []; const realFit = window.fitHistory; window.fitHistory = () => { const t = performance.now(); realFit(); fits.push(performance.now() - t); };
    const ctx = audioCtx(); const stats0 = ctx.playoutStats ? { ...ctx.playoutStats.toJSON() } : null;
    gc && gc(); const heap0 = performance.memory ? performance.memory.usedJSHeapSize : 0;
    const swaps = [], readyMs = []; let notDecoded = 0;
    for (let i = 0; i < N && nextUp; i++) {
      // the next picture must be ready within the game's shortest wait between pictures (MIN_DELAY_MS)
      const pic = nextUp.picture, t0 = performance.now(), ready = () => !pic || pic.tagName !== 'IMG' || pic.failed || (pic.complete && pic.naturalWidth);
      await sleep(2600); while (!ready() && performance.now() - t0 < MIN_DELAY_MS) await sleep(200);
      if (!ready()) notDecoded++; else if (pic && pic.tagName === 'IMG' && !pic.failed) readyMs.push(performance.now() - t0);
      const t = performance.now(); swaps.push(t); showNextSymbol();
    }
    await sleep(2500); run = false;
    gc && gc(); const heap1 = performance.memory ? performance.memory.usedJSHeapSize : 0;
    const near = x => swaps.some(s => x.at >= s - 100 && x.at <= s + 1800);
    const stats1 = ctx.playoutStats ? ctx.playoutStats.toJSON() : null;
    window.scheduleDraw = realSchedule;
    return {
      swaps: swaps.length, ctxState: ctx.state,
      blockMs: Math.round(Math.max(0, ...longs.filter(near).map(x => x.ms))),
      blocks: longs.filter(near).length,
      frameGapMs: Math.round(Math.max(0, ...gaps.slice(5).filter(near).map(x => x.ms))),
      fitMs: Math.round(Math.max(0, ...fits) * 10) / 10,
      notDecoded, slowestReadyS: readyMs.length ? Math.round(Math.max(...readyMs) / 100) / 10 : null,
      heapGrowMB: Math.round((heap1 - heap0) / 1048576 * 10) / 10,
      audioDropEvents: stats0 && stats1 ? stats1.fallbackFramesEvents - stats0.fallbackFramesEvents : null,
    };
  }, N);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const broken = [];
  const names = { blockMs: 'längste Blockade um den Bildwechsel (ms)', frameGapMs: 'längste Bildlücke (ms)', fitMs: 'Verlauf neu einpassen (ms)', notDecoded: 'nächstes Bild nach 6 s noch nicht fertig', heapGrowMB: 'Speicherzuwachs (MB)', audioDropEvents: 'Tonaussetzer' };
  console.log(`Prozessor ${SLOW}× gebremst, ${r.swaps} Bildwechsel, Musik ${r.ctxState}, nächstes Bild spätestens nach ${r.slowestReadyS} s fertig`);
  for (const k of Object.keys(LIMIT)) {
    if (r[k] === null) { console.log(`  ${names[k]}: vom Browser nicht gemeldet`); continue; }
    const ok = r[k] <= LIMIT[k]; if (!ok) broken.push(`${names[k]}: ${r[k]} > ${LIMIT[k]}`);
    console.log(`  ${ok ? 'ok    ' : 'FEHLER'} ${names[k]}: ${r[k]} (Grenze ${LIMIT[k]})`);
  }
  if (r.swaps < N) broken.push(`nur ${r.swaps} von ${N} Bildwechseln`);
  errs.forEach(e => broken.push('Fehler auf der Seite: ' + e));
  console.log(broken.length ? '\nLEISTUNG ZU SCHWACH:\n- ' + broken.join('\n- ') : '\nLeistung ok.');
  await b.close(); web.close(); process.exit(broken.length ? 1 : 0);
})();
