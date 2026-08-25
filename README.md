# Loupe

Look before you ape. Token inspection for Robinhood Chain (id 4663).

Robinhood Chain launched 1 July 2026 and the usual safety tooling — GoPlus, RugCheck,
honeypot.is — does not index it. Bankr deploys to Robinhood Chain by default and its
users buy by typing a sentence. Loupe is the check that belongs in between.

## What it does

Eight read-only checks against Blockscout and Dexscreener, folded into one gemstone
clarity grade:

| # | Check | What it catches |
|---|---|---|
| 1 | Source code | Unverified contracts |
| 2 | Privileged functions | mint, pause, upgrade, blacklist, live owner keys |
| 3 | Supply | Inflatable supply; burn rate against inferred genesis |
| 4 | Liquidity | Absolute depth and depth as a share of FDV |
| 5 | **Pool reserve** | How much supply is *actually still in* the "permanently locked" pools |
| 6 | Concentration | Largest wallet and top-10 share, pools and burns excluded |
| 7 | Insider supply | Vesting/lock contracts and the date the cliff opens |
| 8 | Age and turnover | Hours-old pools, volume churning against thin liquidity |

Check 5 is the one nobody else runs. A locked LP position is not a vault: as people
buy, the token drains out of the pool and is replaced by the quote asset. A project
can be honestly "100% locked" and still have almost nothing left in the pool.

Grades are `FL`, `VVS`, `VS`, `SI`, `I`. Structural damage (unverified, mintable, live
admin keys, an upgradeable proxy) caps the grade at `I` regardless of score. `unknown`
never counts as clean — and missing data is never treated as an accusation either.

Resilience, in order of fallback:

- **Proxies**: Blockscout `proxy_type`/`implementations`, plus a direct EIP-1967
  storage-slot read over RPC. Upgradeable proxy → grade `I`; minimal clones get their
  implementation ABI scanned instead.
- **Explorer flakiness**: the Robinhood Blockscout intermittently 500s. Requests
  retry 3× with backoff; contract verification falls back to the `addresses`
  endpoint; and when no ABI can be fetched at all, a bytecode dispatcher scan over
  RPC (`PUSH4` selector matching) still catches `mint`, `upgradeTo`, `pause`,
  `setMaxWallet` and friends.
- **Holders** are paged (top 150), and Dexscreener pairs are merged from two
  endpoints so pool counts don't silently collapse.

## Usage

```bash
node bin/loupe.js 0x0145AcbcceFbEd6F303C420bEeaaAc72E905430b
node bin/loupe.js 0x… --json
npm run demo          # runs against the captured PACK fixture, no network needed
node scripts/dev.js   # local site + API at http://localhost:8788
```

## Site

`public/index.html` is the public face: paste an address for a live clarity report
(shareable via `/?address=0x…`), plus a browsable token list for the chain backed by
`api/tokens.js`. Grades are computed on demand — the list itself is explorer data
refreshed every 5 minutes.

Optional: set `RPC_URL` to a Robinhood Chain endpoint to read `owner()` and vesting
cliffs straight from the contracts instead of leaving those checks `unknown`.

```
RPC_URL=https://rpc.mainnet.chain.robinhood.com node bin/loupe.js 0x…
```

## Deploy

`api/check.js` is a single serverless handler — drop it on Vercel and point
`api.loupe.xyz` at it. Set `RPC_URL=https://rpc.mainnet.chain.robinhood.com` in the
environment so owner/proxy/cliff/bytecode reads work. Free tier returns the graded
summary; `?deep=1` returns the full evidence payload (free during beta — set
`DEEP_ACCESS=x402` to close it behind a 402 once the payment layer is wired up).

## Bankr skill

`skills/robinhood-token-check/` is the folder for a PR to
[BankrBot/skills](https://github.com/BankrBot/skills). Validate `catalog.json` against
a merged skill in that repo before opening the PR — the schema there is the authority.

## Language

Loupe reports observable on-chain facts. It never labels a project a scam, a rug or a
fraud: it reports code, balances and dates, and grades the flaws. That is both the
honest framing and the defensible one.

Not an audit. Not an endorsement. Not financial advice.
