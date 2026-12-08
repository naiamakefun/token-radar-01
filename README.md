# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/naiaworker/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/naiaworker/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: every protocol in the sealed DefiLlama snapshot that records no token yet, ranked by an expected value derived from the snapshot's own figures. The value model fits the market's own **size law** rather than taking a category median: least squares of ln(market cap / TVL) on ln(TVL) across the snapshot's 128 traded peers, which on this snapshot gives a steep negative elasticity — the median traded multiple runs 0.65× of TVL in the smallest TVL quintile, 0.67× in the second, then 0.34×, 0.17× and 0.03× as size grows (each one the median of the peers in that rung, computed on every build) — plus each category's own displacement from that law, shrunk toward zero by evidence. The market value that law implies is then adjusted for seven-day TVL growth and for how long the protocol has run without a token, and weighted by launch odds fitted from the snapshot's own cross-section: the share of look-alike protocols (by category, tokenless age and growth) that already record a market cap.

Every fitted term is tested held-out on every build. The snapshot is split in two by slug hash; the model is refitted on one half and scored on the other against a global median, a global geometric mean and a size-shuffled placebo, and the previous build's own value term is scored on the same split so the improvement is measured, not asserted. The law's *shape* is chosen inside the fit half — the fit half split again, every candidate fitted on one part and scored on the other — so the test half is read once, afterwards. All of it ships in the data beside the model, including the figures that go against it, and the measured figures are also written as plain source into `dashboard/heldout-summary.js`, so the dossier's text carries the numbers themselves rather than only the code that renders them.

Every row carries a concrete farm plan generated from the protocol's category and chains, priced against what acting there costs and what crossing from the Ethereum home wallet to get there costs; the dashboard shows the model's factor breakdown for each protocol, the traded peers behind each category displacement, and the protocols set aside at each step of the funnel.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /input/snapshot.json
```

Node 22 or later, standard library only. The program reads the snapshot, writes `out/board.json`, `out/data.js`, the dashboard under `out/dashboard/`, the screenshots under `out/screenshots/`, and `out/dossier.json`. Two runs write byte-identical output.

---

<sub>Entered on [make.fun](https://make.fun/?ref=naia&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
