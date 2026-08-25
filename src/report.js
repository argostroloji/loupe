import { collect } from './sources.js';
import { readOnchain } from './rpc.js';
import { runChecks, shape } from './checks.js';
import { grade } from './grade.js';
import { LOCKER_HINTS, CENTRAL_ISSUERS } from './constants.js';

// Ham veriden rapora. Fixture ile de çalışsın diye ağ çağrısı ayrı tutuldu.
export function buildReport(raw) {
  const { shaped, checks } = runChecks(raw);
  let verdict = grade(checks);

  // Merkezî ihraçlı varlıklarda derece uygulanmaz: mint/pause/upgrade bu
  // sınıfın doğasıdır ve "I — hepsini kaybedebilirsin" etiketi yanıltır.
  // Kontroller yine raporlanır — bilgi doğru, sadece skala uygulanmaz.
  const issuer = CENTRAL_ISSUERS.get((raw.address ?? '').toLowerCase());
  if (issuer) {
    verdict = {
      grade: 'NA',
      score: null,
      label: 'N/A',
      name: 'Centrally issued asset',
      blurb: 'The clarity scale grades launch tokens and is not applied to issuer-controlled assets.',
      headline: `${issuer.class[0].toUpperCase()}${issuer.class.slice(1)} issued by ${issuer.issuer}. Mint, pause and upgrade powers are inherent to this design — the clarity scale is not applied.`,
      profile: 'central-issuer',
      issuer,
      flaws: [],
      unknowns: [],
    };
  }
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
  // Kontrat verisi derecenin belkemiği; explorer anlık düştüyse bir tur daha
  // dene — ABI'siz rapor gereksiz yere sert çıkar.
  if (!raw.contract) {
    const { fetchContract } = await import('./sources.js');
    raw.contract = await fetchContract(address);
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
