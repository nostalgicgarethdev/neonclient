// Small allowlisted JSON-RPC proxy. The upstream URL (with its key) lives only in the
// HELIUS_RPC_URL environment variable on the server. It is never sent to the browser.
const ALLOW = new Set([
  'getBlock', 'getSlot', 'getTransaction', 'getParsedTransaction',
  'getRecentPerformanceSamples', 'getEpochInfo', 'getVersion', 'getBlockHeight',
]);
const FALLBACK = 'https://solana-rpc.publicnode.com';
const WINDOW_MS = 60000, LIMIT = 150;
const hits = new Map();

function limited(ip) {
  const now = Date.now();
  const e = hits.get(ip) || { n: 0, t: now };
  if (now - e.t > WINDOW_MS) { e.n = 0; e.t = now; }
  e.n++; hits.set(ip, e);
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v.t > WINDOW_MS) hits.delete(k);
  return e.n > LIMIT;
}

function scrub(text, upstream) {
  let out = text;
  try {
    const u = new URL(upstream);
    for (const v of [upstream, u.hostname, ...u.searchParams.values(), u.pathname.replace(/\//g, '')]) {
      if (v && v.length > 5) out = out.split(v).join('[redacted]');
    }
  } catch (_) {}
  return out;
}

async function call(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(25000) });
  return { status: r.status, text: await r.text() };
}

module.exports = async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  res.setHeader('content-type', 'application/json');
  if (req.method !== 'POST') return res.status(405).send('{"error":"POST only"}');
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return res.status(429).send('{"error":"rate limited"}');
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (_) { b = null; } }
  if (!b || typeof b !== 'object' || Array.isArray(b) || typeof b.method !== 'string' || !ALLOW.has(b.method)) {
    return res.status(400).send('{"error":"method not allowed"}');
  }
  const params = Array.isArray(b.params) ? b.params.slice(0, 3) : [];
  if (JSON.stringify(params).length > 2000) return res.status(400).send('{"error":"params too large"}');
  const body = JSON.stringify({ jsonrpc: '2.0', id: typeof b.id === 'number' || typeof b.id === 'string' ? b.id : 1, method: b.method, params });
  const primary = process.env.HELIUS_RPC_URL;
  try {
    if (primary) {
      try {
        const r = await call(primary, body);
        if (r.status === 200) return res.status(200).send(scrub(r.text, primary));
      } catch (_) {}
    }
    const r = await call(FALLBACK, body);
    return res.status(r.status === 200 ? 200 : 502).send(r.status === 200 ? r.text : '{"error":"upstream unavailable"}');
  } catch (_) {
    return res.status(502).send('{"error":"upstream unavailable"}');
  }
};
