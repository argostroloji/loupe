// Veri kaynakları: Blockscout (zincir) + Dexscreener (piyasa).
// Hepsi salt-okunur ve anahtarsız. Hiçbir yerde kullanıcı fonu tutulmuyor.

import { BLOCKSCOUT, DEXSCREENER, DEXSCREENER_CHAIN } from './constants.js';

const UA = { 'user-agent': 'loupe/0.1 (+https://loupe.xyz)' };

// Robinhood Blockscout'u aralıklı 500 atıyor (canlıda ölçüldü: ~her iki
// istekten biri) — tek retry yetmiyor, üç deniyoruz.
export async function getJson(url, { timeoutMs = 8000, retries = 3 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { headers: UA, signal: ctrl.signal });
      if (!res.ok) {
        const err = new Error(`${res.status} ${res.statusText} — ${url}`);
        err.status = res.status;
        throw err;
      }
      return await res.json();
    } catch (e) {
      // Geçici hatalarda (429/5xx/timeout) bir kez daha dene; 404 kesindir.
      const transient = e.status !== 404;
      if (!transient || attempt >= retries) throw e;
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    } finally {
      clearTimeout(t);
    }
  }
}

// Bulunamayan kaynak hatayı patlatmaz; null döner ve ilgili kontrol
// "veri yok" olarak işaretlenir. Eksik veriyi temiz sonuç saymıyoruz.
async function soft(promise) {
  try {
    return await promise;
  } catch (e) {
    if (e.status === 404) return null;
    return null;
  }
}

export async function fetchToken(address) {
  return soft(getJson(`${BLOCKSCOUT}/api/v2/tokens/${address}`));
}

// Blockscout holder listesi sayfalıdır (50 kayıt/sayfa). Havuz ve kilit
// bakiyeleri ilk sayfanın dışında kalabilir; birkaç sayfa tarıyoruz.
export async function fetchHolders(address, { maxPages = 3 } = {}) {
  const items = [];
  let qs = '';
  for (let page = 0; page < maxPages; page++) {
    const data = await soft(getJson(`${BLOCKSCOUT}/api/v2/tokens/${address}/holders${qs}`));
    if (!data) break;
    items.push(...(data.items ?? []));
    const next = data.next_page_params;
    if (!next) break;
    qs = `?${new URLSearchParams(
      Object.entries(next).map(([k, v]) => [k, String(v)])
    ).toString()}`;
  }
  return items;
}

export async function fetchContract(address) {
  return soft(getJson(`${BLOCKSCOUT}/api/v2/smart-contracts/${address}`));
}

export async function fetchAddressMeta(address) {
  return soft(getJson(`${BLOCKSCOUT}/api/v2/addresses/${address}`));
}

// tokens/v1 bazen havuzların tamamını listelemiyor (canlıda 11 havuzlu PACK
// için tek pair döndüğünü gördük). İki ucu birleştirip pairAddress ile
// tekilleştiriyoruz — likidite toplamı eksik kalmasın.
export async function fetchPairs(address) {
  const [direct, search] = await Promise.all([
    soft(getJson(`${DEXSCREENER}/tokens/v1/${DEXSCREENER_CHAIN}/${address}`)),
    soft(getJson(`${DEXSCREENER}/latest/dex/search?q=${address}`)),
  ]);
  const merged = new Map();
  const add = (p) => {
    if (p?.chainId !== DEXSCREENER_CHAIN) return;
    const key = (p.pairAddress ?? JSON.stringify(p)).toLowerCase();
    if (!merged.has(key)) merged.set(key, p);
  };
  (Array.isArray(direct) ? direct : []).forEach(add);
  (search?.pairs ?? []).forEach(add);
  return [...merged.values()];
}

export async function collect(address) {
  const [token, holders, contract, meta, pairs] = await Promise.all([
    fetchToken(address),
    fetchHolders(address),
    fetchContract(address),
    fetchAddressMeta(address),
    fetchPairs(address),
  ]);

  // Proxy ise asıl mantık implementation'dadır — onun ABI'sini de çekmeden
  // yetki taraması yapılamaz. (Alan adı Blockscout sürümüne göre değişebiliyor.)
  let implementation = null;
  const implAddr =
    contract?.implementations?.[0]?.address ??
    contract?.implementations?.[0]?.address_hash ??
    null;
  if (implAddr) {
    implementation = { address: implAddr, contract: await fetchContract(implAddr) };
  }

  return {
    address,
    token,
    holders,
    contract,
    meta,
    pairs,
    implementation,
    fetchedAt: new Date().toISOString(),
  };
}
