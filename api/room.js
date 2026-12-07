// Relay between the phone cards and the game on the TV: a phone reports "Linie" or "Bingo",
// the game announces it. Same technology as the xsdplore live sessions: Ably.
//
//   POST /api/room?r=<room>   body {"type":"l"|"b", "name":"Anna", [id, cells, on]}   (phone; with
//        card + marks the TV checks the call and shows "FALSCHES BINGO!" if it is not real)
//        -> published on the Ably channel bingo:<room> (message "call", data {type, name, at})
//   POST /api/room?r=<room>   body {"type":"s", "id", "name", "cells": [16 emoji], "on": "0101…"}
//        the phone's card and marks (after each tap and every 20 s), for the scoreboard on the
//        TV; the TV counts only marks of pictures that were really drawn (Ably only)
//   POST /api/room?r=<room>   body {"type":"x", "id", "ev"}   (TV -> one phone: "blitz", "l-ok",
//        "l-taken", "l-late", "l-fake", "b-ok", "b-late", "b-fake"), on channel bingo:<room>:p
//   GET  /api/room?r=<room>&token=1[&p=1]                             (TV at game start / phone)
//        -> {"token", "channel"}: a 3 h Ably token that may only SUBSCRIBE to this one channel.
//        The TV listens with EventSource on Ably's SSE endpoint (no library, works in TV browsers).
//        The API key never leaves the server.
//
// Fallback without ABLY_API_KEY: Upstash Redis + polling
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
const ABLY_KEY = process.env.ABLY_API_KEY;          // "<appId>.<keyId>:<secret>", as in xsdplore
const ABLY = process.env.ABLY_HOST || 'https://main.realtime.ably.net';   // ABLY_HOST: only for tests
const ablyAuth = () => 'Basic ' + Buffer.from(ABLY_KEY).toString('base64');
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

// Best-effort limit per server instance when there is no Redis (Ably also limits per app).
const recent = new Map();
function tooMany(room, limit = PER_MINUTE) {
    const now = Date.now(), list = (recent.get(room) || []).filter(t => now - t < 60000);
    list.push(now); recent.set(room, list);
    if (recent.size > 5000) recent.clear();
    return list.length > limit;
}
// card state from a phone: 16 short strings (emoji) + 16 marks
function cleanState(body) {
    const id = String(body.id || ''), on = String(body.on || '');
    const cells = Array.isArray(body.cells) ? body.cells.map(c => String(c).slice(0, 16)) : [];
    if (!/^[a-z0-9]{6,16}$/.test(id) || !/^[01]{16}$/.test(on) || cells.length !== 16) return null;
    const seq = Math.floor(Number(body.seq)) || 0;   // the phone's message number (order on the TV)
    return { type: 's', id, name: cleanName(body.name), cells, on, seq: seq > 0 && seq < 1e15 ? seq : 0, at: Date.now() };
}

// TV -> phones: results for one phone (blitz, Linie / Bingo checked), on bingo:<room>:p
const EVENTS = ['blitz', 'l-ok', 'l-taken', 'l-late', 'l-fake', 'b-ok', 'b-late', 'b-fake'];
async function ablyToken(room, phones) {
    const keyName = ABLY_KEY.split(':')[0];
    const r = await fetch(`${ABLY}/keys/${encodeURIComponent(keyName)}/requestToken`, {
        method: 'POST',
        headers: { Authorization: ablyAuth(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
            keyName, timestamp: Date.now(), ttl: 3 * 3600 * 1000,
            capability: JSON.stringify({ ['bingo:' + room + (phones ? ':p' : '')]: ['subscribe'] })
        })
    });
    if (!r.ok) throw new Error('ably token ' + r.status + ' ' + (await r.text()).slice(0, 200));
    return (await r.json()).token;
}
async function ablyPublish(room, data, name = 'call', suffix = '') {
    const r = await fetch(`${ABLY}/channels/${encodeURIComponent('bingo:' + room + suffix)}/messages`, {
        method: 'POST',
        headers: { Authorization: ablyAuth(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, data })
    });
    if (!r.ok) throw new Error('ably publish ' + r.status + ' ' + (await r.text()).slice(0, 200));
}

const cleanName = n => String(n || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const room = String(req.query.r || '');
    if (!/^[a-z0-9]{8,32}$/.test(room)) return res.status(400).json({ error: 'Ungültiger Raum' });
    const store = URL_ && TOKEN;
    if (req.method === 'GET' && req.query.token) {
        if (!ABLY_KEY) return res.status(501).json({ error: 'Echtzeit nicht eingerichtet (ABLY_API_KEY)' });
        const phones = !!req.query.p;   // p=1: a phone listening for its results
        try { return res.status(200).json({ token: await ablyToken(room, phones), channel: 'bingo:' + room + (phones ? ':p' : '') }); }
        catch (e) { console.error(e.message); return res.status(502).json({ error: 'Ably nicht erreichbar' }); }
    }
    if (ABLY_KEY && req.method === 'POST') {
        let body = req.body;
        if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
        const type = body?.type;
        if (type === 's') {
            const st = cleanState(body);
            if (!st) return res.status(400).json({ error: 'Ungültiger Kartenstand' });
            if (tooMany(room + ':s', 600)) return res.status(429).json({ error: 'Zu viele Meldungen, kurz warten' });
            try { await ablyPublish(room, st, 'state'); }
            catch (e) { console.error(e.message); return res.status(502).json({ error: 'Ably nicht erreichbar' }); }
            return res.status(200).json({ ok: true });
        }
        if (type === 'x') {                  // from the TV: a result for one phone
            const id = String(body.id || ''), ev = String(body.ev || '');
            if (!/^[a-z0-9]{6,16}$/.test(id) || !EVENTS.includes(ev)) return res.status(400).json({ error: 'Ungültig' });
            if (tooMany(room + ':x', 600)) return res.status(429).json({ error: 'Zu viele Meldungen, kurz warten' });
            try { await ablyPublish(room, { type: 'x', id, ev }, 'x', ':p'); }
            catch (e) { console.error(e.message); return res.status(502).json({ error: 'Ably nicht erreichbar' }); }
            return res.status(200).json({ ok: true });
        }
        if (type !== 'l' && type !== 'b') return res.status(400).json({ error: 'type muss l oder b sein' });
        if (tooMany(room)) return res.status(429).json({ error: 'Zu viele Meldungen, kurz warten' });
        const st = cleanState(body);         // newer phones send their card + marks with the call
        const call = st ? { ...st, type } : { type, name: cleanName(body.name), at: Date.now() };
        try { await ablyPublish(room, call); }
        catch (e) { console.error(e.message); return res.status(502).json({ error: 'Ably nicht erreichbar' }); }
        return res.status(200).json({ ok: true });
    }
    if (!store) {
        // names only (never values), to see what the Vercel integration set
        const seen = Object.keys(process.env).filter(k => /KV|REDIS|UPSTASH|ABLY/i.test(k));
        return res.status(503).json({ error: ABLY_KEY ? 'Abfrage ohne Upstash nicht verfügbar, Meldungen kommen über Ably (token=1)' : 'Nicht eingerichtet: ABLY_API_KEY in Vercel setzen und neu deployen', found: seen });
    }
    const key = 'room:' + room;
    try {
        if (req.method === 'POST') {
            let body = req.body;
            if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
            const type = body?.type;
            if (type === 's') return res.status(501).json({ error: 'Punktetafel nur mit Ably' });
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
