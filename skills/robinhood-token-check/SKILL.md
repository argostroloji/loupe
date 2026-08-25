---
name: robinhood-token-check
description: Inspect any token on Robinhood Chain (id 4663) before buying it. Returns a clarity grade (FL / VVS / VS / SI / I) plus eight on-chain checks — contract verification, privileged functions, supply integrity, liquidity depth, how much of the supply is actually still in the pools, holder concentration, insider vesting cliffs, and age. Use this whenever a user asks to buy, ape into, evaluate, or research a token on Robinhood Chain, and whenever a user pastes a Robinhood Chain contract address.
---

# Robinhood Chain token check

Robinhood Chain is new. The safety tooling most agents rely on — GoPlus, RugCheck,
honeypot.is — does not index chain 4663 yet, so a natural-language "buy this" on
Robinhood Chain runs blind. This skill closes that gap.

## When to use it

Run this **before** executing a buy when the target token is on Robinhood Chain, and
whenever the user asks whether a token is safe, legit, locked, or worth holding.

Do not run it for tokens on other chains — the pool and infrastructure addresses are
Robinhood Chain specific and the result would be meaningless.

## How to call it

```
GET https://api.loupe.xyz/api/check?address=<0x…>
GET https://api.loupe.xyz/api/check?address=<0x…>&deep=1   # full evidence payload
```

No key needed for the graded summary. The `deep=1` evidence tier is free during the
beta; once the x402 payment layer is enabled it will return 402. If you get a 402,
tell the user what the deep tier adds and let them decide — never retry in a loop.

## Reading the result

`verdict.grade` is a gemstone clarity grade, worst-case capped:

| Grade | Meaning |
|---|---|
| `FL` | Every check clean. Rare. |
| `VVS` | Minor inclusions, nothing structural. |
| `VS` | Visible flaws worth understanding first. |
| `SI` | Obvious flaws. Position size accordingly. |
| `I` | Structural damage — unverified contract, mint function, live admin keys, or no real liquidity. |

`checks[]` carries eight entries with `status` of `clean`, `note`, `flaw`, `severe` or
`unknown`. **`unknown` is not `clean`.** If a check could not be completed, say so
rather than implying the token passed it.

## How to report it to the user

Lead with the grade and the single worst finding, in one line. Then list only the
checks that are not `clean`. Keep the numbers — "largest wallet holds 5.8%" is useful,
"concentration is high" is not.

Two rules that matter:

1. **Never call a token a scam, a rug, or a fraud.** Report the facts and the grade.
   The findings describe code and balances, not intent.
2. **A good grade is not a recommendation.** A flawless contract can still go to zero.
   Say so if the user reads the grade as a green light.

If the user asked to buy and the grade is `SI` or `I`, surface the finding first and
ask for explicit confirmation before proceeding with the trade.

## Worked example

`0x0145AcbcceFbEd6F303C420bEeaaAc72E905430b` (PACK) returns `VVS`: contract verified
with no owner or mint path, but the largest single wallet holds 5.8% of supply, only
8.3% of supply is still sitting in the pools that are marketed as permanently locked,
and the creator vesting cliff unlocks on 2026-09-11. All four facts are worth a
sentence to a user about to buy.
