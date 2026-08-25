// Sekiz kontrol. Yorumlar Türkçe, kullanıcıya giden metinler İngilizce —
// çünkü çıktı Bankr kataloğunda ve global kitlede görünecek.
//
// Her kontrol aynı şekli döner:
//   { id, title, status, detail, evidence }
// status: 'clean' | 'note' | 'flaw' | 'severe' | 'unknown'
// 'unknown' asla 'clean' sayılmaz — veri yoksa bunu açıkça söyleriz.

import {
  AMM_ADDRESSES,
  BURN_ADDRESSES,
  LOCKER_HINTS,
  SMART_WALLET_HINTS,
  AUTHORITY_FUNCTIONS,
} from './constants.js';

const pct = (part, whole) => (whole === 0n ? 0 : Number((part * 10000n) / whole) / 100);
const fmt = (n, d = 2) => Number(n).toLocaleString('en-US', { maximumFractionDigits: d });

function classify(holder) {
  const hash = (holder.address?.hash ?? holder.address ?? '').toLowerCase();
  const name = (holder.address?.name ?? '').toLowerCase();
  const isContract = Boolean(holder.address?.is_contract);

  if (BURN_ADDRESSES.has(hash)) return { kind: 'burn', hash, name };
  if (AMM_ADDRESSES.has(hash)) return { kind: 'amm', hash, name: AMM_ADDRESSES.get(hash) };
  if (LOCKER_HINTS.some((h) => name.includes(h))) return { kind: 'locker', hash, name };
  // EIP-7702 ile yükseltilmiş cüzdanlar explorer'da kontrat görünür.
  // Bunları havuz/kilit sanıp yoğunlaşmadan düşersek balinayı kaçırırız.
  if (SMART_WALLET_HINTS.some((h) => name.includes(h))) return { kind: 'wallet', hash, name };
  return { kind: isContract ? 'contract' : 'wallet', hash, name };
}

export function shape(raw) {
  const decimals = Number(raw.token?.decimals ?? 18);
  const totalSupply = BigInt(raw.token?.total_supply ?? '0');
  const holders = (raw.holders ?? []).map((h) => ({
    ...classify(h),
    value: BigInt(h.value ?? '0'),
  }));

  const sumBy = (kind) => holders.filter((h) => h.kind === kind).reduce((a, h) => a + h.value, 0n);

  const pairs = raw.pairs ?? [];
  const liquidityUsd = pairs.reduce((a, p) => a + (p.liquidity?.usd ?? 0), 0);
  const volume24 = pairs.reduce((a, p) => a + (p.volume?.h24 ?? 0), 0);
  const fdv = pairs.length ? Math.max(...pairs.map((p) => p.fdv ?? 0)) : 0;
  const priceUsd = pairs.length ? Number(pairs[0].priceUsd ?? 0) : 0;
  // Tarihi olmayan çiftler yaş hesabına girmez; hiçbirinde tarih yoksa
  // yaş kontrolü 'unknown' döner — "sıfır günlük" diye yanlış alarm vermeyiz.
  const datedPairs = pairs.filter((p) => p.pairCreatedAt);
  const oldestPair = datedPairs.length
    ? Math.min(...datedPairs.map((p) => p.pairCreatedAt))
    : null;

  return {
    symbol: raw.token?.symbol ?? '?',
    name: raw.token?.name ?? 'Unknown token',
    address: raw.address,
    decimals,
    totalSupply,
    holders,
    holdersCount: Number(raw.token?.holders_count ?? raw.token?.holders ?? 0),
    poolHeld: sumBy('amm'),
    burnHeld: sumBy('burn'),
    lockerHeld: sumBy('locker'),
    pairs,
    liquidityUsd,
    volume24,
    fdv,
    priceUsd,
    oldestPair,
    contract: raw.contract,
    meta: raw.meta ?? null,
    implementation: raw.implementation ?? null,
    onchain: raw.onchain ?? {},
    now: raw.now ?? Date.now(),
  };
}

// Proxy ve implementation ABI'sini tek yerden okumak için yardımcılar.
function proxyInfo(s) {
  const type =
    s.contract?.proxy_type ??
    (s.onchain.proxyImplementation ? 'eip1967 (storage slot)' : null);
  const hasProxy = Boolean(type) || (s.contract?.implementations?.length ?? 0) > 0;
  // EIP-1167 klonları değiştirilemez — yükseltilebilir proxy değildir.
  const clone = /1167|clone|minimal/i.test(type ?? '');
  return { hasProxy, type: type ?? 'proxy', clone };
}

function fnNames(s) {
  const names = new Set();
  let any = false;
  for (const abi of [s.contract?.abi, s.implementation?.contract?.abi]) {
    if (!Array.isArray(abi)) continue;
    any = true;
    for (const x of abi) if (x.type === 'function') names.add(x.name);
  }
  return { names, any };
}

// Yakma toplam arzı düşürdüğü için bugünkü arz genesis'i göstermez.
// En yakın yuvarlak sayıya yaslayıp çıkarım yapıyoruz ve bunu etiketliyoruz.
function inferGenesis(totalSupply, decimals) {
  const units = Number(totalSupply) / 10 ** decimals;
  for (const c of [1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12]) {
    if (units <= c && units >= c * 0.5) return { genesis: c, inferred: true };
  }
  return { genesis: units, inferred: false };
}

const check = (id, title, status, detail, evidence = {}) => ({ id, title, status, detail, evidence });

// 1 — Kaynak kod doğrulanmış mı? Proxy'de asıl kod implementation'dadır;
// proxy doğrulanmış ama implementation doğrulanmamışsa canlı mantık okunamaz.
export function checkVerified(s) {
  // smart-contracts ucu düşebilir (canlıda 500 gördük). Veri gelmemesi
  // "doğrulanmamış" suçlaması değildir — addresses ucundaki is_verified
  // yedek kaynaktır; o da yoksa 'unknown' deriz.
  const verified =
    (s.contract?.is_verified ?? Boolean(s.contract?.source_code)) || s.meta?.is_verified === true;
  if (!verified) {
    if (!s.contract && s.meta?.is_verified === undefined) {
      return check('verified', 'Source code', 'unknown', 'Explorer did not return contract data — verification status unknown.');
    }
    return check('verified', 'Source code', 'severe', 'Contract is not verified — nobody can read what it does.');
  }
  if (s.implementation?.contract && s.implementation.contract.is_verified === false) {
    return check(
      'verified',
      'Source code',
      'severe',
      'Proxy is verified but its implementation is not — the live logic is unreadable.'
    );
  }
  return check(
    'verified',
    'Source code',
    'clean',
    `Verified${s.contract?.compiler_version ? ` (${s.contract.compiler_version})` : ''}.`
  );
}

// 2 — Kimde hangi yetki var?
export function checkAuthority(s) {
  const proxy = proxyInfo(s);

  // Yükseltilebilir proxy = canlı admin key. ABI ne derse desin mantık
  // komple değiştirilebilir; isim taramasıyla aklanamaz.
  if (proxy.hasProxy && !proxy.clone) {
    // Orbit köprüsünün standart deploy imzası: kürasyon listesinde olmayan
    // köprü tokenlarında dereceyi düşürmeyi sürdürürüz (isteyen sahte
    // bridgeMint ekleyebilir) ama okuyucuya bağlamı söyleriz.
    const { names: pNames } = fnNames(s);
    const bridgeSig = pNames.has('bridgeMint') || pNames.has('l2Gateway');
    return check(
      'authority',
      'Privileged functions',
      'severe',
      `Upgradeable proxy (${proxy.type}) — the admin can replace the entire token logic.${
        bridgeSig
          ? ' Bridge functions (bridgeMint/l2Gateway) present — this may be a canonical bridge deployment; if so, judge the asset on its origin chain.'
          : ''
      }`,
      { proxy: proxy.type, bridgeSignature: bridgeSig, implementation: s.implementation?.address ?? s.onchain.proxyImplementation ?? null }
    );
  }

  const { names, any } = fnNames(s);
  if (!any) {
    // ABI yoksa bytecode dispatcher taraması (RPC) ikinci şanstır.
    const scan = s.onchain.codeScan;
    if (scan && !proxy.hasProxy) {
      if (scan.critical.length) {
        return check(
          'authority',
          'Privileged functions',
          'severe',
          `Bytecode exposes critical selectors: ${scan.critical.join(', ')}.`,
          { critical: scan.critical, source: 'bytecode' }
        );
      }
      const ownerAddr0 = s.onchain.owner?.toLowerCase();
      const renounced0 = ownerAddr0 && BURN_ADDRESSES.has(ownerAddr0);
      if (scan.ownership.length && !renounced0) {
        return check(
          'authority',
          'Privileged functions',
          'flaw',
          `Bytecode exposes ownership selectors: ${scan.ownership.join(', ')}${ownerAddr0 ? ` · owner ${ownerAddr0}` : ''}.`,
          { ownership: scan.ownership, owner: ownerAddr0 ?? null, source: 'bytecode' }
        );
      }
      return check(
        'authority',
        'Privileged functions',
        'note',
        'No known admin selectors in the bytecode (source ABI unavailable — scan covers known selectors only).',
        { source: 'bytecode' }
      );
    }
    return check(
      'authority',
      'Privileged functions',
      'unknown',
      proxy.hasProxy
        ? 'Minimal proxy and no implementation ABI — could not scan for admin powers.'
        : 'ABI unavailable — could not scan for admin powers.'
    );
  }
  const critical = AUTHORITY_FUNCTIONS.critical.filter((f) => names.has(f));
  const ownership = AUTHORITY_FUNCTIONS.ownership.filter((f) => names.has(f));

  const ownerAddr = s.onchain.owner?.toLowerCase();
  const renounced = ownerAddr && BURN_ADDRESSES.has(ownerAddr);

  if (critical.length) {
    return check(
      'authority',
      'Privileged functions',
      'severe',
      `Critical powers present: ${critical.join(', ')}.`,
      { critical, ownership }
    );
  }
  if (ownership.length && !renounced) {
    // Owner okunamadıysa muhafazakâr kalırız ama nedenini de söyleriz.
    const ownerNote = ownerAddr
      ? ` · owner ${ownerAddr}`
      : ' · owner unread — set RPC_URL to confirm a renounce';
    return check(
      'authority',
      'Privileged functions',
      'flaw',
      `Ownership functions still present: ${ownership.join(', ')}${ownerNote}.`,
      { ownership, owner: ownerAddr ?? null }
    );
  }
  return check(
    'authority',
    'Privileged functions',
    'clean',
    renounced ? 'Ownership renounced to the zero address.' : 'No owner, mint, pause or upgrade path.'
  );
}

// 3 — Arz bütünlüğü. Proxy varsa implementation ABI'si de taranır.
export function checkSupply(s) {
  const { names, any } = fnNames(s);
  const { genesis, inferred } = inferGenesis(s.totalSupply, s.decimals);
  const current = Number(s.totalSupply) / 10 ** s.decimals;
  const burnedPct = genesis > 0 ? ((genesis - current) / genesis) * 100 : 0;

  if (names.has('mint')) {
    return check('supply', 'Supply', 'severe', 'Contract exposes mint() — supply can be inflated.');
  }
  // ABI hiç yoksa mint taranamamıştır; "sabit arz" diyemeyiz. Bytecode
  // taraması varsa onun sonucuna göre konuşuruz.
  if (!any) {
    const scan = s.onchain.codeScan;
    if (scan) {
      const mints = scan.critical.filter((f) => f.startsWith('mint('));
      if (mints.length) {
        return check('supply', 'Supply', 'severe', `Bytecode exposes ${mints.join(', ')} — supply can be inflated.`);
      }
      return check(
        'supply',
        'Supply',
        'note',
        `No mint selector in the bytecode (source ABI unavailable). ${fmt(current, 0)} in circulation today.`,
        { genesis, current, burnedPct, inferred, source: 'bytecode' }
      );
    }
    return check(
      'supply',
      'Supply',
      'unknown',
      `ABI unavailable — cannot rule out a mint path. ${fmt(current, 0)} in circulation today.`,
      { genesis, current, burnedPct, inferred }
    );
  }
  const detail = inferred
    ? `Fixed supply, no mint. ${fmt(current, 0)} today; ${fmt(burnedPct)}% burned versus an assumed ${fmt(genesis, 0)} genesis.`
    : `Fixed supply, no mint: ${fmt(current, 0)}.`;
  return check('supply', 'Supply', 'clean', detail, { genesis, current, burnedPct, inferred });
}

// 4 — Likidite derinliği.
export function checkLiquidity(s) {
  if (!s.pairs.length) {
    return check('liquidity', 'Liquidity', 'severe', 'No trading pair found.');
  }
  const ratio = s.fdv > 0 ? (s.liquidityUsd / s.fdv) * 100 : 0;
  const base = `$${fmt(s.liquidityUsd, 0)} across ${s.pairs.length} pool${s.pairs.length > 1 ? 's' : ''} — ${fmt(ratio)}% of FDV.`;
  if (s.liquidityUsd < 10_000 || ratio < 3) {
    return check('liquidity', 'Liquidity', 'severe', `${base} Far too thin to exit.`, { ratio });
  }
  if (ratio < 10) {
    return check('liquidity', 'Liquidity', 'flaw', `${base} A mid-size sell moves the price hard.`, { ratio });
  }
  return check('liquidity', 'Liquidity', 'clean', base, { ratio });
}

// 5 — İmza kontrolümüz. "Likidite kilitli" iddiası LP pozisyonunu anlatır;
// havuzdaki token miktarı alımlarla boşalır. Farkı burada gösteriyoruz.
export function checkPoolReserve(s) {
  if (s.poolHeld === 0n) {
    return check('reserve', 'Pool reserve', 'unknown', 'Could not locate pool balances (unrecognised AMM).');
  }
  const share = pct(s.poolHeld, s.totalSupply);
  const { genesis, inferred } = inferGenesis(s.totalSupply, s.decimals);
  const inPool = Number(s.poolHeld) / 10 ** s.decimals;
  const genesisShare = genesis > 0 ? (inPool / genesis) * 100 : 0;

  let detail = `${fmt(share)}% of supply sits in the pools.`;
  if (inferred) {
    detail += ` That is ${fmt(genesisShare)}% of genesis supply — a locked LP position does not mean the tokens are still in it.`;
  }
  const status = share < 5 ? 'flaw' : share < 15 ? 'note' : 'clean';
  return check('reserve', 'Pool reserve', status, detail, { share, genesisShare, inferred });
}

// 6 — Yoğunlaşma.
export function checkConcentration(s) {
  const wallets = s.holders
    .filter((h) => h.kind === 'wallet' || h.kind === 'contract')
    .sort((a, b) => (b.value > a.value ? 1 : -1));
  if (!wallets.length) {
    return check('concentration', 'Concentration', 'unknown', 'Holder list unavailable.');
  }
  const top1 = pct(wallets[0].value, s.totalSupply);
  const top10 = pct(wallets.slice(0, 10).reduce((a, h) => a + h.value, 0n), s.totalSupply);
  // Kimliği çözülemeyen kontratlar cüzdan sayılır (muhafazakâr taraf) —
  // ama okuyucu bunun bir varsayım olduğunu görmeli.
  const unidentified = wallets.slice(0, 10).filter((h) => h.kind === 'contract').length;
  let detail = `Largest wallet ${fmt(top1)}%, top 10 wallets ${fmt(top10)}% (pools and burns excluded)${s.holdersCount ? ` · ${fmt(s.holdersCount, 0)} holders` : ''}.`;
  if (unidentified) {
    detail += ` Includes ${unidentified} unidentified contract${unidentified > 1 ? 's' : ''} counted as wallets.`;
  }

  if (top1 >= 10 || top10 >= 45) return check('concentration', 'Concentration', 'severe', detail, { top1, top10 });
  if (top1 >= 5 || top10 >= 30) return check('concentration', 'Concentration', 'flaw', detail, { top1, top10 });
  if (top1 >= 3 || top10 >= 20) return check('concentration', 'Concentration', 'note', detail, { top1, top10 });
  return check('concentration', 'Concentration', 'clean', detail, { top1, top10 });
}

// 7 — İçeriden arz ve açılış takvimi.
export function checkInsiderSchedule(s) {
  const lockers = s.holders.filter((h) => h.kind === 'locker');
  if (!lockers.length) {
    return check(
      'insiders',
      'Insider supply',
      'note',
      'No vesting or lock contract detected — the team allocation is either absent or sitting in a plain wallet.'
    );
  }
  const total = lockers.reduce((a, h) => a + h.value, 0n);
  const share = pct(total, s.totalSupply);
  const cliff = s.onchain.cliffAt ? new Date(s.onchain.cliffAt * 1000) : null;
  const daysToCliff = cliff ? Math.round((cliff - s.now) / 86400000) : null;

  let detail = `${fmt(share)}% of supply in ${lockers.length} lock contract${lockers.length > 1 ? 's' : ''} (${lockers
    .map((l) => l.name || l.hash.slice(0, 10))
    .join(', ')}).`;
  if (cliff) {
    detail +=
      daysToCliff > 0
        ? ` Cliff unlocks ${cliff.toISOString().slice(0, 10)} — ${daysToCliff} days out.`
        : ` Cliff passed ${cliff.toISOString().slice(0, 10)}; supply is unlocking.`;
  }
  const status = share >= 20 ? 'flaw' : daysToCliff !== null && daysToCliff <= 14 ? 'note' : 'clean';
  return check('insiders', 'Insider supply', status, detail, {
    share,
    cliff: cliff?.toISOString(),
    daysToCliff,
  });
}

// 8 — Yaş ve devir hızı.
export function checkAgeTurnover(s) {
  if (!s.oldestPair) {
    return check('age', 'Age and turnover', 'unknown', 'Pool age unavailable.');
  }
  const ageDays = (s.now - s.oldestPair) / 86400000;
  const turnover = s.liquidityUsd > 0 ? s.volume24 / s.liquidityUsd : 0;
  const detail = `${fmt(ageDays, 1)} days old · $${fmt(s.volume24, 0)} 24h volume, ${fmt(turnover)}× liquidity.`;

  if (ageDays < 1) return check('age', 'Age and turnover', 'flaw', `${detail} Less than a day old.`, { ageDays, turnover });
  if (turnover > 5) return check('age', 'Age and turnover', 'note', `${detail} Churning fast.`, { ageDays, turnover });
  return check('age', 'Age and turnover', 'clean', detail, { ageDays, turnover });
}

export const ALL_CHECKS = [
  checkVerified,
  checkAuthority,
  checkSupply,
  checkLiquidity,
  checkPoolReserve,
  checkConcentration,
  checkInsiderSchedule,
  checkAgeTurnover,
];

export function runChecks(raw) {
  const shaped = shape(raw);
  return { shaped, checks: ALL_CHECKS.map((fn) => fn(shaped)) };
}
