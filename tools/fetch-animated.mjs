// Moving pictures for emoji that Google Noto has no animation for: Microsoft's animated Fluent
// emoji (MIT, https://github.com/microsoft/fluentui-emoji-animated, animated PNG 256 px),
// converted to animated WebP (about a fifth of the size, fine for weak TVs) into vendor/animated/.
// In the theme: { "emoji": "🐑", "text": "Schaf", "animation": "vendor/animated/1f411.webp" }.
// The small pictures are Fluent too, so big and small look alike.
//   node tools/fetch-animated.mjs        (needs ffmpeg; add new pictures to FLUENT below)
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'vendor', 'animated');
const BASE = 'https://media.githubusercontent.com/media/microsoft/fluentui-emoji-animated/main/assets/';
const FLUENT = {          // emoji -> path in the repo (names as in microsoft/fluentui-emoji-animated)
    '🐫': 'Two-hump camel/animated/two-hump_camel_animated.png',
    '🐑': 'Ewe/animated/ewe_animated.png',
};
const emojiKey = e => [...e].map(c => c.codePointAt(0).toString(16)).filter(h => h !== 'fe0f').join('-');

mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'fluent-anim-'));
for (const [e, path] of Object.entries(FLUENT)) {
    const r = await fetch(BASE + path.split('/').map(encodeURIComponent).join('/'));
    if (!r.ok) throw new Error(e + ' ' + path + ': HTTP ' + r.status);
    const png = join(tmp, emojiKey(e) + '.png'); writeFileSync(png, Buffer.from(await r.arrayBuffer()));
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', png, '-c:v', 'libwebp_anim', '-lossless', '0', '-quality', '80', '-loop', '0', join(out, emojiKey(e) + '.webp')]);
    console.log(e, '->', 'vendor/animated/' + emojiKey(e) + '.webp');
}
writeFileSync(join(out, 'LICENSE.txt'), 'Animated Microsoft Fluent Emoji (https://github.com/microsoft/fluentui-emoji-animated), MIT License,\n' +
    'Copyright (c) Microsoft Corporation. Converted from animated PNG to animated WebP by tools/fetch-animated.mjs.\n');
