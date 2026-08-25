#!/usr/bin/env node
// Kullanım:
//   node bin/loupe.js 0x0145...30b            → canlı zincirden
//   node bin/loupe.js --fixture fixtures/pack.json
//   node bin/loupe.js 0x... --json            → ham JSON

import fs from 'node:fs';
import { inspect } from '../src/report.js';
import { buildReport } from '../src/report.js';

const C = {
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  cyan: (s) => `\x1b[36m${s}\x1b[0m`,
};

const MARK = {
  clean: C.green('  ok  '),
  note: C.cyan(' note '),
  unknown: C.dim('  ??  '),
  flaw: C.yellow(' flaw '),
  severe: C.red('severe'),
};

const GRADE_COLOR = { FL: C.green, VVS: C.green, VS: C.cyan, SI: C.yellow, I: C.red, NA: C.dim };

function render(r) {
  const g = GRADE_COLOR[r.verdict.grade] ?? C.dim;
  const usd = (n) => `$${Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

  console.log('');
  console.log(`  ${C.bold('LOUPE')} ${C.dim('· Robinhood Chain')}`);
  console.log(`  ${C.bold(`${r.token.name} (${r.token.symbol})`)} ${C.dim(r.address)}`);
  console.log('');
  console.log(`  ${g(C.bold(r.verdict.label ?? r.verdict.grade))}  ${r.verdict.name}`);
  console.log(`  ${r.verdict.headline}`);
  console.log('');
  console.log(
    C.dim(
      `  FDV ${usd(r.market.fdvUsd)} · liquidity ${usd(r.market.liquidityUsd)} · 24h ${usd(
        r.market.volume24hUsd
      )} · ${r.market.pools} pools · ${Number(r.token.holders).toLocaleString('en-US')} holders`
    )
  );
  console.log('');
  for (const c of r.checks) {
    console.log(`  [${MARK[c.status]}] ${C.bold(c.title)}`);
    console.log(`          ${c.detail}`);
  }
  console.log('');
  console.log(C.dim(`  ${r.disclaimer}`));
  console.log('');
}

const args = process.argv.slice(2);
const wantJson = args.includes('--json');
const fixtureIdx = args.indexOf('--fixture');

try {
  let report;
  if (fixtureIdx !== -1) {
    const raw = JSON.parse(fs.readFileSync(args[fixtureIdx + 1], 'utf8'));
    report = buildReport(raw);
  } else {
    const address = args.find((a) => a.startsWith('0x'));
    if (!address) {
      console.error('usage: loupe <token address> [--json]  |  loupe --fixture <file>');
      process.exit(1);
    }
    report = await inspect(address);
  }
  if (wantJson) console.log(JSON.stringify(report, null, 2));
  else render(report);
} catch (e) {
  console.error(`loupe: ${e.message}`);
  process.exit(1);
}
