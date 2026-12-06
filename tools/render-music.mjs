// Renders tools/music-track.js once in headless Chromium and writes
//   music/robot.mp3   (mono, 44.1 kHz, ~1 MB)  and  music/robot.json (loop points in seconds)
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
    // 16-bit PCM as base64 (keeps the transfer small)
    const pcm = new Int16Array(x.data.length);
    for (let i = 0; i < pcm.length; i++) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(x.data[i] * 32767)));
    let bin = ''; const u8 = new Uint8Array(pcm.buffer);
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return { rate: x.rate, loopStart: x.loopStart, loopEnd: x.loopEnd, b64: btoa(bin) };
});
await browser.close();
console.log('rendered in', Date.now() - t0, 'ms');

const pcm = Buffer.from(r.b64, 'base64');
const wav = Buffer.alloc(44);
wav.write('RIFF', 0); wav.writeUInt32LE(36 + pcm.length, 4); wav.write('WAVE', 8); wav.write('fmt ', 12);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(r.rate, 24);
wav.writeUInt32LE(r.rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(pcm.length, 40);
const tmp = join(tmpdir(), 'bingo-music.wav');
writeFileSync(tmp, Buffer.concat([wav, pcm]));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-codec:a', 'libmp3lame', '-b:a', '96k', join(ROOT, 'music/robot.mp3')]);
unlinkSync(tmp);
writeFileSync(join(ROOT, 'music/robot.json'), JSON.stringify({ loopStart: +r.loopStart.toFixed(4), loopEnd: +r.loopEnd.toFixed(4) }) + '\n');
console.log('music/robot.mp3', r.loopStart.toFixed(2), '->', r.loopEnd.toFixed(2), 's loop');
