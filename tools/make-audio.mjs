// Pre-generates all announcement clips with the Gemini voice and stores them in audio/.
// The game then plays these files directly: no Gemini quota and no waiting during a game.
//
//   node tools/make-audio.mjs [--base https://bingo-ruddy-phi.vercel.app] [--models a,b] [--only weihnachten,silvester]
//                             [--replace gemini-3.8-flash-lite-tts]
//
// Clips: every intro from `ansagen` (index.html), every picture name ("Kerze!"), and the fixed
// messages (Linie, Pause, Bingo, weiter, Ende). The texts go through the deployed /api/tts
// (the API key stays on Vercel). Resumable: clips already in audio/manifest.json are skipped,
// and the script stops cleanly when the daily quota is used up. Run it again the next day.
// Needs ffmpeg (WAV -> small MP3, silence trimmed so intro + name join without a gap).
import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
const BASE = arg('base', 'https://bingo-ruddy-phi.vercel.app');
const MODELS = arg('models', 'gemini-3.8-flash-tts').split(',');
const VOICE = arg('voice', 'Fenrir');
const ORDER = ['weihnachten', 'silvester', 'geburtstag', 'halloween', 'karneval', 'ostern'];
const ONLY = arg('only', '') ? arg('only').split(',') : null;
const DELAY_MS = 7000;   // stay below the per-minute limit

// ---- collect texts (same strings the game builds, see clipTexts in index.html) ----
const html = readFileSync(join(root, 'index.html'), 'utf8');
const literal = (re) => Function('return ' + html.match(re)[1])();
const ansagen = literal(/const ansagen = (\[[\s\S]*?\]);/);
const fixed = literal(/const fixedMessages = (\{[\s\S]*?\});/);
const RESUME = literal(/const RESUME_TEXT = ("[^"]*");/);
const END = literal(/const END_TEXT = ('[^']*');/);

const index = JSON.parse(readFileSync(join(root, 'themes/index.json'), 'utf8'));
const themes = ORDER.filter(k => index.themes.includes(k)).concat(index.themes.filter(k => !ORDER.includes(k)))
    .filter(k => !ONLY || ONLY.includes(k));

const texts = [];
const add = t => { t = t.trim(); if (t && !texts.includes(t)) texts.push(t); };
Object.values(fixed).forEach(m => add(m[2] + '.'));
add(RESUME); add(END);
ansagen.forEach(add);
for (const k of themes) {
    const t = JSON.parse(readFileSync(join(root, 'themes', k + '.json'), 'utf8'));
    (t.ansagen || []).forEach(add);
    t.symbols.forEach(s => add(s.text + '!'));
}

// ---- generate ----
const dir = join(root, 'audio');
mkdirSync(dir, { recursive: true });
const manifestPath = join(dir, 'manifest.json');
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { voice: VOICE, clips: {} };
const save = () => writeFileSync(manifestPath, JSON.stringify(manifest, null, 1) + '\n');

const slug = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'clip';
const fileFor = t => slug(t) + '-' + createHash('sha1').update(t).digest('hex').slice(0, 6) + '.mp3';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// --replace <model>: clips made with that (stand-in) model count as missing, so they get re-made
// with the main model and all clips end up in one voice.
const REPLACE = arg('replace', '');
const todo = texts.filter(t => !manifest.clips[t] || (REPLACE && manifest.clips[t].model === REPLACE));
console.log(`${texts.length} clips, ${texts.length - todo.length} already there, ${todo.length} to fetch (models: ${MODELS.join(', ')})`);

let models = [...MODELS], done = 0, dayStrikes = 0;
// Google sometimes answers "per day limit" although requests go through again a minute later,
// so only give up on a model after several such answers in a row.
const DAY_STRIKES = 5, DAY_WAIT_MS = 90000;
for (const text of todo) {
    let ok = false, tries = 0;
    while (!ok && models.length) {
        const model = models[0];
        const url = `${BASE}/api/tts?model=${encodeURIComponent(model)}&voice=${VOICE}&text=${encodeURIComponent(text)}`;
        const r = await fetch(url).catch(e => ({ ok: false, status: 0, text: async () => e.message }));
        if (r.ok) {
            const wav = join(dir, '_tmp.wav'), file = fileFor(text);
            writeFileSync(wav, Buffer.from(await r.arrayBuffer()));
            const trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse';
            execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-af', trim, '-ac', '1', '-b:a', '48k', join(dir, file)]);
            unlinkSync(wav);
            manifest.clips[text] = { file, model };
            dayStrikes = 0;
            save();
            done++; ok = true;
            console.log(`ok   ${model}  ${text}`);
        } else {
            const body = await r.text();
            if (/per_model_per_day|per day/i.test(body)) {
                if (++dayStrikes >= DAY_STRIKES) { console.log(`quota for today used up: ${model}`); models.shift(); dayStrikes = 0; }
                else { console.log(`day limit reported (${dayStrikes}/${DAY_STRIKES}), waiting 90 s`); await sleep(DAY_WAIT_MS); }
            }
            else if (r.status === 502 && /quota|rate/i.test(body)) { console.log('per-minute limit, waiting 60 s'); await sleep(60000); }
            else if (++tries < 4) { console.log(`retry ${tries} (${r.status} ${body.slice(0, 80)})`); await sleep(10000); }
            else { console.log(`FAIL ${r.status} ${text}: ${body.slice(0, 200)}`); break; }
        }
        await sleep(DELAY_MS);
    }
    if (!models.length) break;
}
const left = texts.filter(t => !manifest.clips[t]).length;
console.log(`fetched ${done}, missing ${left}` + (left ? ' (run again after the quota reset, 09:00 German time)' : ' - all done'));
process.exit(left ? 3 : 0);
