// The game's music: own composition, 80s robot synth, 132 BPM, 14 parts (~2.7 min): intro,
// groove (with pluck answers), melody, build-up (accelerating snare roll), drop (crash, choir,
// brass), breakdown (half-time, bells, strings, pluck arpeggio), chase (running 16ths), robot
// break, dramatic part (Am G F E), second build-up, finale a whole tone higher, a hymn as the
// big release (F G Em Am, supersaw + brass + strings), then a wind-down and lead-in back to the intro. Reverse swells and crashes mark the changes.
// Stereo, many synth layers: detuned saw pads, string ensemble, supersaw lead, brass stabs, bells,
// plucks, a second sequencer line, sub bass, sparkle arpeggio, ping-pong echo.
// 80s video game layers on top: FM electric piano and FM slap bass, a second lead voice in thirds,
// fast chip arpeggios, claps, shaker and tom fills through a big reverb, orchestra hits and a
// "coin" sound where a new part starts.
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
    const PROG = { p1: ['Am', 'F', 'C', 'G'], p2: ['Dm', 'Am', 'Em', 'Am'], p3: ['Am', 'G', 'F', 'E'], p4: ['F', 'G', 'Em', 'Am'] };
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
             [79, 74, 71, 67, 71, 74, 79, 83, 81, 79, 77, 74, 71, 74, 77, 79]],
        m4: [[72, _, _, 69, 72, _, 77, _, 76, _, 74, _, 72, _, _, _],                // hymn: long, singing
             [74, _, _, 71, 74, _, 79, _, 77, _, 76, _, 74, _, _, _],
             [71, _, _, 67, 71, _, 76, _, 74, _, 72, _, 71, _, 67, _],
             [69, _, 72, _, 76, _, 81, _, 79, _, 76, _, 72, _, _, _]] };
    const SONG = [
        { bars: 4, prog: 'p1', kick: 1, bass: 1, open: 1, riser: 1, pad: 1, swell: 1, chip: 1, shaker: 1 },                // intro
        { bars: 8, prog: 'p1', kick: 1, hat: 1, snare: 1, bass: 1, arp: 1, toms: 1, pad: 1, seq: 1, pluck: 1, crash: 1, ep: 1, clap: 1, shaker: 1, slap: 1, coin: 1, fill: 1 }, // groove
        { bars: 8, prog: 'p1', kick: 1, hat: 1, snare: 1, bass: 1, arp: 1, lead: 'm1', pad: 1, saw: 1, ep: 1, clap: 1, shaker: 1, slap: 1, harm: 1, fill: 1 }, // melody
        { bars: 4, prog: 'p2', kick: 1, bass: 1, open: 1, roll: 1, steps: 1, riser: 1, pad: 2, strings: 1, swell: 1, chip: 1 }, // build-up
        { bars: 8, prog: 'p2', kick: 1, hat: 1, snare: 1, bass: 2, choir: 2, impact: 1, crash: 1, steps: 1, brass: 1, seq: 1, hit: 1, clap: 1, shaker: 1, slap: 1, chip: 2, fill: 1 }, // drop
        { bars: 8, prog: 'p4', half: 1, bass: 1, bell: 'm4', strings: 1, pluck: 2, pad: 1, swell: 1, ep: 2, coin: 1 },   // breakdown
        { bars: 8, prog: 'p1', kick: 1, hat: 2, snare: 1, bass: 2, lead: 'm3', toms: 1, pad: 1, brass: 2, crash: 1, chip: 2, clap: 1, shaker: 1, slap: 1, coin: 1, fill: 1 }, // chase
        { bars: 4, prog: 'p2', choir: 1, arp: 2, riser: 1, kroll: 1, pad: 2, bell: 'm2', chip: 1 },              // robot break
        { bars: 8, prog: 'p3', kick: 1, hat: 1, snare: 1, bass: 1, arp: 2, lead: 'm2', steps: 1, pad: 2, saw: 1, strings: 1, impact: 1, harm: 1, clap: 1, shaker: 1, ep: 1, hit: 1, fill: 1 }, // dramatic
        { bars: 4, prog: 'p3', kick: 1, hat: 2, bass: 2, roll: 1, riser: 1, toms: 1, seq: 1, swell: 1, chip: 2, shaker: 1 }, // second build-up
        { bars: 8, prog: 'p1', kick: 1, hat: 2, snare: 1, bass: 2, arp: 2, lead: 'm1', up: 12, dbl: 1, key: 2, impact: 1, crash: 1, toms: 1,
          pad: 2, saw: 1, brass: 1, seq: 1, sparkle: 1, harm: 1, ep: 1, clap: 1, shaker: 1, slap: 1, hit: 1, coin: 1, fill: 1 },                                              // finale, +1 tone
        { bars: 8, prog: 'p4', kick: 1, hat: 1, snare: 1, bass: 1, lead: 'm4', saw: 1, dbl: 1, key: 2, crash: 1, impact: 1,
          strings: 1, brass: 2, pluck: 2, pad: 2, sparkle: 1, harm: 1, ep: 1, clap: 1, shaker: 1, chip: 2, hit: 1 },                                         // hymn: the big release
        // the way back to the start: first calm, with the main melody on bells, back in the home key,
        { bars: 4, prog: 'p1', half: 1, bass: 1, bell: 'm1', strings: 1, pad: 1, ep: 2, crash: 1 },      // wind-down
        // then the beat picks up again while the bass closes (the intro opens it), and the last chord
        // (E) swells into the intro's first chord (A minor)
        { bars: 4, prog: 'p3', kick: 1, bass: 1, close: 1, pad: 1, chip: 1, shaker: 1, swell: 1 }        // lead-in
    ];
    const TOTAL = SONG.reduce((a, x) => a + x.bars, 0);
    const LOOP_START = 0;                    // the whole track repeats: its end leads into the intro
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
        // the song, then the first bars of the intro again: the file goes on past the loop end,
        // so the loop point stays seamless even if a decoder shifts the audio a little
        const PLAN = SONG.concat([Object.assign({}, SONG[0], { bars: 2, riser: 0, swell: 0 })]);
        const BARS = PLAN.reduce((a, x) => a + x.bars, 0);
        const len = Math.ceil(BARS * 16 * STEP * RATE);
        const ctx = new OAC(2, len, RATE);
        const master = ctx.createGain(); master.connect(ctx.destination);
        const pump = ctx.createGain(); pump.connect(master);                 // ducks on every kick
        const panTo = v => { const p = ctx.createStereoPanner(); p.pan.value = v; p.connect(pump); return p; };
        const L = panTo(-.55), R = panTo(.55), LL = panTo(-.85), RR = panTo(.85);
        // ping-pong echo: left after 3 steps, right after 6
        const fx = ctx.createGain(); fx.gain.value = .3;
        const dL = ctx.createDelay(1), dR = ctx.createDelay(1), fb = ctx.createGain();
        dL.delayTime.value = STEP * 3; dR.delayTime.value = STEP * 3; fb.gain.value = .38;
        fx.connect(dL); dL.connect(LL); dL.connect(dR); dR.connect(RR); dR.connect(fb); fb.connect(dL);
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
        // warm pad: two detuned saws per note, filter opens over the bar, left / right
        const pad = (chord, t, dur, bright) => {
            [[-10, LL], [10, RR]].forEach(([det, side]) => {          // one detuned voice per side: wide
                const lp = ctx.createBiquadFilter(), g = ctx.createGain();
                lp.type = 'lowpass'; lp.Q.value = 2;
                lp.frequency.setValueAtTime(bright ? 900 : 500, t); lp.frequency.linearRampToValueAtTime(bright ? 3200 : 1600, t + dur * .7);
                g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.07, t + .35);
                g.gain.setValueAtTime(.07, t + dur - .25); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
                lp.connect(g); g.connect(side);
                chord.forEach(n => { const o = osc('sawtooth', hz(n), t); o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + dur + .05); });
            });
        };
        // brass stab: saw chord with a fast closing filter
        const brass = (chord, t) => {
            const lp = ctx.createBiquadFilter(), g = env(t, STEP * 1.6, .09, .006);
            lp.type = 'lowpass'; lp.Q.value = 4; lp.frequency.setValueAtTime(3800, t); lp.frequency.exponentialRampToValueAtTime(500, t + STEP * 1.4);
            chord.forEach(n => [-6, 6].forEach(det => { const o = osc('sawtooth', hz(n + 12), t); o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + STEP * 1.7); }));
            lp.connect(g); g.connect(pump); g.connect(fx);
        };
        // supersaw layer for the lead: 3 detuned saws, wide (left + right + echo)
        const supersaw = (f, t, dur) => {
            [[-16, LL], [0, pump], [16, RR]].forEach(([det, side]) => {
                const lp = ctx.createBiquadFilter(), g = env(t, dur, .04, .01);
                lp.type = 'lowpass'; lp.frequency.value = 4200;
                const o = osc('sawtooth', f, t); o.detune.value = det;
                o.connect(lp); lp.connect(g); g.connect(side); g.connect(fx); o.start(t); o.stop(t + dur + .02);
            });
        };
        // second sequencer line: pulse with resonant filter, answering left / right
        const seqNote = (f, t, side) => {
            const o = osc(pulse12, f, t), lp = ctx.createBiquadFilter(), g = env(t, STEP * .7, .07);
            lp.type = 'lowpass'; lp.Q.value = 9; lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(700, t + STEP * .6);
            o.connect(lp); lp.connect(g); g.connect(side); o.start(t); o.stop(t + STEP);
        };
        // crash cymbal: two noise sources (left / right), high-passed, long soft decay
        const crash = (t, vol = .14) => {
            [LL, RR].forEach(side => {
                const n = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = env(t, 1.9, vol, .003);
                n.buffer = noiseBuf; hp.type = 'highpass'; hp.frequency.value = 5200;
                n.connect(hp); hp.connect(g); g.connect(side); n.start(t, Math.random() * .3); n.stop(t + 1.95);
            });
        };
        // pluck: saw + pulse, the filter closes fast, with echo
        const pluck = (f, t, side, vol = .08) => {
            const lp = ctx.createBiquadFilter(), g = env(t, .32, vol, .003);
            lp.type = 'lowpass'; lp.Q.value = 3; lp.frequency.setValueAtTime(5200, t); lp.frequency.exponentialRampToValueAtTime(260, t + .28);
            [['sawtooth', 0], [pulse25, 7]].forEach(([w, det]) => { const o = osc(w, f, t); o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + .34); });
            lp.connect(g); g.connect(side); g.connect(fx);
        };
        // bell: sine + inharmonic partials, long ring
        const bell = (f, t, side) => {
            [[1, .07, 1.6], [2.76, .03, .9], [5.4, .015, .5]].forEach(([m, v, d]) => tone('sine', f * m, t, d, v, side));
            const g = env(t, 1.2, .025); const o = osc('sine', f, t); o.connect(g); g.connect(fx); o.start(t); o.stop(t + 1.25);
        };
        // string ensemble: many detuned saws, slow attack, soft top, wide
        const strings = (chord, t, dur) => {
            [[-14, LL], [-5, L], [5, R], [14, RR]].forEach(([det, side]) => {
                const lp = ctx.createBiquadFilter(), g = ctx.createGain();
                lp.type = 'lowpass'; lp.frequency.value = 2400; lp.Q.value = .7;
                g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.03, t + .6);
                g.gain.setValueAtTime(.03, t + dur - .3); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
                lp.connect(g); g.connect(side);
                chord.forEach(n => { const o = osc('sawtooth', hz(n + 12), t); o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + dur + .05); });
            });
        };
        // accelerating snare roll over `dur` (quarters -> 8ths -> 16ths -> 32nds), getting louder
        const roll = (t0, dur) => {
            let t = t0;
            while (t < t0 + dur - .01) {
                const p = (t - t0) / dur, gap = p < .25 ? STEP * 4 : p < .5 ? STEP * 2 : p < .8 ? STEP : STEP / 2;
                const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = env(t, .1, .06 + .2 * p, .002);
                n.buffer = noiseBuf; bp.type = 'bandpass'; bp.frequency.value = 1800 + 1400 * p; bp.Q.value = .9;
                n.connect(bp); bp.connect(g); g.connect(pump); n.start(t, Math.random() * .5); n.stop(t + .11);
                tone('triangle', 180 + 120 * p, t, .06, .15 + .2 * p, pump, 120);
                t += gap;
            }
        };
        // reverse swell: a chord that grows from nothing and stops dead on the next downbeat
        const swell = (chord, t, dur) => {
            const lp = ctx.createBiquadFilter(), g = ctx.createGain();
            lp.type = 'lowpass'; lp.frequency.setValueAtTime(400, t); lp.frequency.exponentialRampToValueAtTime(5000, t + dur);
            g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16, t + dur - .01); g.gain.linearRampToValueAtTime(0, t + dur);
            lp.connect(g); g.connect(LL); g.connect(RR);
            chord.forEach(n => [-12, 12].forEach(det => { const o = osc('sawtooth', hz(n), t); o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + dur); }));
        };
        // ---- 80s video game layers ----
        // big reverb: a room made of decaying noise
        const verb = ctx.createConvolver(), ir = ctx.createBuffer(2, RATE * 1.6, RATE);
        for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
        verb.buffer = ir;
        const wet = ctx.createGain(); wet.gain.value = .35; verb.connect(wet); wet.connect(pump);
        // FM voice (as in the 80s FM synthesizers): one sine bends the pitch of another
        const fm = (f, t, dur, vol, ratio, index, outs, attack = .004) => {
            const car = osc('sine', f, t), mod = osc('sine', f * ratio, t), depth = ctx.createGain(), g = env(t, dur, vol, attack);
            depth.gain.setValueAtTime(f * index, t); depth.gain.exponentialRampToValueAtTime(f * index * .08 + 1, t + dur);
            mod.connect(depth); depth.connect(car.frequency); car.connect(g); outs.forEach(x => g.connect(x));
            mod.start(t); car.start(t); mod.stop(t + dur + .02); car.stop(t + dur + .02);
        };
        // electric piano chord: warm body + a short glassy "tine"
        const epiano = (chord, t, dur) => chord.forEach((n, i) => {
            fm(hz(n + 12), t, dur, .05, 1, 1.4, [i % 2 ? L : R, verb]);
            fm(hz(n + 12), t, .09, .012, 14, 1, [i % 2 ? R : L]);
        });
        const slap = (f, t) => fm(f * 2, t, STEP * 1.3, .2, .5, 3.5, [pump], .002);
        // second singer: two scale steps below the melody (A minor; G sharp over the E chord)
        const SCALE = [0, 2, 3, 5, 7, 8, 10];
        const third = (n, name) => {
            const rel = ((n - 69) % 12 + 12) % 12;
            let i = SCALE.indexOf(rel === 11 ? 10 : rel);
            if (i < 0) return n - 3;
            const j = i - 2, down = SCALE[(j + 7) % 7] - (j < 0 ? 12 : 0);
            const m = n - rel + down;
            return name === 'E' && ((m - 69) % 12 + 12) % 12 === 10 ? m + 1 : m;
        };
        // singing square lead with vibrato
        const sing = (f, t, dur, vol, side) => {
            const o = osc(pulse25, f, t), lp = ctx.createBiquadFilter(), g = env(t, dur, vol, .012);
            const lfo = osc('sine', 6, t), amount = ctx.createGain();
            amount.gain.setValueAtTime(0, t); amount.gain.linearRampToValueAtTime(18, t + dur * .8);   // cents
            lfo.connect(amount); amount.connect(o.detune);
            lp.type = 'lowpass'; lp.frequency.value = 3600;
            o.connect(lp); lp.connect(g); g.connect(side); g.connect(verb);
            o.start(t); lfo.start(t); o.stop(t + dur + .02); lfo.stop(t + dur + .02);
        };
        // chip arpeggio: ONE voice jumping through the chord very fast, as old game consoles did
        const chip = (chord, t, dur, vol, side) => {
            const o = osc(pulse12, hz(chord[0] + 24), t), g = env(t, dur, vol);
            for (let i = 0, x = 0; x < dur; i++, x += STEP / 3) o.frequency.setValueAtTime(hz(chord[i % 3] + 24), t + x);
            o.connect(g); g.connect(side); g.connect(fx); o.start(t); o.stop(t + dur + .02);
        };
        const noiseHit = (t, dur, vol, type, freq, q, outs) => {
            const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = env(t, dur, vol, .002);
            n.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
            n.connect(f); f.connect(g); outs.forEach(x => g.connect(x)); n.start(t, Math.random() * .5); n.stop(t + dur + .01);
        };
        const clap = t => [0, .011, .022].forEach((d, i) => noiseHit(t + d, i === 2 ? .14 : .02, .13, 'bandpass', 1300, 1.1, [pump, verb]));
        const shaker = (t, accent) => noiseHit(t, .035, accent ? .026 : .013, 'highpass', 8000, .7, [accent ? R : L]);
        const tom = (f, t, side) => { tone('sine', f, t, .2, .32, side, f * .55); tone('sine', f, t, .2, .12, verb, f * .55); };
        // orchestra hit: the whole chord over three octaves plus a burst of noise
        const hit = (chord, t) => {
            const lp = ctx.createBiquadFilter(), g = env(t, .45, .07, .004);
            lp.type = 'lowpass'; lp.frequency.setValueAtTime(6000, t); lp.frequency.exponentialRampToValueAtTime(900, t + .4);
            chord.forEach(n => [0, 12, 24].forEach(up => { const o = osc('sawtooth', hz(n + up), t); o.detune.value = up - 12; o.connect(lp); o.start(t); o.stop(t + .47); }));
            lp.connect(g); g.connect(pump); g.connect(verb);
            noiseHit(t, .12, .1, 'bandpass', 900, .7, [pump, verb]);
        };
        // "coin": two quick high notes
        const coin = t => [[83, 0, .08], [88, .08, .4]].forEach(([n, d, len]) => { tone('p25', hz(n), t + d, len, .07, R); tone('p25', hz(n), t + d, len, .04, fx); });
        const SEQ = [0, 7, 12, 7, 15, 12, 7, 3];   // in semitones over the chord root
        let bar = 0;
        for (const sec of PLAN) {
            for (let barIn = 0; barIn < sec.bars; barIn++, bar++) {
                const key = sec.key || 0, name = PROG[sec.prog][barIn % 4], chord = CH[name].map(x => x + key), last = barIn === sec.bars - 1;
                for (let s = 0; s < 16; s++) {
                    const t = (bar * 16 + s) * STEP;
                    if (sec.impact && barIn === 0 && s === 0) impact(t);
                    if (sec.crash && barIn === 0 && s === 0) crash(t);
                    if (sec.crash && barIn === 4 && s === 0 && sec.bars === 8) crash(t, .08);
                    if (sec.kick && s % 4 === 0) kick(t);
                    if (sec.snare && (s === 4 || s === 12)) snare(t);
                    if (sec.half && s === 0) kick(t);                      // half-time: kick on 1, snare on 3
                    if (sec.half && s === 8) snare(t);
                    if (sec.half && s % 2 === 0 && barIn >= 4) hat(t);
                    if (sec.hat && s % 4 === 2) hat(t);
                    if (sec.hat === 2 && s % 4 === 0) hat(t);      // 8th hats: more drive
                    if (sec.bass) {
                        const part = (barIn * 16 + s) / (sec.bars * 16);
                        const cutoff = sec.open ? 300 + 1600 * part : sec.close ? 1700 - 1400 * part : 1700;
                        const bf = hz(chord[0] - 24 + (sec.bass === 2 ? BASS2 : BASS1)[s]);
                        bass(bf, t, cutoff, sec.bass === 2);
                        if (s % 4 === 0) tone('sine', hz(chord[0] - 24), t, STEP * 3.6, .22, pump);   // sub bass
                    }
                    if (sec.arp) {
                        const n = sec.arp === 2 ? chord[[0, 1, 2, 1][s % 4]] + 12 * ((s >> 3) & 1) : chord[s % 3];
                        const g = env(t, STEP * .6, .12); const o = osc('triangle', hz(n + 12), t);
                        o.connect(g); g.connect(s % 2 ? L : R); g.connect(fx); o.start(t); o.stop(t + STEP);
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
                    if (sec.pad && s === 0) pad(chord, t, STEP * 16, sec.pad === 2);
                    if (sec.brass === 1 && (s === 3 || s === 6 || s === 14)) brass(chord, t);
                    if (sec.brass === 2 && s % 8 === 6) brass(chord, t);
                    if (sec.seq && s % 2 === 1) seqNote(hz(chord[0] + 12 + SEQ[(s >> 1) % 8]), t, (s >> 1) % 2 ? L : R);
                    if (sec.sparkle && s % 2 === 0) tone('triangle', hz(chord[(s >> 1) % 3] + 36), t, STEP * .8, .05, (s >> 1) % 2 ? LL : RR);
                    if (sec.saw && n) supersaw(hz(n + key + (sec.up || 0)), t, STEP * 1.9);
                    if (sec.choir === 1 && s === 0) choir(chord, t, VOWELS[barIn % 4], STEP * 15);
                    if (sec.choir === 2 && s % 4 === 2) choir(chord.map(x => x + 12), t, VOWELS[(barIn + s) % 4], STEP * 1.4);
                    if (sec.riser && last && s === 0) riser(t, STEP * 16);
                    if (sec.roll && barIn === sec.bars - 2 && s === 0) roll(t, STEP * 32);
                    if (sec.swell && last && s === 8) swell(CH[PROG[sec.prog][(barIn + 1) % 4]].map(x => x + key), t, STEP * 8);
                    if (sec.strings && s === 0) strings(chord, t, STEP * 16);
                    if (sec.pluck === 1 && barIn >= 4 && [2, 7, 10, 15].includes(s)) pluck(hz(chord[s % 3] + 12), t, s % 2 ? LL : RR);
                    if (sec.pluck === 2 && s % 2 === 0) pluck(hz(chord[[0, 1, 2, 1, 2, 0, 1, 2][s >> 1]] + 12 + 12 * (s >> 3 & 1)), t, s % 4 ? L : R, .06);
                    const bn = sec.bell && LEAD[sec.bell][barIn % 4][s];
                    if (bn && (sec.half ? barIn >= 2 : true)) bell(hz(bn + key + 12), t, s % 8 < 4 ? L : R);
                    if (sec.toms && last && s >= 8 && s % 2 === 0) tone('p25', 330 - (s - 8) * 28, t, .22, .35, pump, 70);
                    if (sec.ep === 1 && (s === 2 || s === 7 || s === 10)) epiano(chord, t, STEP * 2.2);
                    if (sec.ep === 2 && (s === 0 || s === 10)) epiano(chord, t, STEP * 8);
                    if (sec.slap && (s === 2 || s === 7 || s === 10 || s === 15)) slap(hz(chord[0] - 24 + (s === 15 ? 7 : 0)), t);
                    if (sec.harm && n) sing(hz(third(n, name) + key + (sec.up || 0)), t, STEP * 1.9, .055, L);
                    if (sec.chip === 1 && s % 8 === 0) chip(chord, t, STEP * 6, .035, barIn % 2 ? L : R);
                    if (sec.chip === 2 && (s === 6 || s === 14)) chip(chord, t, STEP * 2, .045, s === 6 ? LL : RR);
                    if (sec.clap && (s === 4 || s === 12)) clap(t);
                    if (sec.shaker) shaker(t, s % 4 === 2);
                    if (sec.fill && barIn % 4 === 3 && !last && s >= 13) tom(260 - (s - 13) * 55, t, [L, pump, R][s - 13]);
                    if (sec.hit && barIn % 4 === 0 && s === 0) hit(chord, t);
                    if (sec.coin && barIn === 0 && s === 0) coin(t + STEP * 2);
                }
            }
        }
        return ctx.startRendering().then(buf => {
            // loud: normalise, then soft saturation (tanh: smooth, no crackle) lifts the quiet
            // parts against the kick peaks, then normalise again to full level
            const chs = [buf.getChannelData(0), buf.getChannelData(1)];
            const peakOf = () => { let p = 0; for (const d of chs) for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > p) p = v; } return p; };
            const drive = 2.6 / peakOf();
            for (const d of chs) for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * drive);
            const k = .95 / peakOf(); for (const d of chs) for (let i = 0; i < d.length; i++) d[i] *= k;
            return { rate: RATE, channels: chs, loopStart: LOOP_START, loopEnd: TOTAL * 16 * STEP };
        });
    }
    return render;
})();
