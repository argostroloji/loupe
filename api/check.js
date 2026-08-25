// Vercel / herhangi bir serverless ortam için tek uç nokta.
//   GET /api/check?address=0x...
// Ücretsiz katman: dereceyi ve bayrak başlıklarını döner.
// Derin katman (x402 ya da token gate): tüm kanıt alanları.

import { inspect } from '../src/report.js';

const cache = new Map();
const TTL_MS = 60_000;

function summarise(report) {
  return {
    ...report,
    checks: report.checks.map(({ id, title, status, detail }) => ({ id, title, status, detail })),
  };
}

export default async function handler(req, res) {
  const url = new URL(req.url, `https://${req.headers.host ?? 'localhost'}`);
  const address = (url.searchParams.get('address') ?? '').trim();
  const deep = url.searchParams.get('deep') === '1';

  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'Provide ?address=0x… (Robinhood Chain, id 4663)' }));
  }

  // Deep katman: beta'da ücretsiz (varsayılan). DEEP_ACCESS=x402 verildiğinde
  // ödeme doğrulaması entegre edilene kadar katman kapalıdır — imzasız bir
  // header'ı ödeme saymak sahte kapı olurdu, onu yapmıyoruz.
  if (deep && (process.env.DEEP_ACCESS ?? 'free') !== 'free') {
    res.statusCode = 402;
    res.setHeader('content-type', 'application/json');
    return res.end(
      JSON.stringify({
        error: 'Payment required for the deep evidence tier.',
        accepts: [{ scheme: 'exact', network: 'base', asset: 'USDC', amountUsd: 0.01, payTo: process.env.X402_PAYTO ?? null }],
        hint: 'The graded summary (without deep=1) stays free.',
      })
    );
  }

  const key = `${address.toLowerCase()}:${deep}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) {
    res.setHeader('content-type', 'application/json');
    res.setHeader('x-loupe-cache', 'hit');
    return res.end(JSON.stringify(hit.body));
  }

  try {
    const report = await inspect(address);
    const body = deep ? report : summarise(report);
    cache.set(key, { at: Date.now(), body });
    res.setHeader('content-type', 'application/json');
    res.setHeader('cache-control', 'public, max-age=60');
    res.end(JSON.stringify(body));
  } catch (e) {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: e.message }));
  }
}
