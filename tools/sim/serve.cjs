// Tiny static web server for the simulations: serves the repo, plus a stub of api/room. Returns { url, close }.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = process.env.BINGO_ROOT ? path.resolve(process.env.BINGO_ROOT) : path.join(__dirname, '..', '..');   // BINGO_ROOT: test an older checkout
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
module.exports = () => new Promise(res => {
    const srv = http.createServer((q, s) => {
        const u = new URL(q.url, 'http://x');
        if (u.pathname === '/api/room') {   // stub: a token for the (mocked) Ably stream, calls accepted
            s.writeHead(200, { 'content-type': 'application/json' });
            return s.end(JSON.stringify(u.searchParams.get('token') ? { token: 'sim', channel: 'bingo:sim' } : { ok: true }));
        }
        let f = /^\/k\/[^/]+\/?$/i.test(u.pathname) ? path.join(ROOT, 'karte.html') : path.join(ROOT, decodeURIComponent(u.pathname));
        if (!f.startsWith(ROOT) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
        if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
        const body = fs.readFileSync(f), type = TYPES[path.extname(f)] || 'application/octet-stream', r = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || '');
        if (r && (r[1] || r[2])) {   // like Vercel: byte ranges, so a media player can jump around in a file
            const a = r[1] ? +r[1] : Math.max(0, body.length - +r[2]), e = r[1] && r[2] ? Math.min(+r[2], body.length - 1) : body.length - 1;
            s.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${e}/${body.length}`, 'content-length': e - a + 1 }); return s.end(body.subarray(a, e + 1));
        }
        s.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes' }); s.end(body);
    }).listen(0, () => res({ url: 'http://localhost:' + srv.address().port + '/', close: () => srv.close() }));
});
// Playwright: local install, else the global one (npm root -g)
module.exports.playwright = () => {
    try { return require('playwright'); } catch (e) {}
    try { return require(path.join(require('node:child_process').execSync('npm root -g').toString().trim(), 'playwright')); }
    catch (e) { console.error('Playwright fehlt: npm i -g playwright && npx playwright install chromium'); process.exit(1); }
};
