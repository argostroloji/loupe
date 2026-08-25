import { collect } from './sources.js';
import { readOnchain } from './rpc.js';
import { runChecks, shape } from './checks.js';
import { grade } from './grade.js';
import { LOCKER_HINTS } from './constants.js';

// Ham veriden rapora. Fixture ile de çalışsın diye ağ çağrısı ayrı tutuldu.
export function buildReport(raw) {
  const { shaped, checks } = runChecks(raw);
  const verdict = grade(checks);
  return {
    address: raw.address,
    chain: 'robinhood',
    token: { name: shaped.name, symbol: shaped.symbol, holders: shaped.holdersCount },
    market: {
      priceUsd: shaped.priceUsd,
      fdvUsd: shaped.fdv,
      liquidityUsd: shaped.liquidityUsd,
      volume24hUsd: shaped.volume24,
      pools: shaped.pairs.length,
    },
    verdict,
    checks,
    fetchedAt: raw.fetchedAt ?? new Date().toISOString(),
    disclaimer:
      'Loupe reports observable on-chain facts. It is not an audit, not an endorsement, and not financial advice.',
  };
}

export async function inspect(address, opts = {}) {
  const raw = await collect(address);
  if (!raw.token) {
    throw new Error(`No token found at ${address} on Robinhood Chain.`);
  }
  // Kilit kontratlarını önce isimden bulup RPC'de onlara soruyoruz.
  const pre = shape(raw);
  const lockers = pre.holders
    .filter((h) => LOCKER_HINTS.some((hint) => (h.name ?? '').includes(hint)))
    .map((h) => h.hash);

  raw.onchain = await readOnchain(address, { ...opts, lockers });
  raw.now = Date.now();
  return buildReport(raw);
}
