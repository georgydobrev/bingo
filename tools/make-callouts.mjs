// One-time download of the English robot callouts (Line, Bingo, Pause, Game over, 3-2-1) from
// Gemini through the deployed /api/tts (style "robot"), then a light robot effect with ffmpeg.
// Writes audio/en/<name>.mp3. Existing files are kept (delete one to make it again).
//   node tools/make-callouts.mjs [--base https://bingo.dobriaci.com] [--voice Puck]
import { writeFileSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
const BASE = arg('base', 'https://bingo.dobriaci.com'), VOICE = arg('voice', 'Puck');
export const CALLOUTS = { line: 'Line!', bingo: 'Bingo!', pause: 'Pause.', 'game-over': 'Game over!', three: 'Three!', two: 'Two!', one: 'One!' };
const dir = join(root, 'audio', 'en');
mkdirSync(dir, { recursive: true });
// trim silence, then mix in a "robotized" copy (phase removed: flat, metallic), loudness evened out
const trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse';
const robot = `[0:a]${trim},aresample=44100,asplit[a][b];[b]afftfilt=real='hypot(re,im)':imag='0':win_size=512:overlap=0.75[r];` +
    `[a][r]amix=inputs=2:weights='1 0.7':normalize=0,loudnorm=I=-14:TP=-1.5[out]`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
for (const [name, text] of Object.entries(CALLOUTS)) {
    const out = join(dir, name + '.mp3');
    if (existsSync(out)) { console.log('have ', name); continue; }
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
