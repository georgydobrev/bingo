// One-time download of the English robot-kid callouts (general game moments, see CALLOUTS) from
// Gemini through the deployed /api/tts (style "robot"), then a light robot effect with ffmpeg.
// Writes audio/en/<name>.mp3 + index.json. Existing files are kept; a changed text is made again.
//   node tools/make-callouts.mjs [--base https://bingo.dobriaci.com] [--voice Leda] [--force]
import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
const BASE = arg('base', 'https://bingo.dobriaci.com'), VOICE = arg('voice', 'Leda');
// Only general game moments, the same for every theme (no picture names). "Beep boop" is the
// robot's signature: at the start and at the end of a game. A list instead of a text would give
// several versions of one moment (<name>-2.mp3, ...; the TV picks one at random); index.json
// tells the TV which files exist.
export const CALLOUTS = {
    start: 'Beep boop! Let\'s play Bingo!',
    scan: 'Scan the Bingo card on your cellular device!',
    welcome: 'Welcome, new player!',
    three: 'Three!', two: 'Two!', one: 'One!',
    line: 'Line! Line! Looking fine!',   // short, rhymes, three beats: the room can shout it along
    'wrong-line': 'Oops! Wrong line. Try again!',
    'wrong-bingo': 'Nice try, human! But that was not a Bingo.',
    'too-late': 'Too late! Somebody was faster.',
    'one-away': 'Warning! Someone is one picture away from Bingo!',
    leader: 'We have a new leader!',
    pause: 'Pause was requested.',
    continues: 'The game continues in...',
    'last-chance': 'Last chance for Bingo!',
    bingo: 'Bingo! We have a winner!',
    'winner-is': 'And the winner is...',
    'game-over': 'Game over! Beep boop, thank you for playing!' };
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
const textsPath = join(dir, 'texts.json');
const made = existsSync(textsPath) ? JSON.parse(readFileSync(textsPath, 'utf8')) : {};
let failed = 0;
const jobs = [], index = {};
for (const [key, val] of Object.entries(CALLOUTS)) {
    const list = [].concat(val);
    index[key] = list.map((_, i) => i ? key + '-' + (i + 1) + '.mp3' : key + '.mp3');
    list.forEach((text, i) => jobs.push([index[key][i].replace('.mp3', ''), text]));
}
writeFileSync(join(dir, 'index.json'), JSON.stringify(index, null, 1) + '\n');
for (const [name, text] of jobs) {
    const out = join(dir, name + '.mp3');
    if (existsSync(out) && !FORCE && (made[name] || text) === text) { console.log('have ', name); continue; }
    let ok = false;
    for (let tries = 0; tries < 4 && !ok; tries++) {
        const r = await fetch(`${BASE}/api/tts?style=robot&voice=${VOICE}&text=${encodeURIComponent(text)}`).catch(e => ({ ok: false, status: 0, text: async () => e.message }));
        if (r.ok) {
            const wav = join(dir, '_tmp.wav');
            writeFileSync(wav, Buffer.from(await r.arrayBuffer()));
            execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-filter_complex', robot, '-map', '[out]', '-ac', '1', '-b:a', '64k', out]);
            unlinkSync(wav);
            made[name] = text; writeFileSync(textsPath, JSON.stringify(made, null, 1) + '\n');
            console.log('ok   ', name, r.headers.get('x-tts-model') || '');
            ok = true;
        } else { console.log(`retry ${name}: ${r.status} ${(await r.text()).slice(0, 120)}`); await sleep(15000); }
    }
    if (!ok) failed++;
    await sleep(7000);   // stay below the per-minute limit
}
process.exit(failed ? 3 : 0);
