// Kalibrasyon taraması: zincirden token listesini çek, merkezî ihraçlıları
// ayıkla, her birini muayene et, tek satırlık özet tablo bas.
//   RPC_URL=... node scripts/calibrate.js [adet]

import { inspect } from '../src/report.js';
import { getJson } from '../src/sources.js';
import { BLOCKSCOUT, CENTRAL_ISSUERS } from '../src/constants.js';

const LIMIT = Number(process.argv[2] ?? 10);

const list = await getJson(`${BLOCKSCOUT}/api/v2/tokens?type=ERC-20`);
const targets = (list.items ?? [])
  .map((t) => ({ address: t.address_hash ?? t.address, symbol: t.symbol, holders: Number(t.holders_count ?? 0) }))
  .filter((t) => t.address && !CENTRAL_ISSUERS.has(t.address.toLowerCase()))
  .slice(0, LIMIT);

console.log(`\n${'SYMBOL'.padEnd(10)} ${'GRADE'.padEnd(6)} ${'SCORE'.padEnd(6)} ${'HOLDERS'.padEnd(9)} WORST FINDINGS`);
console.log('-'.repeat(100));

for (const t of targets) {
  try {
    const r = await inspect(t.address);
    const bad = r.checks
      .filter((c) => c.status !== 'clean')
      .map((c) => `${c.title}:${c.status}`)
      .join(', ') || '—';
    console.log(
      `${(r.token.symbol ?? t.symbol).padEnd(10)} ${String(r.verdict.label ?? r.verdict.grade).padEnd(6)} ${String(r.verdict.score ?? '—').padEnd(6)} ${String(r.token.holders).padEnd(9)} ${bad}`
    );
  } catch (e) {
    console.log(`${t.symbol.padEnd(10)} ${'ERR'.padEnd(6)} ${''.padEnd(6)} ${String(t.holders).padEnd(9)} ${e.message.slice(0, 60)}`);
  }
}
console.log('');
