// Puts all robot callouts into one file (audio/en/all.mp3) with silence between them, plus
// audio/en/sprite.json = { "three.mp3": [start s, length s], ... }. A TV can then speak every
// callout with ONE media player (seek + play) instead of one player per clip.
// Run after tools/make-callouts.mjs: node tools/make-sprite.mjs  (needs ffmpeg)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('../audio/en/', import.meta.url).pathname, RATE = 48000, GAP = 0.6;
const files = [...new Set(Object.values(JSON.parse(readFileSync(dir + 'index.json'))).flat())];
const pcm = f => execFileSync('ffmpeg', ['-v', 'error', '-i', dir + f, '-f', 's16le', '-ac', '1', '-ar', String(RATE), '-'], { maxBuffer: 1 << 28 });
const gap = Buffer.alloc(Math.round(GAP * RATE) * 2), parts = [gap], sprite = {};
let at = GAP;
for (const f of files) { const b = pcm(f), len = b.length / 2 / RATE; sprite[f] = [+at.toFixed(3), +len.toFixed(3)]; parts.push(b, gap); at += len + GAP; }
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 's16le', '-ac', '1', '-ar', String(RATE), '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k', dir + 'all.mp3'], { input: Buffer.concat(parts) });
writeFileSync(dir + 'sprite.json', JSON.stringify(sprite, null, 1) + '\n');
console.log(files.length + ' Ansagen, ' + at.toFixed(1) + ' s → audio/en/all.mp3');
