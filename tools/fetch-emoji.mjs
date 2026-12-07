// Copies the Microsoft Fluent 3D emoji pictures (MIT) for every picture used in the themes
// into vendor/emoji/<codepoints>.webp. History row, phone card, printed cards and the sample
// card show these, so they look the same on every device (the big picture on screen stays
// the animated Google version).
//
//   node tools/fetch-emoji.mjs        (run again after adding pictures to a theme)
//
// Source: npm package @lobehub/fluent-emoji-3d (Microsoft Fluent Emoji, 256 px WebP).
import { readFileSync, readdirSync, mkdirSync, copyFileSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PKG = '@lobehub/fluent-emoji-3d@1.1.0';

// same key as emojiKey() in index.html / karte.html: hex code points without FE0F
const emojiKey = e => [...e].map(c => c.codePointAt(0).toString(16)).filter(h => h !== 'fe0f').join('-');

const tmp = mkdtempSync(join(tmpdir(), 'fluent-'));
execFileSync('npm', ['pack', '-s', PKG], { cwd: tmp });
const tgz = readdirSync(tmp).find(f => f.endsWith('.tgz'));
execFileSync('tar', ['xzf', tgz], { cwd: tmp });
const assets = join(tmp, 'package', 'assets');
const byKey = new Map(readdirSync(assets).map(f => [f.replace('.webp', '').split('-').filter(h => h !== 'fe0f').join('-'), f]));

const index = JSON.parse(readFileSync(join(root, 'themes/index.json'), 'utf8'));
const emojis = new Set();
for (const k of index.themes) JSON.parse(readFileSync(join(root, 'themes', k + '.json'), 'utf8')).symbols.forEach(s => emojis.add(s.emoji));
// pictures on the game buttons (TV browsers often have no emoji font)
['🏠', '📱', '🔄', '🖨️', '🎵', '🔇'].forEach(e => emojis.add(e));

const out = join(root, 'vendor', 'emoji');
mkdirSync(out, { recursive: true });
// these look clearly different in Fluent than on the big (Google Noto) picture, e.g. a brown
// goose small and a white one big: the small picture is Google's still image (256 px) instead
const FROM_NOTO = ['🪿', '🎠', '🧦'];
const noto = async key => {
    // first frame of the animated picture the TV shows big: small and big look exactly alike (needs ffmpeg)
    const r = await fetch('https://fonts.gstatic.com/s/e/notoemoji/latest/' + key.replace(/-/g, '_') + '/512.gif');
    if (!r.ok) throw new Error('Noto ' + key + ': HTTP ' + r.status);
    const gif = join(tmp, key + '.gif'); writeFileSync(gif, Buffer.from(await r.arrayBuffer()));
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', gif, '-frames:v', '1', '-vf', 'scale=256:256', '-c:v', 'libwebp', '-quality', '90', '-f', 'image2', join(out, key + '.webp')]);
};
let copied = 0; const missing = [];
for (const e of FROM_NOTO) { await noto(emojiKey(e)); copied++; }
for (const e of emojis) {
    if (FROM_NOTO.includes(e)) continue;
    const key = emojiKey(e), src = byKey.get(key);
    if (!src) { missing.push(e + ' ' + key); continue; }
    if (!existsSync(join(out, key + '.webp'))) { copyFileSync(join(assets, src), join(out, key + '.webp')); copied++; }
}
writeFileSync(join(out, 'LICENSE.txt'), 'Microsoft Fluent Emoji (https://github.com/microsoft/fluentui-emoji), MIT License.\n' +
    'Copied from the npm package ' + PKG + ' by tools/fetch-emoji.mjs.\n' +
    'Except ' + FROM_NOTO.map(emojiKey).join(', ') + ': Google Noto Emoji (https://github.com/googlefonts/noto-emoji), Apache License 2.0.\n');
console.log(`${emojis.size} pictures, ${copied} copied` + (missing.length ? `, missing (shown as device emoji): ${missing.join(', ')}` : ''));
