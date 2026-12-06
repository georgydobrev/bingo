// The game's music: own composition, 80s robot synth, 132 BPM, 8 parts (~1.5 min): intro,
// groove, melody, robot break (vowel choir, kick roll), drop, chase (running 16th melody),
// dramatic part (Am G F E), finale a whole tone higher. Build-ups are tonal (rising steps, risers).
// Not loaded by the game: tools/render-music.mjs runs this once in a browser (OfflineAudioContext)
// and writes music/robot.mp3, which the TV only plays (no synthesis on weak TV chips).
// Loop points (seconds) are written to music/robot.json. To change the music, edit this file and run
//   node tools/render-music.mjs
window.renderMusicTrack = (() => {
    const BPM = 132, STEP = 60 / BPM / 4, RATE = 44100;
    const hz = n => 440 * Math.pow(2, (n - 69) / 12);
    const _ = null;
    const CH = { Am: [57, 60, 64], F: [53, 57, 60], C: [48, 52, 55], G: [55, 59, 62],
                 Dm: [50, 53, 57], Em: [52, 55, 59], E: [52, 56, 59] };
    const PROG = { p1: ['Am', 'F', 'C', 'G'], p2: ['Dm', 'Am', 'Em', 'Am'], p3: ['Am', 'G', 'F', 'E'] };
    const BASS1 = [0, 0, 12, 0, 0, 12, 0, 7, 0, 0, 12, 0, 7, 12, 0, 5];
    const BASS2 = [0, 12, 0, 12, 0, 12, 7, 12, 0, 12, 0, 12, 3, 15, 5, 17];
    const LEAD = {
        m1: [[69, _, 72, _, 76, _, 74, 72, 69, _, _, 67, 69, _, 72, _],
             [65, _, 69, _, 72, _, 74, 72, 69, _, 65, _, 67, _, 69, _],
             [67, _, 72, _, 76, _, 79, _, 76, 74, 72, _, 74, _, 76, _],
             [74, _, 71, _, 67, _, 71, _, 74, _, 76, _, 74, 72, 71, _]],
        m2: [[76, _, _, 74, 76, _, 79, _, 76, _, 74, _, 72, _, _, _],
             [74, _, _, 72, 74, _, 79, _, 74, _, 71, _, 67, _, _, _],
             [72, _, _, 71, 72, _, 77, _, 72, _, 69, _, 65, _, _, _],
             [71, _, 68, _, 71, _, 74, _, 76, _, 74, _, 71, _, 68, _]],
        m3: [[81, 79, 76, 72, 76, 79, 81, 84, 81, 79, 76, 72, 69, 72, 76, 79],    // chase: running 16ths
             [77, 76, 72, 69, 72, 76, 77, 81, 77, 76, 72, 69, 65, 69, 72, 76],
             [79, 76, 72, 67, 72, 76, 79, 84, 79, 76, 72, 67, 64, 67, 72, 76],
             [79, 74, 71, 67, 71, 74, 79, 83, 81, 79, 77, 74, 71, 74, 77, 79]] };
    const SONG = [
        { bars: 4, prog: 'p1', kick: 1, bass: 1, open: 1, riser: 1 },                                  // intro
        { bars: 8, prog: 'p1', kick: 1, hat: 1, snare: 1, bass: 1, arp: 1, toms: 1 },                  // groove
        { bars: 8, prog: 'p1', kick: 1, hat: 1, snare: 1, bass: 1, arp: 1, lead: 'm1', riser: 1 },     // melody
        { bars: 4, prog: 'p2', choir: 1, arp: 2, riser: 1, kroll: 1 },                                 // robot break
        { bars: 8, prog: 'p2', kick: 1, hat: 1, snare: 1, bass: 2, choir: 2, impact: 1, steps: 1 },    // drop
        { bars: 8, prog: 'p1', kick: 1, hat: 2, snare: 1, bass: 2, lead: 'm3', toms: 1 },              // chase
        { bars: 8, prog: 'p3', kick: 1, hat: 1, snare: 1, bass: 1, arp: 2, lead: 'm2', riser: 1, steps: 1 }, // dramatic
        { bars: 8, prog: 'p1', kick: 1, hat: 2, snare: 1, bass: 2, arp: 2, lead: 'm1', up: 12, dbl: 1, key: 2, impact: 1, toms: 1 } // finale, +1 tone
    ];
    const TOTAL = SONG.reduce((a, x) => a + x.bars, 0);
    const LOOP_START = SONG[0].bars * 16 * STEP;                  // loop from the groove
    const VOWELS = [[800, 1200], [500, 900], [300, 2300], [350, 750]];
    function pulseWave(ctx, duty) {   // NES-like pulse wave
        const N = 40, re = new Float32Array(N), im = new Float32Array(N);
        for (let n = 1; n < N; n++) re[n] = 2 / (n * Math.PI) * Math.sin(n * Math.PI * duty);
        return ctx.createPeriodicWave(re, im);
    }
    function kit(ctx, dest) {         // instruments for a context, all ending in dest
        const pulse25 = pulseWave(ctx, .25), pulse12 = pulseWave(ctx, .125);
        const osc = (w, f, t) => { const o = ctx.createOscillator(); if (typeof w === 'string') o.type = w; else o.setPeriodicWave(w); o.frequency.setValueAtTime(f, t); return o; };
        const env = (t, dur, vol, a = .004) => { const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + dur); return g; };
        const tone = (w, f, t, dur, vol, to = dest, slideTo) => {
            const o = osc(w === 'p25' ? pulse25 : w === 'p12' ? pulse12 : w, f, t), g = env(t, dur, vol);
            if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
            o.connect(g); g.connect(to); o.start(t); o.stop(t + dur + .02);
        };
        return { osc, env, tone, pulse25, pulse12 };
    }
    // ---- render the track once ----
    function render() {
        const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        // the song, then the first bars of the groove again: the file goes on past the loop end,
        // so the loop point stays seamless even if a decoder shifts the audio a little
        const PLAN = SONG.concat([Object.assign({}, SONG[1], { bars: 2, toms: 0 })]);
        const BARS = PLAN.reduce((a, x) => a + x.bars, 0);
        const len = Math.ceil(BARS * 16 * STEP * RATE);
        const ctx = new OAC(1, len, RATE);
        const master = ctx.createGain(); master.connect(ctx.destination);
        const pump = ctx.createGain(); pump.connect(master);                 // ducks on every kick
        const fx = ctx.createGain(); fx.gain.value = .3;
        const delay = ctx.createDelay(1), fb = ctx.createGain();
        delay.delayTime.value = STEP * 3; fb.gain.value = .35;
        fx.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(pump);
        const { osc, env, tone, pulse25, pulse12 } = kit(ctx, pump);
        const noiseBuf = ctx.createBuffer(1, RATE, RATE), nd = noiseBuf.getChannelData(0);
        for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
        const hat = t => {        // soft "tss", band-passed, only on the off-beats
            const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = env(t, .05, .045, .002);
            n.buffer = noiseBuf; bp.type = 'bandpass'; bp.frequency.value = 7000; bp.Q.value = 1.2;
            n.connect(bp); bp.connect(g); g.connect(pump); n.start(t, Math.random() * .5); n.stop(t + .06);
        };
        const snare = t => {
            const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = env(t, .16, .22, .002);
            n.buffer = noiseBuf; bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = .8;
            n.connect(bp); bp.connect(g); g.connect(pump); n.start(t, Math.random() * .5); n.stop(t + .17);
            tone('triangle', 200, t, .09, .35, pump, 140);
        };
        const kick = t => {
            tone('sine', 160, t, .28, 1, master, 40);
            pump.gain.setValueAtTime(.35, t); pump.gain.linearRampToValueAtTime(1, t + STEP * 2.6);
        };
        const impact = t => { tone('sine', 110, t, 1.4, 1, master, 32); tone('p25', 220, t, .6, .25, pump, 55); };
        const bass = (f, t, cutoff, acid) => {
            const o = osc(pulse25, f, t);
            const lp = ctx.createBiquadFilter(), g = env(t, STEP * .92, .5);
            lp.type = 'lowpass'; lp.Q.value = acid ? 8 : 3;
            lp.frequency.setValueAtTime(cutoff * (acid ? 1.6 : 1), t); lp.frequency.exponentialRampToValueAtTime(180, t + STEP * .9);
            o.connect(lp); lp.connect(g); g.connect(pump); o.start(t); o.stop(t + STEP);
        };
        const choir = (chord, t, vowel, dur) => {      // robot singing: saws through vowel formants
            const g = env(t, dur, .22, Math.min(.08, dur / 4)), bps = vowel.map(fq => {
                const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = 6; bp.connect(g); return bp; });
            chord.forEach(n => { const o = osc('sawtooth', hz(n), t); bps.forEach(bp => o.connect(bp)); o.start(t); o.stop(t + dur + .05); });
            g.connect(pump);
        };
        const riser = (t, dur) => {                    // tonal build-up, no noise
            const o = osc('sawtooth', 110, t), lp = ctx.createBiquadFilter(), g = ctx.createGain();
            o.frequency.exponentialRampToValueAtTime(880, t + dur);
            lp.type = 'lowpass'; lp.Q.value = 6; lp.frequency.setValueAtTime(300, t); lp.frequency.exponentialRampToValueAtTime(6000, t + dur);
            g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.18, t + dur * .95); g.gain.linearRampToValueAtTime(0, t + dur);
            o.connect(lp); lp.connect(g); g.connect(pump); o.start(t); o.stop(t + dur);
        };
        let bar = 0;
        for (const sec of PLAN) {
            for (let barIn = 0; barIn < sec.bars; barIn++, bar++) {
                const key = sec.key || 0, chord = CH[PROG[sec.prog][barIn % 4]].map(x => x + key), last = barIn === sec.bars - 1;
                for (let s = 0; s < 16; s++) {
                    const t = (bar * 16 + s) * STEP;
                    if (sec.impact && barIn === 0 && s === 0) impact(t);
                    if (sec.kick && s % 4 === 0) kick(t);
                    if (sec.snare && (s === 4 || s === 12)) snare(t);
                    if (sec.hat && s % 4 === 2) hat(t);
                    if (sec.hat === 2 && s % 4 === 0) hat(t);      // 8th hats: more drive
                    if (sec.bass) {
                        const cutoff = sec.open ? 300 + 1600 * ((barIn * 16 + s) / (sec.bars * 16)) : 1700;
                        bass(hz(chord[0] - 24 + (sec.bass === 2 ? BASS2 : BASS1)[s]), t, cutoff, sec.bass === 2);
                    }
                    if (sec.arp) {
                        const n = sec.arp === 2 ? chord[[0, 1, 2, 1][s % 4]] + 12 * ((s >> 3) & 1) : chord[s % 3];
                        const g = env(t, STEP * .6, .12); const o = osc('triangle', hz(n + 12), t);
                        o.connect(g); g.connect(pump); g.connect(fx); o.start(t); o.stop(t + STEP);
                    }
                    const n = sec.lead && LEAD[sec.lead][barIn % 4][s];
                    if (n) { const len = sec.lead === 'm3' ? STEP * .9 : STEP * 1.9, f = hz(n + key + (sec.up || 0));
                             const g = env(t, len, .14); const o = osc(pulse12, f, t);
                             o.connect(g); g.connect(pump); g.connect(fx); o.start(t); o.stop(t + len + .02);
                             if (sec.dbl) tone('p25', f / 2, t, len, .1, pump); }    // octave below: fuller
                    // kick roll into the drop: 8ths, then 16ths, getting louder
                    if (sec.kroll && last && (s < 8 ? s % 2 === 0 : true)) { tone('sine', 150, t, .12, .35 + s * .04, master, 45); }
                    // rising pulse steps (tonal build-up) in the last half bar of a part
                    if (sec.steps && last && s >= 8) tone('p25', hz(chord[0] + (s - 8) * 2 + 12), t, STEP * .8, .16, pump);
                    if (sec.choir === 1 && s === 0) choir(chord, t, VOWELS[barIn % 4], STEP * 15);
                    if (sec.choir === 2 && s % 4 === 2) choir(chord.map(x => x + 12), t, VOWELS[(barIn + s) % 4], STEP * 1.4);
                    if (sec.riser && last && s === 0) riser(t, STEP * 16);
                    if (sec.toms && last && s >= 8 && s % 2 === 0) tone('p25', 330 - (s - 8) * 28, t, .22, .35, pump, 70);
                }
            }
        }
        return ctx.startRendering().then(buf => {
            // loud: normalise, then soft saturation (tanh: smooth, no crackle) lifts the quiet
            // parts against the kick peaks, then normalise again to full level
            const d = buf.getChannelData(0), peakOf = () => { let p = 0; for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > p) p = v; } return p; };
            const drive = 2.6 / peakOf();
            for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * drive);
            const k = .95 / peakOf(); for (let i = 0; i < d.length; i++) d[i] *= k;
            return { rate: RATE, data: d, loopStart: LOOP_START, loopEnd: TOTAL * 16 * STEP };
        });
    }
    return render;
})();
