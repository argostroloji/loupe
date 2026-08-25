// Zincirdeki ERC-20 listesi — ana sayfadaki "browse" tablosunu besler.
//   GET /api/tokens
// Blockscout'tan 2 sayfa çekilir, alanlar kırpılır, 5 dk bellekte tutulur.
// Derece burada hesaplanmaz: 100 token × 5 istek explorer'ı döver; derece
// kullanıcı bir satırı açınca /api/check üzerinden gelir.

import { getJson } from '../src/sources.js';
import { BLOCKSCOUT } from '../src/constants.js';

let cache = null;
const TTL_MS = 5 * 60_000;

async function fetchTokenList() {
  const items = [];
  let qs = '?type=ERC-20';
  for (let page = 0; page < 2; page++) {
    let data;
    try {
      data = await getJson(`${BLOCKSCOUT}/api/v2/tokens${qs}`);
    } catch {
      break;
    }
    items.push(...(data.items ?? []));
    const next = data.next_page_params;
    if (!next) break;
    qs = `?type=ERC-20&${new URLSearchParams(
      Object.entries(next).map(([k, v]) => [k, String(v)])
    ).toString()}`;
  }
  return items
    .map((t) => ({
      address: t.address_hash ?? t.address ?? null,
      name: t.name ?? '?',
      symbol: t.symbol ?? '?',
      holders: Number(t.holders_count ?? t.holders ?? 0),
      volume24hUsd: t.volume_24h != null ? Number(t.volume_24h) : null,
      marketCapUsd: t.circulating_market_cap != null ? Number(t.circulating_market_cap) : null,
      icon: t.icon_url ?? null,
    }))
    .filter((t) => t.address);
}

export default async function handler(req, res) {
  if (cache && Date.now() - cache.at < TTL_MS) {
    res.setHeader('content-type', 'application/json');
    res.setHeader('x-loupe-cache', 'hit');
    return res.end(JSON.stringify(cache.body));
  }
  try {
    const tokens = await fetchTokenList();
    if (!tokens.length) throw new Error('Explorer returned no tokens.');
    const body = { chain: 'robinhood', count: tokens.length, tokens, fetchedAt: new Date().toISOString() };
    cache = { at: Date.now(), body };
    res.setHeader('content-type', 'application/json');
    res.setHeader('cache-control', 'public, max-age=300');
    res.end(JSON.stringify(body));
  } catch (e) {
    res.statusCode = 502;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ error: e.message }));
  }
}
