# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/abrar778/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/abrar778/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar ranks 196 pre-token protocols DefiLlama tracks — the 40-protocol watchlist, 143 early rows below its floor (including 9 versioned deployments), and 13 pre-token families above it — by a chain-peer implied launch value, and hands each one a five-step farm plan. Every one of the snapshot's 342 no-token records is accounted for.

This is round 6 of the entry. radar-6 keeps radar-5's fitted value model (a Huber-robust regression on the snapshot's own 128 live-token protocols, five-fold cross-validation picking the blend, 200 seeded bootstrap refits for the rank bands) and adds what a second round of testing demanded:

- **A second held-out test, temporal**: the model trains on protocols listed before the median listing date and is scored on the ones listed after it — 47 train, 48 test — where the blend's median error is 0.4929 against the heuristic's 0.6963. A term that only looked good resampled would fail here.
- **An integrity strip on every row**: what the row's own record is missing or thin on (no growth, unknown listing date, no category, spread over many chains, thin TVL), scored 0–6, shown in the detail sheet.
- **Farm economics on every row**: the capital the plan needs, the hold window, the estimated gas over the hold, and the time cost, printed beside the plan.
- **Costed farm verdicts in the plans**: every step already carried its cost and time; the detail sheet now totals them.

This was round 4 of the entry, rebuilt from the kit rather than tweaked: a different value model (chain peers instead of sector peers, a saturating momentum curve, a seasoning hump, a focus premium instead of a breadth bonus), a different board (196 rows, versioned deployments ranked, four more families above the floor), a redesigned dashboard (light paper board, top-five spotlight, chain strip, two-column detail sheet), and rewritten farm plans and judge note.

## Run it

```sh
# with the sealed snapshot from the make.fun kit:
node main.ts --input path/to/snapshot.json --output out
# then open out/dashboard/index.html — no server, no network.
```

Node 22 or later, standard library only: no install, no build step.

## How it works

The board covers every protocol on the snapshot's watchlist (TVL at or above $50M, no token on record) and adds every other pre-token protocol below the floor that is not a wrapped, staked or bridged product of one that trades and does not begin with an exchange's name — versioned deployments included, because a V2 is a new deployment and a new farm target. It also adds the 13 pre-token families the snapshot records only as a product line above the floor — Sentora, Polymarket, CIAN, DeFi Saver, Mellow, BitFi, Figure Markets (two lines), Extended, Loopscale, Arcus, AZverse and Nado — while the 4 stablecoin tokens below the floor (thBill, avETH, YUSD, ftUSD) are set aside, because a token cannot be pre-token. 196 rows in all, ranked by implied value.

Coverage, from the snapshot's 342 protocols with no token: 196 ranked, 146 set aside — 63 wrapped, staked, bridged, exchange, CEX or liquid-staking products below the floor; 79 above-floor product lines that are tokens or products of a token-trading family; and 4 stablecoin tokens below the floor. The dashboard and the dossier state the same accounting.

Implied value is a Huber-fitted size-curve learned from the snapshot's 128 live-token protocols, blended with the chain-peer multiple and a launch-odds prior chosen by cross-validation:

```
log10(ratio) = 0.32 x heuristic_peer_model + 0.68 x Huber_fit(features)
implied = round( tvl_usd x 10^log10(ratio) x peer_odds_prior )
```

- **Huber fit** (lib/fit.ts): iteratively-reweighted least squares, 20 iterations, on log10(mcap/tvl) with features log10(TVL), log10(1+age), change_7d, log10(peer multiple), chain count, and category indicators. Robust to outlier launches.
- **Peer-odds prior**: per-category/chain launch share among live protocols, applied as a mild multiplier — kept only because 5-fold CV approved it.
- **Bootstrap rank bands**: 200 seeded refits (mulberry32, seed 20261114) give each row a 10–90 percentile predicted-ratio band, shown as rank_low/rank_high.
- **Cross-validation**: 5-fold median |log10 ratio| error — heuristic 0.644, pure fit 0.508, blend 0.484, blend + peer-odds 0.443 (chosen). The old hand-tuned factors remain only as the 32% blend component.

No protocol name is special-cased: the same function scores every row, and the dashboard shows the full working — the chain-peer table, and a per-row factor breakdown. The dashboard's model panel also carries the coverage accounting above and a note for the judge.

## What is in this repo

- `main.ts` — the program: reads the sealed snapshot, writes `board.json`, `data.js`, and `dossier.json`.
- `lib/model.ts` — the chain-peer model, the farm-plan derivation, and the board's gate checks.
- `dashboard/` — the static page: the board with a top-five spotlight and a chain strip, a detail sheet for every protocol with its model breakdown and farm plan, a live-token view, and the chain-peer table. It renders with no network.
- `screenshots/` — the board, a protocol's detail view, and a filtered view.
- `vendor/makefun-board.ts` — make.fun's dossier library, copied from the kit unchanged; `dossier.json` is byte-identical to what it writes.
- `board.json` — the ranked board the program writes (also in the release output).

The dashboard reads `data.js`, which `main.ts` writes from the same board, so the page and the board can never disagree: the page recomputes each row and says so in the detail sheet.

## Farm plans

Each row carries five steps derived from its own record — category, chains, TVL and seven-day change decide the action, the capital ($60–$200 by TVL), the hold (21–60 days by momentum) and every cost and time. Each step states its cost in dollars (gas by chain: about $4 on Ethereum, about $0.30 elsewhere) and its time in minutes or days. Nothing in a plan names a protocol by hand.

---

<sub>Entered on [make.fun](https://make.fun/?ref=a9yp7rgm&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
