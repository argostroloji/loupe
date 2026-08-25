// Ağsız testler: PACK fixture'ı referans regresyon, artı derece kurallarının
// ve proxy tespitinin birim testleri. `npm test` ile koşar, bağımlılık yok.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildReport } from '../src/report.js';
import { runChecks } from '../src/checks.js';
import { grade } from '../src/grade.js';

const fixture = JSON.parse(
  fs.readFileSync(new URL('../fixtures/pack.json', import.meta.url), 'utf8')
);
const clone = () => structuredClone(fixture);
const byId = (report, id) => report.checks.find((c) => c.id === id);

let failed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`ok    ${name}`);
  } catch (e) {
    failed++;
    console.error(`FAIL  ${name}\n      ${e.message}`);
  }
}

// --- Fixture regresyonu: PACK sayıları CLAUDE.md'deki referansla birebir ---

test('PACK fixture grades VVS with score 84', () => {
  const r = buildReport(clone());
  assert.equal(r.verdict.grade, 'VVS');
  assert.equal(r.verdict.score, 84);
});

test('PACK fixture check statuses match the reference', () => {
  const r = buildReport(clone());
  const expected = {
    verified: 'clean',
    authority: 'clean',
    supply: 'clean',
    liquidity: 'clean',
    reserve: 'note',
    concentration: 'flaw',
    insiders: 'clean',
    age: 'clean',
  };
  for (const [id, status] of Object.entries(expected)) {
    assert.equal(byId(r, id).status, status, `check ${id}`);
  }
});

test('PACK concentration: largest wallet ~5.84%, EIP-7702 wallet not misread as a pool', () => {
  const r = buildReport(clone());
  const c = byId(r, 'concentration');
  assert.ok(c.evidence.top1 > 5.8 && c.evidence.top1 < 5.9, `top1 was ${c.evidence.top1}`);
});

test('PACK pool reserve ~8.3% of supply', () => {
  const r = buildReport(clone());
  const c = byId(r, 'reserve');
  assert.ok(c.evidence.share > 8.2 && c.evidence.share < 8.4, `share was ${c.evidence.share}`);
});

test('PACK insider cliff resolves to 2026-09-11', () => {
  const r = buildReport(clone());
  const c = byId(r, 'insiders');
  assert.ok(c.evidence.cliff.startsWith('2026-09-11'), c.evidence.cliff);
});

// --- Yapısal tavan kuralları ---

test('unverified contract locks the grade to I regardless of score', () => {
  const raw = clone();
  raw.contract.is_verified = false;
  delete raw.contract.source_code;
  const r = buildReport(raw);
  assert.equal(byId(r, 'verified').status, 'severe');
  assert.equal(r.verdict.grade, 'I');
});

test('mint() in the ABI locks the grade to I', () => {
  const raw = clone();
  raw.contract.abi.push({ type: 'function', name: 'mint' });
  const r = buildReport(raw);
  assert.equal(byId(r, 'supply').status, 'severe');
  assert.equal(r.verdict.grade, 'I');
});

test('setMaxWallet is treated as a critical power', () => {
  const raw = clone();
  raw.contract.abi.push({ type: 'function', name: 'setMaxWallet' });
  const r = buildReport(raw);
  assert.equal(byId(r, 'authority').status, 'severe');
  assert.equal(r.verdict.grade, 'I');
});

// --- Proxy tespiti ---

test('upgradeable proxy (proxy_type) is severe and locks the grade to I', () => {
  const raw = clone();
  raw.contract.proxy_type = 'eip1967';
  raw.contract.implementations = [{ address: '0x1111111111111111111111111111111111111111' }];
  const r = buildReport(raw);
  const c = byId(r, 'authority');
  assert.equal(c.status, 'severe');
  assert.match(c.detail, /proxy/i);
  assert.equal(r.verdict.grade, 'I');
});

test('proxy detected via EIP-1967 storage slot alone is also severe', () => {
  const raw = clone();
  raw.onchain.proxyImplementation = '0x2222222222222222222222222222222222222222';
  const r = buildReport(raw);
  assert.equal(byId(r, 'authority').status, 'severe');
  assert.equal(r.verdict.grade, 'I');
});

test('minimal proxy (eip1167 clone) without implementation ABI is unknown, not clean', () => {
  const raw = clone();
  raw.contract.proxy_type = 'eip1167';
  delete raw.contract.abi;
  const r = buildReport(raw);
  assert.equal(byId(r, 'authority').status, 'unknown');
});

test('verified proxy with unverified implementation is severe on source code', () => {
  const raw = clone();
  raw.contract.proxy_type = 'eip1167';
  raw.implementation = {
    address: '0x3333333333333333333333333333333333333333',
    contract: { is_verified: false },
  };
  const r = buildReport(raw);
  assert.equal(byId(r, 'verified').status, 'severe');
  assert.equal(r.verdict.grade, 'I');
});

// --- unknown asla clean değildir ---

test('missing ABI makes authority unknown and costs the grade', () => {
  const raw = clone();
  delete raw.contract.abi;
  const r = buildReport(raw);
  assert.equal(byId(r, 'authority').status, 'unknown');
  assert.notEqual(r.verdict.grade, 'FL');
  assert.ok(r.verdict.score < 84, `score was ${r.verdict.score}`);
});

test('missing pair dates make age unknown instead of "less than a day old"', () => {
  const raw = clone();
  for (const p of raw.pairs) delete p.pairCreatedAt;
  const r = buildReport(raw);
  assert.equal(byId(r, 'age').status, 'unknown');
});

test('explorer outage (no contract, no meta) is unknown, not an accusation', () => {
  const raw = clone();
  raw.contract = null;
  raw.meta = null;
  const r = buildReport(raw);
  assert.equal(byId(r, 'verified').status, 'unknown');
  assert.equal(byId(r, 'supply').status, 'unknown');
  assert.equal(byId(r, 'authority').status, 'unknown');
  // Üç unknown puanı düşürür ama yapısal severe olmadığı için I basmaz.
  assert.notEqual(r.verdict.grade, 'I');
});

test('addresses endpoint is_verified backs up a failed smart-contracts fetch', () => {
  const raw = clone();
  raw.contract = null;
  raw.meta = { is_verified: true, is_contract: true };
  const r = buildReport(raw);
  assert.equal(byId(r, 'verified').status, 'clean');
  assert.equal(byId(r, 'authority').status, 'unknown');
});

test('bytecode scan backs up a missing ABI: clean scan is a note, not clean', () => {
  const raw = clone();
  delete raw.contract.abi;
  raw.onchain.codeScan = { critical: [], ownership: [] };
  const r = buildReport(raw);
  assert.equal(byId(r, 'authority').status, 'note');
  assert.equal(byId(r, 'supply').status, 'note');
});

test('bytecode scan finding mint selector locks the grade to I', () => {
  const raw = clone();
  delete raw.contract.abi;
  raw.onchain.codeScan = { critical: ['mint(address,uint256)'], ownership: [] };
  const r = buildReport(raw);
  assert.equal(byId(r, 'authority').status, 'severe');
  assert.equal(byId(r, 'supply').status, 'severe');
  assert.equal(r.verdict.grade, 'I');
});

test('centrally issued assets (USDG) get an N/A profile instead of a grade', () => {
  const raw = clone();
  raw.address = '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168'; // USDG
  const r = buildReport(raw);
  assert.equal(r.verdict.grade, 'NA');
  assert.equal(r.verdict.profile, 'central-issuer');
  assert.match(r.verdict.headline, /Paxos/);
  assert.equal(r.checks.length, 8); // kontroller yine raporlanır
});

test('a transient explorer outage (bytecode notes) cannot drop a grade band', () => {
  // CASHCAT vakası: 3 flaw + 1 note ile SI (52); ABI düşüp bytecode notları
  // geldiğinde de SI kalmalı — yapısal çarpan uygulanırsa I'ya düşüyordu.
  const base = [
    { id: 'verified', title: 'V', status: 'clean' },
    { id: 'liquidity', title: 'L', status: 'flaw' },
    { id: 'reserve', title: 'R', status: 'flaw' },
    { id: 'concentration', title: 'C', status: 'flaw' },
    { id: 'insiders', title: 'I', status: 'clean' },
    { id: 'age', title: 'A', status: 'note' },
  ];
  const withAbi = grade([
    ...base,
    { id: 'authority', title: 'P', status: 'clean' },
    { id: 'supply', title: 'S', status: 'clean' },
  ]);
  const withoutAbi = grade([
    ...base,
    { id: 'authority', title: 'P', status: 'note', evidence: { source: 'bytecode' } },
    { id: 'supply', title: 'S', status: 'note', evidence: { source: 'bytecode' } },
  ]);
  assert.equal(withAbi.grade, 'SI');
  assert.equal(withoutAbi.grade, 'SI', `dropped to ${withoutAbi.grade} (${withoutAbi.score})`);
});

// --- grade() birim kuralları ---

test('FL requires every single check to be clean', () => {
  const clean = Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, title: `C${i}`, status: 'clean' }));
  assert.equal(grade(clean).grade, 'FL');
  const oneNote = structuredClone(clean);
  oneNote[7].status = 'note';
  assert.notEqual(grade(oneNote).grade, 'FL');
});

test('non-structural severe caps the grade at SI', () => {
  const checks = Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, title: `C${i}`, status: 'clean' }));
  checks[7] = { id: 'liquidity', title: 'Liquidity', status: 'severe' };
  const g = grade(checks);
  assert.ok(['SI', 'I'].includes(g.grade), g.grade);
});

// --- sonuç ---

if (failed) {
  console.error(`\n${failed} test(s) failed`);
  process.exit(1);
}
console.log('\nall tests passed');
