// One-time download of the English robot callouts (Line, Bingo, Pause, Game over, 3-2-1) from
// Gemini through the deployed /api/tts (style "robot"), then a light robot effect with ffmpeg.
// Writes audio/en/<name>.mp3. Existing files are kept (delete one to make it again).
//   node tools/make-callouts.mjs [--base https://bingo.dobriaci.com] [--voice Leda] [--force]
import { writeFileSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
const BASE = arg('base', 'https://bingo.dobriaci.com'), VOICE = arg('voice', 'Leda');
export const CALLOUTS = { line: 'Line!', bingo: 'Bingo!', pause: 'Pause.', 'game-over': 'Game over!', three: 'Three!', two: 'Two!', one: 'One!' };
const dir = join(root, 'audio', 'en');
mkdirSync(dir, { recursive: true });
// Robot kid from the Gemini speech (clear and friendly, still a machine):
//  1. pitch up by about 4 semitones (formants too): a child's voice
//  2. a flattened (monotone, buzzy) copy mixed in under the real voice: robot, words stay clear
//  3. a light ring modulation at 140 Hz (metallic shimmer) and one very short echo
//  4. presence boost for clarity, loudness evened out
const trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse';
const robot = `[0:a]${trim},aresample=44100,rubberband=pitch=1.26:transients=crisp,apad=pad_dur=0.12,asplit[a][b];` +
    `[b]afftfilt=real='hypot(re,im)':imag='0':win_size=1024:overlap=0.75[r];` +
    `[a][r]amix=inputs=2:weights='0.8 0.5':normalize=0,asplit[m1][m2];` +
    `[m1]aeval='val(0)*sin(2*PI*140*t)':c=same[ring];` +
    `[m2][ring]amix=inputs=2:weights='1 0.3':normalize=0,aecho=0.8:0.6:5:0.2,` +
    `highpass=f=150,equalizer=f=3000:t=q:w=1:g=3,loudnorm=I=-14:TP=-1.5[out]`;
const FORCE = process.argv.includes('--force');   // make all again (the TTS answers come from the CDN cache: no quota)
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
for (const [name, text] of Object.entries(CALLOUTS)) {
    const out = join(dir, name + '.mp3');
    if (existsSync(out) && !FORCE) { console.log('have ', name); continue; }
    let ok = false;
    for (let tries = 0; tries < 4 && !ok; tries++) {
        const r = await fetch(`${BASE}/api/tts?style=robot&voice=${VOICE}&text=${encodeURIComponent(text)}`).catch(e => ({ ok: false, status: 0, text: async () => e.message }));
        if (r.ok) {
            const wav = join(dir, '_tmp.wav');
            writeFileSync(wav, Buffer.from(await r.arrayBuffer()));
            execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-filter_complex', robot, '-map', '[out]', '-ac', '1', '-b:a', '64k', out]);
            unlinkSync(wav);
            console.log('ok   ', name, r.headers.get('x-tts-model') || '');
            ok = true;
        } else { console.log(`retry ${name}: ${r.status} ${(await r.text()).slice(0, 120)}`); await sleep(15000); }
    }
    if (!ok) failed++;
    await sleep(7000);   // stay below the per-minute limit
}
process.exit(failed ? 3 : 0);
