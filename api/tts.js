// Gemini TTS proxy. Models get retired regularly (gemini-2.5-flash-preview-tts is
// scheduled for shutdown in Dec 2026), so we try a list of candidates in order.
// Override without a code change by setting GEMINI_TTS_MODEL in Vercel
// (comma-separated list allowed).
const DEFAULT_MODELS = [
    'gemini-3.8-flash-tts',
    'gemini-3.8-flash-lite-tts',
    'gemini-2.5-flash-preview-tts'
];

// Delivery style for the 3.x TTS models. Sent as speech_metadata.style (Interactions
// API), separate from the text, so it is NOT read aloud. Keep it short (Google's advice).
// Override with GEMINI_TTS_STYLE in Vercel, or "none" to disable.
const DEFAULT_STYLE = 'natural, warm German host, friendly but not exaggerated, calm and slightly slow pace, always in German';
// Named styles a caller may pick with ?style=<name> (no free text: the endpoint is public).
const STYLES = {
    robot: 'friendly, cheerful robot announcer, dispassionate and even, crisp clear English, short and punchy, slightly mechanical'
};

export default async function handler(req, res) {
    const text = req.query.text || req.body?.text || '';
    const voice = req.query.voice || 'Fenrir';

    if (!text) {
        return res.status(400).json({ error: 'Missing text parameter' });
    }
    if (!process.env.GEMINI_API_KEY) {
        console.error('TTS error: GEMINI_API_KEY is not set');
        return res.status(500).json({ error: 'GEMINI_API_KEY is not set' });
    }

    let models = (process.env.GEMINI_TTS_MODEL || '')
        .split(',').map(m => m.trim()).filter(Boolean)
        .concat(DEFAULT_MODELS);
    // ?model=... pins one model (used by tools/make-audio.mjs so all stored clips share one voice).
    // Only models from the list above are accepted.
    if (req.query.model) {
        if (!models.includes(req.query.model)) return res.status(400).json({ error: 'Unknown model' });
        models = [req.query.model];
    }

    const envStyle = process.env.GEMINI_TTS_STYLE ?? DEFAULT_STYLE;
    const style = STYLES[req.query.style] || (envStyle && envStyle !== 'none' ? envStyle : '');

    const errors = [];
    for (const model of [...new Set(models)]) {
        try {
            const { audio, route } = await synthesizeAny(model, text, voice, style);
            res.setHeader('Content-Type', 'audio/wav');
            // s-maxage lets Vercel's CDN reuse identical sentences across games and guests,
            // saving Gemini quota (free-tier TTS limits are very low).
            res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=31536000');
            res.setHeader('X-TTS-Model', `${model}, ${voice}, ${route}`);
            return res.send(audio);
        } catch (err) {
            console.error(`TTS model ${model} failed:`, err.message);
            errors.push({ model, error: err.message });
            // A bad/missing key won't be fixed by trying another model.
            if (err.status === 401 || err.status === 403) break;
        }
    }
    return res.status(502).json({ error: 'TTS API failed', details: errors });
}

// 3.x TTS models: Interactions API first (supports style), then generateContent
// (text only). Older models: generateContent only.
async function synthesizeAny(model, text, voice, style) {
    if (!model.startsWith('gemini-3')) return { audio: await synthesize(model, text, voice), route: 'generateContent' };
    try {
        return { audio: await synthesizeInteraction(model, text, voice, style), route: style ? 'interactions+style' : 'interactions' };
    } catch (err) {
        if (err.status === 401 || err.status === 403) throw err;
        console.error(`Interactions API failed for ${model}, trying generateContent:`, err.message);
        return { audio: await synthesize(model, text, voice), route: 'generateContent, ohne Stil' };
    }
}

async function synthesizeInteraction(model, text, voice, style) {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': process.env.GEMINI_API_KEY
        },
        body: JSON.stringify({
            model,
            input: [{
                type: 'user_input',
                content: [{
                    type: 'text',
                    text,
                    annotations: style ? [{ type: 'speech_metadata', style }] : []
                }]
            }],
            response_format: { type: 'audio', mime_type: 'audio/wav' },
            generation_config: { speech_config: [{ voice }] }
        })
    });
    const data = await response.json().catch(() => ({}));
    const audio = findAudio(data);
    if (!response.ok || !audio) {
        const err = new Error(errorText(data, response.status));
        err.status = response.status;
        throw err;
    }
    return toWav(Buffer.from(audio.data, 'base64'), audio.mime_type || audio.mimeType || '');
}

// Audio is at steps[type=model_output].content[type=audio].data; search defensively, take the last.
function findAudio(node, found = { last: null }) {
    if (Array.isArray(node)) node.forEach(n => findAudio(n, found));
    else if (node && typeof node === 'object') {
        if (node.type === 'audio' && typeof node.data === 'string') found.last = node;
        Object.values(node).forEach(v => findAudio(v, found));
    }
    return found.last;
}

function toWav(bytes, mimeType) {
    const mime = mimeType.toLowerCase();
    if (mime.includes('wav') || bytes.subarray(0, 4).toString() === 'RIFF') return bytes;
    const rate = parseInt((mime.match(/rate=(\d+)/) || [])[1], 10) || 24000;
    return pcmToWav(bytes, 1, rate, 16);
}

async function synthesize(model, text, voice) {
    const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': process.env.GEMINI_API_KEY
            },
            body: JSON.stringify({
                contents: [{ parts: [{ text }] }],
                generationConfig: {
                    responseModalities: ['AUDIO'],
                    speechConfig: {
                        voiceConfig: {
                            prebuiltVoiceConfig: { voiceName: voice }
                        }
                    }
                }
            })
        }
    );

    const data = await response.json().catch(() => ({}));
    const inline = data?.candidates?.[0]?.content?.parts?.find(p => p.inlineData)?.inlineData;
    if (!response.ok || !inline?.data) {
        const err = new Error(errorText(data, response.status));
        err.status = response.status;
        throw err;
    }

    // Newer models may already return WAV; older ones return raw 16-bit PCM (audio/L16;rate=24000).
    return toWav(Buffer.from(inline.data, 'base64'), inline.mimeType || '');
}

function pcmToWav(pcmBuffer, numChannels, sampleRate, bitDepth) {
    const dataSize = pcmBuffer.length;
    const header = Buffer.alloc(44);
    header.write('RIFF', 0);
    header.writeUInt32LE(36 + dataSize, 4);
    header.write('WAVE', 8);
    header.write('fmt ', 12);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(numChannels, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(sampleRate * numChannels * bitDepth / 8, 28);
    header.writeUInt16LE(numChannels * bitDepth / 8, 32);
    header.writeUInt16LE(bitDepth, 34);
    header.write('data', 36);
    header.writeUInt32LE(dataSize, 40);
    return Buffer.concat([header, pcmBuffer]);
}

// Google's error text, plus the Cloud project the key belongs to (from the error details),
// so it is visible which project's quota/billing applies.
function errorText(data, status) {
    const msg = data?.error?.message || `HTTP ${status}, no audio in response`;
    const json = JSON.stringify(data?.error?.details || []);
    const project = json.match(/projects\/(\d+)/)?.[1] || json.match(/"consumer"\s*:\s*"[^"]*?(\d{6,})"/)?.[1];
    return project ? `${msg} [Projekt ${project}]` : msg;
}
