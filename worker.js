export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Content-Type': 'application/json'
    };

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors });

    const key = env.ANTHROPIC_API_KEY;
    if (!key) return new Response(JSON.stringify({ error: 'No API key configured' }), { status: 500, headers: cors });

    let body;
    try { body = await request.json(); }
    catch { return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400, headers: cors }); }

    const { imageBase64, mimeType } = body;
    if (!imageBase64 || !mimeType) return new Response(JSON.stringify({ error: 'Missing fields' }), { status: 400, headers: cors });

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-5',
        max_tokens: 300,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: mimeType, data: imageBase64 } },
          { type: 'text', text: 'You are a clinical assistant for The Mole Clinic, a UK dermatology clinic.\nAnalyse this photo of a person\'s right forearm for mole counting only.\nReturn ONLY valid JSON. No markdown, no explanation.\n{\n  "moleCount": <integer, or -1 if image quality too poor to count>,\n  "moleCountCategory": <"under7" | "7to10" | "11plus">,\n  "confidence": <"high" | "medium" | "low">,\n  "lightingQuality": <"good" | "acceptable" | "poor">,\n  "analysisNotes": <string, max 20 words, clinical, factual>\n}\n\nMOLE COUNTING PROTOCOL:\nCount ONLY confirmed melanocytic naevi (moles):\n✓ Clearly defined brown or black spots, consistent round/oval border, 2mm+\n✗ Do NOT count: freckles, age spots, hair follicles, shadows, scars\nWhen uncertain whether a spot is a mole: do not count it.\nIf photo quality prevents accurate counting: moleCount = -1, confidence = "low"\n\nClinical thresholds (Bataille et al. 2015, Kings College London, BJD):\nunder7: lower total body mole burden\n7to10: predicts ~50+ total body moles\n11plus: elevated melanoma risk indicator\n\nThis is risk profiling only, not diagnosis.' }
        ]}]
      })
    });

    if (!r.ok) {
      const t = await r.text();
      return new Response(JSON.stringify({ error: 'Anthropic error', detail: t.substring(0,300) }), { status: 502, headers: cors });
    }

    const data = await r.json();
    const text = data.content.filter(b => b.type === 'text').map(b => b.text).join('').replace(/```json|```/g,'').trim();
    try {
      return new Response(JSON.stringify(JSON.parse(text)), { status: 200, headers: cors });
    } catch {
      return new Response(JSON.stringify({ error: 'Parse failed', raw: text.substring(0,200) }), { status: 502, headers: cors });
    }
  }
};
