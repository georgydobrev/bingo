// Relay between the phone cards and the game on the TV: a phone reports "Linie" or "Bingo",
// the game polls and announces it.
//
//   POST /api/room?r=<room>   body {"type":"l"|"b", "name":"Anna"}   (phone)
//   GET  /api/room?r=<room>&after=<seq>                               (TV, every 2 s while playing)
//        -> {"seq": <latest>, "events": [{"seq", "type", "name", "at"}]}
//        after=-1: only the current seq (so old calls are not replayed when the game opens)
//
// The room id is random, made by the TV and put into the QR code of the phone card.
// Storage: Upstash Redis (Vercel Marketplace), REST API, no npm package needed. Vercel sets
// KV_REST_API_URL / KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL / _TOKEN) when the database
// is connected to the project. Only this file talks to the store: to move to another one
// (Cloudflare, ntfy, ...) change this file, not the pages.
// Vercel may add a custom prefix when connecting the database (e.g. STORAGE_KV_REST_API_URL),
// so any variable ending in KV_REST_API_URL / REDIS_REST_URL is accepted, with its matching token.
const envKey = suffixes => Object.keys(process.env).find(k => suffixes.some(s => k === s || k.endsWith('_' + s)));
const URL_KEY = envKey(['KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL', 'REDIS_REST_URL']);
const URL_ = URL_KEY && process.env[URL_KEY];
const TOKEN = URL_KEY && (process.env[URL_KEY.replace(/URL$/, 'TOKEN')] ||
    process.env[envKey(['KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN', 'REDIS_REST_TOKEN'])]);
const TTL = 12 * 3600;          // a party: rooms vanish 12 h after the last call
const KEEP = 20;                // last calls kept per room
const PER_MINUTE = 20;          // calls per room and minute (guards against a stuck button / abuse)

async function redis(commands) {
    const r = await fetch(URL_ + '/pipeline', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
        body: JSON.stringify(commands)
    });
    if (!r.ok) throw new Error('store ' + r.status);
    const out = await r.json();
    const err = out.find(x => x.error);
    if (err) throw new Error(err.error);
    return out.map(x => x.result);
}

const cleanName = n => String(n || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const room = String(req.query.r || '');
    if (!/^[a-z0-9]{8,32}$/.test(room)) return res.status(400).json({ error: 'Ungültiger Raum' });
    if (!URL_ || !TOKEN) {
        // names only (never values), to see what the Vercel integration set
        const seen = Object.keys(process.env).filter(k => /KV|REDIS|UPSTASH/i.test(k));
        return res.status(503).json({ error: 'Speicher nicht eingerichtet (Upstash Redis in Vercel verbinden und neu deployen)', found: seen });
    }
    const key = 'room:' + room;
    try {
        if (req.method === 'POST') {
            let body = req.body;
            if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
            const type = body?.type;
            if (type !== 'l' && type !== 'b') return res.status(400).json({ error: 'type muss l oder b sein' });
            const minute = key + ':rate:' + Math.floor(Date.now() / 60000);
            const [count] = await redis([['INCR', minute], ['EXPIRE', minute, 120]]);
            if (count > PER_MINUTE) return res.status(429).json({ error: 'Zu viele Meldungen, kurz warten' });
            const [seq] = await redis([['INCR', key + ':seq']]);
            const event = { seq, type, name: cleanName(body.name), at: Date.now() };
            await redis([
                ['RPUSH', key, JSON.stringify(event)], ['LTRIM', key, -KEEP, -1],
                ['EXPIRE', key, TTL], ['EXPIRE', key + ':seq', TTL]
            ]);
            return res.status(200).json({ ok: true, seq });
        }
        if (req.method === 'GET') {
            // one store command per poll (Upstash free tier counts commands)
            let after = parseInt(req.query.after, 10);
            const [list] = await redis([['LRANGE', key, 0, -1]]);
            const all = (list || []).map(s => { try { return JSON.parse(s); } catch (e) { return null; } }).filter(Boolean);
            const latest = all.length ? all[all.length - 1].seq : 0;
            if (after > latest) after = 0;   // room expired and started again: the counter restarted
            const events = after < 0 || isNaN(after) ? [] : all.filter(e => e.seq > after);
            return res.status(200).json({ seq: latest, events });
        }
        res.setHeader('Allow', 'GET, POST');
        return res.status(405).json({ error: 'Nur GET oder POST' });
    } catch (e) {
        console.error('room error:', e.message);
        return res.status(502).json({ error: 'Speicher nicht erreichbar' });
    }
}
