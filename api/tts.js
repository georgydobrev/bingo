// Gemini TTS proxy. Models get retired regularly (gemini-2.5-flash-preview-tts is
// scheduled for shutdown in Dec 2026), so we try a list of candidates in order.
// Override without a code change by setting GEMINI_TTS_MODEL in Vercel
// (comma-separated list allowed).
const DEFAULT_MODELS = [
    'gemini-3.8-flash-tts',
    'gemini-3.8-flash-lite-tts',
    'gemini-2.5-flash-preview-tts'
];

// Style direction for the voice; Gemini TTS follows natural-language instructions
// placed before the text. Override with GEMINI_TTS_STYLE, or set it to "none".
const DEFAULT_STYLE = 'Lies den folgenden Text auf Deutsch vor, wie ein gut gelaunter, ' +
    'herzlicher Moderator einer Silvesterparty: lebendig, natürlich und mit Spannung. ' +
    'Sprich Satzzeichen wie "--" nicht aus, sondern mach dort eine kurze Pause';

export default async function handler(req, res) {
    const text = req.query.text || req.body?.text || '';
    const voice = req.query.voice || 'Leda';

    if (!text) {
        return res.status(400).json({ error: 'Missing text parameter' });
    }
    if (!process.env.GEMINI_API_KEY) {
        console.error('TTS error: GEMINI_API_KEY is not set');
        return res.status(500).json({ error: 'GEMINI_API_KEY is not set' });
    }

    const models = (process.env.GEMINI_TTS_MODEL || '')
        .split(',').map(m => m.trim()).filter(Boolean)
        .concat(DEFAULT_MODELS);

    const style = process.env.GEMINI_TTS_STYLE ?? DEFAULT_STYLE;
    const prompt = style && style !== 'none' ? `${style}:\n${text}` : text;

    const errors = [];
    for (const model of [...new Set(models)]) {
        try {
            const audio = await synthesize(model, prompt, voice);
            res.setHeader('Content-Type', 'audio/wav');
            // s-maxage lets Vercel's CDN reuse identical sentences across games and guests,
            // saving Gemini quota (free-tier TTS limits are very low).
            res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=31536000');
            res.setHeader('X-TTS-Model', model);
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
        const err = new Error(data?.error?.message || `HTTP ${response.status}, no audio in response`);
        err.status = response.status;
        throw err;
    }

    const bytes = Buffer.from(inline.data, 'base64');
    const mime = (inline.mimeType || '').toLowerCase();
    // Newer models may already return WAV; older ones return raw 16-bit PCM (audio/L16;rate=24000).
    if (mime.includes('wav') || bytes.subarray(0, 4).toString() === 'RIFF') return bytes;
    const rate = parseInt((mime.match(/rate=(\d+)/) || [])[1], 10) || 24000;
    return pcmToWav(bytes, 1, rate, 16);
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
