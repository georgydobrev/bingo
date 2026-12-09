// Renders tools/music-track.js once in headless Chromium and writes
//   music/robot.mp3     (stereo, 44.1 kHz, 128 kbit/s, ~2.6 MB)  and  music/robot.json (loop points in seconds)
//   music/robot-tv.mp3  (the same, cut off at the loop end: the TV's media player repeats the whole file)
// Needs Playwright (Chromium) and ffmpeg.   node tools/render-music.mjs
import { createRequire } from 'module';
import { readFileSync, writeFileSync, unlinkSync } from 'fs';
import { execFileSync } from 'child_process';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<html></html>');
await page.addScriptTag({ content: readFileSync(join(ROOT, 'tools/music-track.js'), 'utf8') });
const t0 = Date.now();
const r = await page.evaluate(async () => {
    const x = await window.renderMusicTrack();
    // interleaved 16-bit stereo PCM as base64 (keeps the transfer small)
    const [l, r] = x.channels, pcm = new Int16Array(l.length * 2);
    const q = v => Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
    for (let i = 0; i < l.length; i++) { pcm[2 * i] = q(l[i]); pcm[2 * i + 1] = q(r[i]); }
    let bin = ''; const u8 = new Uint8Array(pcm.buffer);
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return { rate: x.rate, loopStart: x.loopStart, loopEnd: x.loopEnd, b64: btoa(bin) };
});
await browser.close();
console.log('rendered in', Date.now() - t0, 'ms');

const pcm = Buffer.from(r.b64, 'base64');
const wav = Buffer.alloc(44);
wav.write('RIFF', 0); wav.writeUInt32LE(36 + pcm.length, 4); wav.write('WAVE', 8); wav.write('fmt ', 12);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22); wav.writeUInt32LE(r.rate, 24);
wav.writeUInt32LE(r.rate * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(pcm.length, 40);
const tmp = join(tmpdir(), 'bingo-music.wav');
writeFileSync(tmp, Buffer.concat([wav, pcm]));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-codec:a', 'libmp3lame', '-b:a', '128k', join(ROOT, 'music/robot.mp3')]);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-t', String(r.loopEnd), '-codec:a', 'libmp3lame', '-b:a', '128k', join(ROOT, 'music/robot-tv.mp3')]);
unlinkSync(tmp);
writeFileSync(join(ROOT, 'music/robot.json'), JSON.stringify({ loopStart: +r.loopStart.toFixed(4), loopEnd: +r.loopEnd.toFixed(4) }) + '\n');
console.log('music/robot.mp3', r.loopStart.toFixed(2), '->', r.loopEnd.toFixed(2), 's loop');
