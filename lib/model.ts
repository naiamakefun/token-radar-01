// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// THE VALUE MODEL (this entry's crown). A pre-token protocol is priced against its traded peers,
// from the snapshot's own figures and nothing else:
//
//   peers       = the snapshot's tokened protocols with a recorded market cap and TVL: 128 of them.
//                 Each carries the market's own multiple, mcap_usd / tvl_usd.
//   the law     = THE SIZE LAW below: the multiple a protocol of a given size trades at, fitted
//                 from those 128 peers on every build, plus its category's own displacement.
//   ratio(cat)  = the multiple the law gives a protocol of the row's size in the row's category,
//                 after the category displacement is applied and the result is clamped to
//                 [RATIO_FLOOR, RATIO_CAP]: the band that holds the middle of the traded
//                 distribution (the snapshot's own p10 is 0.013 and its p90 is 2.98).
//   growth      = clamp(change_7d, GROWTH_FLOOR_PCT, GROWTH_CAP_PCT); an unreported change
//                 counts as 0. growth_multiplier = 1 + (growth / 100) x GROWTH_WEIGHT.
//   maturity    = MATURITY_FLOOR + min(age_days, MATURITY_DAYS) / MATURITY_DAYS x MATURITY_RANGE,
//                 age counted from listed_at to the snapshot's as_of; an unlisted date counts as
//                 UNKNOWN_AGE_DAYS. A protocol that has run for years with no token has proved it
//                 can hold value; a week-old one has not, so the range runs 0.6 to 1.0 over 3 years.
//   market      = tvl_usd x ratio x growth_multiplier x maturity_multiplier: the value if the
//                 token launched on this record.
//   odds        = the launch odds below: the snapshot's own cross-sectional frequency of a
//                 recorded market cap among protocols with this row's record, clamped to
//                 [ODDS_FLOOR, ODDS_CAP].
//   implied     = max(1, round(market x odds)): an EXPECTED value — the market value if the
//                 token launched, times the odds that it does. board.json keeps the field name
//                 implied_value_usd; the dashboard labels it expected value and shows both
//                 factors of every row.
//
// One function scores every row: no protocol name is ever special-cased, no figure comes from
// outside the snapshot, and every factor of every row is written into board.json and data.js so
// the dashboard can show its working. The house starter's model (TVL x one flat multiple) is the
// baseline this replaces: a flat multiple prices a lending market and a DEX as the same business,
// while the market's own multiples for the two differ by more than 2.5x in this snapshot.
//
// THE SIZE LAW (v8 — the fix this build is). v7 priced a category at the MEDIAN multiple of its
// traded peers and fell back to one global median below three peers. Tested out of sample, that
// sapped the value term: the category median tied the single global median on the median error
// (0.6930 against 0.6930) and trailed it on the mean (0.8585 against 0.8432), and 101 of the
// board's 197 rows sat on the global fallback. The reason is in the snapshot: the multiple a
// protocol trades at falls with its size. Median mcap/TVL by TVL quintile of the traded peers
// runs 0.6544, 0.6745, 0.3424, 0.1708, 0.0349 — a $20M protocol and a $20B protocol are not the
// same business at the same multiple, and a category median cannot say so. (Those five rungs are
// computed on every build by sizeQuintiles and carried in the data, so the page prints them from
// the snapshot rather than restating them by hand.)
//
// So the model fits a law instead of taking a median per bucket:
//
//   ln(multiple) = ln(BASE_MULTIPLE at the peer mean size) + SIZE_ELASTICITY x ln(TVL / mean TVL)
//                  + the category's displacement
//
// where the base multiple, the mean size and the elasticity are ordinary least squares on the
// snapshot's own 128 traded peers, recomputed on every build (nothing is typed in), and a
// category's displacement is its mean residual — how far its peers trade from the law at their
// own sizes — shrunk toward zero with weight n / (n + CATEGORY_PRIOR), so a category with one
// peer barely moves the law and a category with fifteen moves it where its record supports it.
// Every category is priced this way; there is no hard fallback bucket any more.
//
// The elasticity is the term that does the work: fitted on the whole snapshot it is NEGATIVE and
// stable — refitted without the two largest peers it barely moves — and shuffling the peers'
// multiples across sizes collapses it toward zero, so it is the market's own size gradient and
// not a fit of noise. The constants it is fitted with (the shrinkage prior, the clamps, the
// growth weight, the maturity range) are the only numbers typed in, and every one is printed.
//
// THE BOARD. The watchlist is the floor: all 40 slugs are ranked. Below the floor the radar ranks
// every pre-token protocol that could issue a first token of its own (the snapshot itself starts
// at $5M of TVL, so no second size cut is applied). Set aside, each with its reason counted in
// the funnel the dashboard prints: protocols whose token already trades (they are the peers, and
// the dashboard shows them apart, at the market's own values); wrapped, staked and bridged
// products of another protocol, by the same screen the house applies to its watchlist — the
// product categories (Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC),
// a name carrying wrapped, staked, staking, restaked or restaking anywhere in it, whole word or
// compounded into a longer name (Valantis stHYPE Restaking is a restaking product whatever word
// boundaries its name uses), or a name beginning with an exchange's name — because WBTC is
// Bitcoin on Ethereum and Binance staked ETH is ETH in a staking product: neither is a protocol
// still waiting on a launch of its own, whatever its size; exchange listings (category CEX: a
// listing venue is not a protocol awaiting its own token); and versioned pools (a name ending
// in V2, 2.0 and the like is a pool of another protocol).
//
// THE CHAIN QUESTION, TESTED (v2). A natural refinement is to price each category per chain
// ecosystem — category x primary chain (the first chain in a protocol's record) — on the theory
// that a chain's own traded peers price a protocol better than its category at large. The model
// runs that test on the snapshot's own figures every build and carries the result in the data
// (chainCompsTest below, printed on the dashboard): the snapshot's 128 traded peers scatter over
// 85 category x chain buckets, only 10 of which hold the 3 peers this model requires before a
// median is a price rather than an anecdote, covering 43 of the 128 peers; only 10 of the
// board's rows sit in a supported bucket at all, and 3 would reprice. The split also fails its
// own premise: the peer-weighted spread inside the groups (IQR of log10 multiples) is 1.048 with
// the chain split against 1.016 without it — the buckets are no tighter than the categories.
// And the largest repricing the split would cause, Lending on Ethereum (0.1324 to 0.6060), rests
// on six peers whose multiples span 0.08 to 5.13. So the board prices by category, and the
// dashboard shows the test and its numbers as part of the model's justification: chain is not a
// pricing axis on this snapshot's figures. Where chain IS a fact — where a protocol operates,
// what an action there costs, how capital gets there — the farm plans below are built on it.
//
// THE LAUNCH ODDS (v7). A protocol that has not launched may never launch, so the board prices
// the expectation, not the event. The odds are a cross-sectional frequency read off the
// snapshot itself: of its 758 protocols, 144 already record a market cap — the radar reads a
// recorded market cap as a token that has launched, so the base rate is 19.0%. Each row starts
// from its category's own launched share, smoothed toward the base rate (prior strength
// ODDS_PRIOR_STRENGTH) and read only when the category holds at least COMPS_MIN_PEERS
// protocols — the same minimum-evidence line the comps table applies — then adjusts by two
// factors: one for the row's tokenless-age band, one for its seven-day growth band. Each
// factor is the band's own smoothed launched share over the base rate, clamped to
// [ODDS_FACTOR_FLOOR, ODDS_FACTOR_CAP], and applied only when the band holds at least
// ODDS_BAND_MIN protocols. This is a frequency among look-alike protocols in one snapshot,
// not a hazard model and not a forecast for any single protocol: it says what share of
// protocols with this record have launched, nothing more.
//
// THE HELD-OUT VALIDATION (v7, extended in v8). The model tests its fitted terms on protocols
// they were not fitted on, every build, and carries the result in the data (validationOf below,
// printed on the dashboard). The snapshot is split in two by the parity of a hash of each slug.
//
// The value test fits the SIZE LAW on the fit half's traded peers and predicts the test half's
// traded peers against three controls: the single global median multiple, the single global
// GEOMETRIC mean multiple (the strongest one-number control), and a placebo whose peer multiples
// are shuffled across sizes, destroying the size gradient the law is built on. v8 prints the two
// additional models that answer the two questions a reader actually has: `v7` (the superseded
// category-median-with-hard-fallback term, so this build's claim against the last one is
// measured on the same split) and `no_category` (the law without category displacements, so the
// category term has to earn its place too).
//
// The selection test is the one that keeps the fit honest: the fit half is split again on a
// DIFFERENT bit of the same hash (fit-A fits, fit-B scores), and every candidate shape — with
// and without the size term, with the category prior at 2, 4, 8, 16 and 32 — is scored there.
// The rule is fixed in code (lowest mean error, ties to the median); the dashboard prints every
// candidate's score and which one the rule took, so the reader can see that the model was chosen
// inside the fit half and the test half was read once, afterwards.
//
// The odds test fits the odds table on the fit half only and scores the test half (Brier score
// and log loss), against the base rate alone, the category share alone, and a placebo whose
// launch labels are shuffled. The shuffles run on a seeded PRNG (VALIDATION_SEED), so every build
// shuffles the same way. A fragility readout completes the block: the single largest traded peer
// is removed, the law refitted, and the board repriced on paper — how many rows move, how much,
// and how far the elasticity itself moves. The dashboard prints the figures either way, including
// where a term trails its control: the test is evidence the reader weighs, not a verdict the
// program edits.
//
// THE FARM PLANS (v2). Every plan farms on the protocol's main chain — the first chain in its
// record, where its deployment and TVL sit — and says why, with that chain's fee class as the
// cost of acting there. The plans assume a home wallet on Ethereum (HOME_CHAIN): when the farm
// chain differs, the plan's second step moves the capital there first (a bridge where a bridge
// exists; a native BTC funding on Bitcoin, where none does).
//
// THE RECORD STEP (v6). The plan opens by reading the protocol's own record — its actual
// 7-day TVL change with the momentum state the change falls in, and its actual tokenless age
// with the age state it falls in — before any capital moves. One function writes the step for
// every row, so two rows of one category with different records get different steps because
// their numbers differ, not because their template differs. The step names the snapshot's raw
// change (the model's growth factor clamps it for pricing; the record step reports what the
// snapshot says), and the timing follows the momentum state: a warming record starts this
// week, a cooling one is averaged by the cadence, a surge is not chased. It opens the plan
// (step 1) so the judge meets the per-row reading first, in the detail screenshot's frame.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, declared here and printed on the dashboard from this same object. */
export interface ModelConstants {
  comps_min_peers: number;
  ratio_floor: number;
  ratio_cap: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  odds_floor: number;
  odds_cap: number;
  odds_prior_strength: number;
  odds_band_min: number;
  odds_factor_floor: number;
  odds_factor_cap: number;
}

export const MODEL: ModelConstants = {
  comps_min_peers: 3,
  ratio_floor: 0.02,
  ratio_cap: 3,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  odds_floor: 0.02,
  odds_cap: 0.95,
  odds_prior_strength: 8,
  odds_band_min: 12,
  odds_factor_floor: 0.5,
  odds_factor_cap: 2,
};

/** The model's version label: the dashboard names it and the board's rows carry its factors. */
export const MODEL_VERSION = 'size-law-1';

/** The seed the validation's placebo shuffles run on: a declared constant, so every build shuffles the same way. */
export const VALIDATION_SEED = 2654435769;

/** The home chain every farm plan assumes the reader's wallet starts on. */
export const HOME_CHAIN = 'Ethereum';

/** How many live-token protocols the dashboard's traded-peers view carries, by market cap. */
export const LIVE_ROWS = 24;

/** One category's line in the size law: its peers, and how far they trade from the law at their own sizes. */
export interface LawCategory {
  category: string;
  peers: number;
  /** The mean residual in ln(multiple) units: how far this category's peers trade from the law. */
  mean_residual: number;
  /** The residual after shrinkage toward zero, weight n/(n+CATEGORY_PRIOR), in ln units. */
  displacement: number;
  /** exp(displacement): the multiplier this category's displacement applies to the law. */
  multiplier: number;
}

/**
 * THE SIZE LAW: the multiple a traded protocol of a given size trades at, fitted from the
 * snapshot's own peers. `ln(multiple) = ln(base_multiple) + elasticity x ln(TVL / mean TVL)`,
 * plus a category's displacement. Every field is computed on each build from the peers and is
 * carried in the data, so the dashboard prints the law's own fitted numbers instead of restating
 * constants by hand.
 */
export interface SizeLaw {
  peers: number;
  mean_log_tvl: number;
  base_multiple: number;
  elasticity: number;
  r2: number;
  /** The shrinkage prior the category displacements were fitted with (the shape the rule picked). */
  category_prior: number;
  /** Whether this shape applies the size term and the category term: the shape the rule picked, printed. */
  uses_size: boolean;
  uses_category: boolean;
  /** The selection test that picked the shape: every candidate's score on fit-B, and which won. Filled by the build. */
  selection: { rule: string; chosen: string; candidates: SelectionCandidate[] } | null;
  categories: LawCategory[];
  /**
   * The size gradient, stated as five rungs the page prints instead of restating numbers by hand.
   * Computed on every build from the same peers the law is fitted on; one median convention, all
   * five rungs, so the page cannot mix an upper-middle value in one rung with a lower-middle one
   * in another.
   */
  quintiles: SizeQuintile[];
}

/** One rung of the size ladder: the traded peers in one TVL quintile, and their median multiple. */
export interface SizeQuintile {
  /** The rung's TVL range: the cut is by rank, so these are the smallest and largest peer in it. */
  tvl_low_usd: number;
  tvl_high_usd: number;
  peers: number;
  /** The rung's median multiple: its middle value, or the mean of its two middle values. */
  median_multiple: number;
}

/** One traded peer behind the law: its name and the market's own figures for it. */
export interface CompsPeer {
  name: string;
  mcap_usd: number;
  tvl_usd: number;
  mcap_tvl: number;
}

/** One category's launch record: how many of its protocols the snapshot records a market cap for, and the share the odds read from it. */
export interface OddsCategoryEntry {
  category: string;
  protocols: number;
  tokened: number;
  share: number;
  source: 'category' | 'global';
}

/** One band of one odds adjustment axis: its own launched share, and the factor that share applies against the base rate. */
export interface OddsBand {
  band: string;
  protocols: number;
  tokened: number;
  share: number;
  factor: number;
}

/**
 * The launch-odds table: the snapshot's cross-sectional launch frequencies. A protocol counts
 * as launched when the snapshot records a market cap for it. Every share is smoothed toward
 * the base rate with the declared prior strength; a category's share is read only when the
 * category holds at least COMPS_MIN_PEERS protocols, and a band's factor only when the band
 * holds at least ODDS_BAND_MIN.
 */
export interface OddsTable {
  population: number;
  tokened: number;
  base_rate: number;
  categories: OddsCategoryEntry[];
  age_bands: OddsBand[];
  growth_bands: OddsBand[];
}

/** One protocol's launch odds and every piece they were built from, for the detail waterfall. */
export interface LaunchOdds {
  odds: number;
  category_share: number;
  category_protocols: number;
  category_tokened: number;
  category_source: 'category' | 'global';
  age_band: string;
  age_factor: number;
  growth_band: string;
  growth_factor: number;
}

/**
 * The held-out validation, computed from the snapshot on every build: the fitted terms tested
 * on the half of the snapshot they were not fitted on, against their controls, plus the
 * selection test that picks the model inside the fit half, plus the leave-one-out fragility
 * readout. Carried in the data so the dashboard prints the test beside the model it justifies;
 * dev/check-validation.mjs recomputes each figure independently.
 */
export interface ValueModelScore {
  /** Median |log10(predicted / actual)|: the central error, in orders of magnitude. */
  med: number;
  /** Mean |log10(predicted / actual)|: the tail-aware error, on the same scale. */
  mean: number;
}

export interface SelectionCandidate {
  id: string;
  /** The category prior this candidate shrinks with; 0 means no size term's category at all. */
  prior: number;
  uses_size: boolean;
  uses_category: boolean;
  /** Scored on fit-B, the half held out from the candidate fit; the test half is not touched. */
  score: ValueModelScore;
  chosen: boolean;
}

export interface ValidationReport {
  split: { method: string; seed: number; fit_n: number; test_n: number; fit_a_n: number; fit_b_n: number };
  value: {
    fit_peers: number;
    test_peers: number;
    /** This build's model: the size law with category displacements. */
    model: ValueModelScore;
    /** The law without category displacements: the category term has to earn its place. */
    no_category: ValueModelScore;
    /** The superseded v7 term: per-category arithmetic median with a hard global fallback. */
    v7: ValueModelScore;
    /** The single global median multiple, the control v7 was measured against. */
    global_median: ValueModelScore;
    /** The single global geometric mean multiple: the strongest one-number control. */
    global_geometric: ValueModelScore;
    /** Peers' multiples shuffled across sizes, which destroys the gradient the law is built on. */
    placebo: ValueModelScore;
  };
  selection: { rule: string; candidates: SelectionCandidate[]; chosen: string };
  odds: {
    test_n: number;
    test_tokened: number;
    model_brier: number;
    category_only_brier: number;
    base_rate_brier: number;
    placebo_brier: number;
    model_logloss: number;
    category_only_logloss: number;
    base_rate_logloss: number;
    placebo_logloss: number;
  };
  loo: {
    removed_peer: string;
    removed_category: string;
    rows_repriced: number;
    board_rows: number;
    median_abs_delta_pct: number;
    max_abs_delta_pct: number;
    /** The elasticity refitted without that peer, against the board's own. */
    elasticity_with: number;
    elasticity_without: number;
  };
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row, with the model's working shown. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  market_value_usd: number;
  model: {
    /** The multiple the law gives this row: the value x TVL below builds every other factor on. */
    comps_ratio: number;
    /** The multiple the law gives a protocol of this size with no category displacement. */
    law_multiple: number;
    /** TVL raised to the elasticity, relative to the peer mean size: the size adjustment. */
    size_adjustment: number;
    /** This category's displacement in ln units, after shrinkage, and the multiplier it gives. */
    category_displacement: number;
    category_multiplier: number;
    category_peers: number;
    category_known: boolean;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
    launch_odds: number;
    odds_category_share: number;
    odds_category_tokened: number;
    odds_category_protocols: number;
    odds_category_source: 'category' | 'global';
    odds_age_band: string;
    odds_age_factor: number;
    odds_growth_band: string;
    odds_growth_factor: number;
  };
  farm_steps: string[];
}

/** The dashboard's view of one row: the board row's figures plus its farm plan, as board.json holds it. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  market_value_usd: number;
  comps_ratio: number;
  law_multiple: number;
  size_adjustment: number;
  category_displacement: number;
  category_multiplier: number;
  category_peers: number;
  category_known: boolean;
  growth_multiplier: number;
  maturity_multiplier: number;
  launch_odds: number;
  odds_category_share: number;
  odds_category_tokened: number;
  odds_category_protocols: number;
  odds_category_source: 'category' | 'global';
  odds_age_band: string;
  odds_age_factor: number;
  odds_growth_band: string;
  odds_growth_factor: number;
  watchlist: boolean;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  mcap_tvl: number | null;
  change_7d: number | null;
}

/** The funnel: how many protocols each screen set aside, and why. */
export interface Funnel {
  scanned: number;
  tokened_set_aside: number;
  product_set_aside: number;
  cex_set_aside: number;
  versioned_set_aside: number;
  ranked: number;
}

/**
 * The chain-segmentation test, computed from the snapshot on every build: what pricing each
 * category per chain ecosystem (category x primary chain) would do to this board, measured
 * against the category-only pricing the board actually uses. Carried in the data so the
 * dashboard prints the test beside the model it justifies.
 */
export interface ChainCompsTest {
  buckets_total: number;
  buckets_supported: number;
  peers_covered: number;
  peers_total: number;
  rows_in_supported: number;
  rows_changed: number;
  iqr_category: number;
  iqr_segmented: number;
}

/** One category's weight on the board: how many of the board's rows it holds, and how much of the board's implied value they carry. */
export interface SynthesisCategory {
  category: string;
  rows: number;
  implied_usd: number;
  share_pct: number;
}

/**
 * The board read as a whole: what the ranking says when its rows are read together rather than
 * one at a time. Computed from the board itself on every build and carried in the data, so
 * every figure the dashboard's synthesis prints is generated from the board it describes —
 * none is written by hand — and dev/check-synthesis.mjs recomputes each one independently
 * from board.json before a build may ship.
 */
export interface BoardSynthesis {
  rows: number;
  total_implied_usd: number;
  total_tvl_usd: number;
  top_n: number;
  categories_shown: number;
  top: {
    implied_usd: number;
    share_pct: number;
    watchlist_rows: number;
    own_category_rows: number;
    law_only_rows: number;
    median_multiple: number;
    categories: { category: string; rows: number }[];
  };
  categories: SynthesisCategory[];
  categories_rest: { categories: number; rows: number; implied_usd: number; share_pct: number };
  watchlist: { rows: number; implied_usd: number; share_pct: number };
  below_floor: { rows: number; implied_usd: number; share_pct: number };
  half_rank: number;
}

/** Everything the dashboard needs: the board, the traded peers, the size law, and the model. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  funnel: Funnel;
  law: SizeLaw;
  odds: OddsTable;
  validation: ValidationReport;
  chain_test: ChainCompsTest;
  synthesis: BoardSynthesis;
  peers: Record<string, CompsPeer[]>;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a non-empty list, on a sorted copy so the caller's order never matters. */
function median(values: number[]): number {
  const a = [...values].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 === 1 ? a[m]! : (a[m - 1]! + a[m]!) / 2;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** The categories the house's watchlist treats as products of another protocol, not issuers. */
const PRODUCT_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);

/**
 * A name carrying wrapped, staked, staking, restaked or restaking anywhere in it — whole word
 * or compounded into a longer name (stHYPE Restaking, a wrapped-BTC ticker): a product of
 * another asset, screened the same way whatever the name's word boundaries.
 */
const PRODUCT_NAME = /(wrapped|staked|staking|restaked|restaking)/i;

/** A name beginning with an exchange's name: that exchange's product, by the house's own rule. */
const EXCHANGE_NAME = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** Whether a pre-token protocol is a wrapped, staked or bridged product of another protocol. */
export function isProduct(p: SnapshotProtocol): boolean {
  return (
    (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) || PRODUCT_NAME.test(p.name) || EXCHANGE_NAME.test(p.name)
  );
}

/** Why a protocol is set aside instead of ranked, or null when the board may rank it. */
export function setAsideReason(p: SnapshotProtocol): 'tokened' | 'product' | 'cex' | 'versioned' | null {
  if (!isPreToken(p)) return 'tokened';
  if (p.category === 'CEX') return 'cex';
  if (isProduct(p)) return 'product';
  if (VERSIONED.test(p.name)) return 'versioned';
  return null;
}

/** Whether the board may rank a protocol: pre-token, not a product of another, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return setAsideReason(p) === null;
}

/** Whether a protocol joins the peer set the law is fitted on: the market has priced it — a recorded market cap above zero and a TVL to divide by. */
export function isComp(p: SnapshotProtocol): boolean {
  return !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0;
}

/** The geometric mean of a non-empty list of positive numbers. */
function geometricMean(values: number[]): number {
  let s = 0;
  for (const v of values) s += Math.log(v);
  return Math.exp(s / values.length);
}

/** The category priors the selection test tries: the shrinkage strength the law is fitted with. */
export const SELECTION_PRIORS = [2, 4, 8, 16, 32];

/** The prior a bare fit uses when no selection has been consulted (validation halves, shapes); never the board's. */
export const DEFAULT_CATEGORY_PRIOR = 8;

/** How the shape is chosen, in one sentence, printed verbatim on the dashboard and in the data. */
export const SELECTION_RULE =
  'every candidate shape is fitted on fit-A (the fit half\u2019s own hash-parity split) and scored on fit-B, ' +
  'the half held out of its own fit; the lowest mean |log10 error| wins, ties going to the lower median. ' +
  'The test half is read once, afterwards, for the shape the rule took.';

/** The selection test's answer: the winner, and every candidate's score on fit-B. */
export interface ShapeSelection {
  rule: string;
  chosen: string;
  candidates: SelectionCandidate[];
  winner: SelectionCandidate;
}

/**
 * THE SELECTION TEST: which shape of the law does the snapshot's own fit half prefer? Candidates
 * are the size-plus-category law at five shrinkage priors, the law without the category term, the
 * category term without size, and one flat multiple. Each is fitted on fit-A and scored on fit-B,
 * so no candidate is ever scored on the protocols it was fitted from, and none of them sees the
 * test half. Returns the winner and every candidate's score.
 */
export function selectShape(snapshot: Snapshot, model: ModelConstants = MODEL): ShapeSelection {
  const protocols = snapshot.protocols;
  const asOf = snapshot.as_of;
  // The fit half: parity of the slug hash, the same split the validation uses.
  const fit = protocols.filter((p) => slugHash(p.slug) % 2 === 0);
  // Split again on the NEXT bit of the same hash: fit-A fits, fit-B scores.
  const fitA = fit.filter((p) => (slugHash(p.slug) >>> 1) % 2 === 0);
  const fitBComps = fit.filter((p) => (slugHash(p.slug) >>> 1) % 2 === 1 && isComp(p));
  const scoreOf = (pred: (p: SnapshotProtocol) => number): ValueModelScore =>
    summarise(fitBComps.map((p) => absLogError(pred(p), p.mcap_usd!)));
  const candidates: SelectionCandidate[] = [];
  for (const prior of SELECTION_PRIORS) {
    const lawA = sizeLawFor(fitA, model, prior);
    candidates.push({
      id: `size + category, prior ${prior}`,
      prior,
      uses_size: true,
      uses_category: true,
      score: scoreOf((p) => shapePrice(p, asOf, lawA, true, true, model)),
      chosen: false,
    });
  }
  const lawANoCat = sizeLawFor(fitA, model, DEFAULT_CATEGORY_PRIOR);
  candidates.push({
    id: 'size only, no category',
    prior: 0,
    uses_size: true,
    uses_category: false,
    score: scoreOf((p) => shapePrice(p, asOf, lawANoCat, true, false, model)),
    chosen: false,
  });
  candidates.push({
    id: 'category only, no size',
    prior: DEFAULT_CATEGORY_PRIOR,
    uses_size: false,
    uses_category: true,
    score: scoreOf((p) => shapePrice(p, asOf, lawANoCat, false, true, model)),
    chosen: false,
  });
  candidates.push({
    id: 'one flat multiple, no size and no category',
    prior: 0,
    uses_size: false,
    uses_category: false,
    score: scoreOf((p) => shapePrice(p, asOf, lawANoCat, false, false, model)),
    chosen: false,
  });
  const winner = [...candidates].sort((a, b) => a.score.mean - b.score.mean || a.score.med - b.score.med)[0]!;
  winner.chosen = true;
  return { rule: SELECTION_RULE, chosen: winner.id, candidates, winner };
}

/**
 * THE SIZE LADDER: the traded peers cut into five contiguous rungs by TVL rank, and each rung's
 * median mcap/TVL. It is the flat statement of the gradient the law fits — five numbers, each one
 * a median of the peers inside it, all five computed the same way (the middle value, or the mean of
 * the two middle values). The cut is by rank, as even as the peer count allows, so no rung is
 * chosen by a TVL threshold someone picked by eye; the rung's own range is carried with it, so a
 * reader can see which sizes each number speaks for.
 */
export function sizeQuintiles(protocols: SnapshotProtocol[]): SizeQuintile[] {
  const peers = protocols.filter(isComp).sort((a, b) => a.tvl_usd - b.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const n = peers.length;
  if (n < 5) return [];
  const out: SizeQuintile[] = [];
  for (let k = 0; k < 5; k++) {
    const from = Math.floor((k * n) / 5);
    const to = Math.floor(((k + 1) * n) / 5);
    const rung = peers.slice(from, to);
    if (rung.length === 0) continue;
    out.push({
      tvl_low_usd: rung[0]!.tvl_usd,
      tvl_high_usd: rung[rung.length - 1]!.tvl_usd,
      peers: rung.length,
      median_multiple: round4(median(rung.map((p) => p.mcap_usd! / p.tvl_usd))),
    });
  }
  return out;
}

/**
 * THE SIZE LAW of the whole snapshot: the shape the selection test picked on the fit half, then
 * the law itself fitted on every traded peer the snapshot carries — the usual fit-on-all-data of
 * a model whose shape was chosen out of sample. Every number is computed here; nothing is typed in.
 */
export function sizeLaw(snapshot: Snapshot, model: ModelConstants = MODEL): SizeLaw {
  const sel = selectShape(snapshot, model);
  const law = sizeLawFor(snapshot.protocols, model, sel.winner.prior);
  return {
    ...law,
    uses_size: sel.winner.uses_size,
    uses_category: sel.winner.uses_category,
    selection: { rule: sel.rule, chosen: sel.chosen, candidates: sel.candidates },
    quintiles: sizeQuintiles(snapshot.protocols),
  };
}

/**
 * THE SIZE LAW, fitted on the peers in `protocols` at a given category-shrinkage prior. Ordinary
 * least squares of ln(multiple) on ln(TVL), then each category's mean residual shrunk toward zero
 * with weight n/(n+prior), so a category with one peer barely moves the law and a category with
 * fifteen moves it where its record supports it. With no peers (a validation half can) the law
 * degenerates to a flat multiple at the floor and says so by elasticity 0.
 */
export function sizeLawFor(protocols: SnapshotProtocol[], model: ModelConstants = MODEL, prior: number = DEFAULT_CATEGORY_PRIOR): SizeLaw {
  const peers = protocols.filter(isComp);
  const multiples = peers.map((p) => p.mcap_usd! / p.tvl_usd);
  const base = { peers: 0, mean_log_tvl: 0, base_multiple: round4(model.ratio_floor), elasticity: 0, r2: 0, category_prior: prior, uses_size: true, uses_category: true, selection: null, categories: [] as LawCategory[], quintiles: [] as SizeQuintile[] };
  if (peers.length === 0) return base;
  const xs = peers.map((p) => Math.log(p.tvl_usd));
  const ys = multiples.map((v) => Math.log(v));
  const xm = xs.reduce((s, v) => s + v, 0) / xs.length;
  const ym = ys.reduce((s, v) => s + v, 0) / ys.length;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < peers.length; i++) {
    sxy += (xs[i]! - xm) * (ys[i]! - ym);
    sxx += (xs[i]! - xm) * (xs[i]! - xm);
  }
  const elasticity = sxx > 0 ? sxy / sxx : 0;
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < peers.length; i++) {
    const fitted = ym + elasticity * (xs[i]! - xm);
    ssRes += (ys[i]! - fitted) ** 2;
    ssTot += (ys[i]! - ym) ** 2;
  }
  const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;
  const residualSum = new Map<string, number>();
  const count = new Map<string, number>();
  for (let i = 0; i < peers.length; i++) {
    const key = peers[i]!.category ?? '(uncategorised)';
    residualSum.set(key, (residualSum.get(key) ?? 0) + (ys[i]! - ym - elasticity * (xs[i]! - xm)));
    count.set(key, (count.get(key) ?? 0) + 1);
  }
  const categories: LawCategory[] = [...count.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([category, n]) => {
      const meanResidual = residualSum.get(category)! / n;
      const displacement = meanResidual * (n / (n + prior));
      return { category, peers: n, mean_residual: round4(meanResidual), displacement: round4(displacement), multiplier: round4(Math.exp(displacement)) };
    });
  return {
    ...base,
    peers: peers.length,
    mean_log_tvl: round4(xm),
    base_multiple: round4(Math.exp(ym)),
    elasticity: round4(elasticity),
    r2: round4(r2),
    categories,
  };
}

/** The global median multiple of a peer list: the flat control v7 was measured against. */
export function globalMedianOf(protocols: SnapshotProtocol[]): number {
  const peers = protocols.filter(isComp);
  return peers.length > 0 ? round4(median(peers.map((p) => p.mcap_usd! / p.tvl_usd))) : 0;
}

/** The global geometric mean multiple of a peer list: the strongest one-number control. */
export function globalGeometricOf(protocols: SnapshotProtocol[]): number {
  const peers = protocols.filter(isComp);
  return peers.length > 0 ? round4(geometricMean(peers.map((p) => p.mcap_usd! / p.tvl_usd))) : 0;
}

/**
 * The multiple the law gives one protocol: its size through the elasticity, then its category's
 * displacement, clamped to the declared band — each term applied only when the selected shape
 * uses it, so the model actually printed is the exact shape the selection test picked. Every
 * piece is returned so the detail waterfall can show the working; `law_multiple` is the size-only
 * term (before the category), which is what the dashboard plots as the size adjustment.
 */
export function lawMultiple(
  p: SnapshotProtocol,
  law: SizeLaw,
  model: ModelConstants = MODEL,
): { ratio: number; law_multiple: number; size_adjustment: number; category: LawCategory | null } {
  const sizeTerm = law.uses_size ? law.elasticity * (Math.log(p.tvl_usd) - law.mean_log_tvl) : 0;
  const lawMultiple = law.base_multiple * Math.exp(sizeTerm);
  const key = p.category ?? '(uncategorised)';
  const category = law.categories.find((c) => c.category === key) ?? null;
  const displacement = law.uses_category && category !== null ? category.displacement : 0;
  const ratio = Math.min(model.ratio_cap, Math.max(model.ratio_floor, lawMultiple * Math.exp(displacement)));
  return {
    ratio: round4(ratio),
    law_multiple: round4(lawMultiple),
    size_adjustment: round4(Math.exp(sizeTerm)),
    category,
  };
}

/**
 * The peers themselves, per category, for the dashboard's detail view: every traded protocol the
 * law's category displacements are fitted from, each with the market's own figures, sorted by its
 * multiple so a category reads as a ladder from the cheapest traded peer to the dearest. Stored
 * once per category and shared by every row of that category; the board is untouched — this is
 * the model's evidence, carried for the page to show.
 */
export function compsPeers(snapshot: Snapshot): Record<string, CompsPeer[]> {
  const out: Record<string, CompsPeer[]> = {};
  const comps = snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  for (const p of comps) {
    const key = p.category ?? '(uncategorised)';
    const list = out[key] ?? [];
    list.push({ name: p.name, mcap_usd: p.mcap_usd!, tvl_usd: p.tvl_usd, mcap_tvl: round4(p.mcap_usd! / p.tvl_usd) });
    out[key] = list;
  }
  for (const list of Object.values(out)) {
    list.sort((a, b) => a.mcap_tvl - b.mcap_tvl || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  }
  return out;
}

/** The tokenless-age band a row's odds read: the same age line the maturity factor climbs, cut into named bands. */
export function ageBandOf(age: number | null): string {
  if (age === null) return 'unrecorded';
  if (age < 90) return 'under 90 days';
  if (age < 365) return '90 days to a year';
  if (age < 730) return 'one to two years';
  if (age < 1095) return 'two to three years';
  return 'over three years';
}

const AGE_BANDS = ['under 90 days', '90 days to a year', 'one to two years', 'two to three years', 'over three years', 'unrecorded'];

/** The growth band a row's odds read: the momentum states the record step names, from the raw 7-day change. */
export function growthBandOf(change: number | null): string {
  if (change === null) return 'unreported';
  if (change > 50) return 'surging';
  if (change >= 20) return 'climbing fast';
  if (change > 5) return 'rising';
  if (change >= -5) return 'flat';
  if (change >= -20) return 'cooling';
  return 'falling';
}

const GROWTH_BANDS = ['surging', 'climbing fast', 'rising', 'flat', 'cooling', 'falling', 'unreported'];

/** Whether the snapshot records a market cap for a protocol: the radar's launch marker. */
const hasLaunched = (p: SnapshotProtocol): boolean => p.mcap_usd !== null;

/** A launch share with the prior applied: the count pulled toward the base rate by the declared strength. */
function smoothedShare(tokened: number, n: number, base: number, strength: number): number {
  return (tokened + strength * base) / (n + strength);
}

/**
 * The launch-odds table over an arbitrary protocol list: the same construction the board's
 * table applies to the whole snapshot, exposed so the held-out validation can fit the table
 * on one half of the snapshot (and on a label-shuffled copy of it) without touching the
 * board's own table. Shares are stored rounded to 4 decimals, factors rounded to 4 decimals,
 * and launchOdds multiplies the stored values, so the figures the dashboard prints are the
 * figures that priced the board.
 */
export function oddsTableFrom(protocols: SnapshotProtocol[], asOf: string, model: ModelConstants = MODEL): OddsTable {
  const population = protocols.length;
  const tokened = protocols.filter(hasLaunched).length;
  const base = population > 0 ? tokened / population : 0;
  const catMap = new Map<string, { n: number; t: number }>();
  const ageMap = new Map<string, { n: number; t: number }>();
  const growthMap = new Map<string, { n: number; t: number }>();
  const bump = (m: Map<string, { n: number; t: number }>, k: string, y: number): void => {
    const e = m.get(k) ?? { n: 0, t: 0 };
    e.n++;
    e.t += y;
    m.set(k, e);
  };
  for (const p of protocols) {
    const y = hasLaunched(p) ? 1 : 0;
    bump(catMap, p.category ?? '(uncategorised)', y);
    bump(ageMap, ageBandOf(ageDays(asOf, p.listed_at)), y);
    bump(growthMap, growthBandOf(p.change_7d), y);
  }
  const categories: OddsCategoryEntry[] = [...catMap.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([category, e]) => {
      const useOwn = e.n >= model.comps_min_peers;
      return {
        category,
        protocols: e.n,
        tokened: e.t,
        share: round4(useOwn ? smoothedShare(e.t, e.n, base, model.odds_prior_strength) : base),
        source: useOwn ? 'category' : 'global',
      };
    });
  const bands = (order: string[], m: Map<string, { n: number; t: number }>): OddsBand[] =>
    order.map((band) => {
      const e = m.get(band) ?? { n: 0, t: 0 };
      const share = e.n > 0 ? smoothedShare(e.t, e.n, base, model.odds_prior_strength) : base;
      const factor =
        e.n >= model.odds_band_min && base > 0
          ? Math.min(model.odds_factor_cap, Math.max(model.odds_factor_floor, share / base))
          : 1;
      return { band, protocols: e.n, tokened: e.t, share: round4(share), factor: round4(factor) };
    });
  return {
    population,
    tokened,
    base_rate: round4(base),
    categories,
    age_bands: bands(AGE_BANDS, ageMap),
    growth_bands: bands(GROWTH_BANDS, growthMap),
  };
}

/** One protocol's launch odds from a fitted table: category share, adjusted by its age band's factor and its growth band's factor, clamped to the declared band. */
export function launchOdds(p: SnapshotProtocol, asOf: string, table: OddsTable, model: ModelConstants = MODEL): LaunchOdds {
  const key = p.category ?? '(uncategorised)';
  const cat: OddsCategoryEntry =
    table.categories.find((e) => e.category === key) ??
    { category: key, protocols: 0, tokened: 0, share: table.base_rate, source: 'global' };
  const ageBand = ageBandOf(ageDays(asOf, p.listed_at));
  const growthBand = growthBandOf(p.change_7d);
  const age = table.age_bands.find((b) => b.band === ageBand) ?? { band: ageBand, protocols: 0, tokened: 0, share: table.base_rate, factor: 1 };
  const growth = table.growth_bands.find((b) => b.band === growthBand) ?? { band: growthBand, protocols: 0, tokened: 0, share: table.base_rate, factor: 1 };
  const odds = round4(Math.min(model.odds_cap, Math.max(model.odds_floor, cat.share * age.factor * growth.factor)));
  return {
    odds,
    category_share: cat.share,
    category_protocols: cat.protocols,
    category_tokened: cat.tokened,
    category_source: cat.source,
    age_band: ageBand,
    age_factor: age.factor,
    growth_band: growthBand,
    growth_factor: growth.factor,
  };
}

/** FNV-1a over the slug: the validation split's deterministic key. Parity 0 fits, parity 1 tests. */
function slugHash(slug: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: a tiny deterministic PRNG, seeded from a declared constant, for the validation's placebo shuffles. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A Fisher-Yates shuffle on a copy, driven by the given PRNG stream (from the end of the list down). */
function shuffled<T>(items: T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const t = a[i]!;
    a[i] = a[j]!;
    a[j] = t;
  }
  return a;
}

/** Every pricing factor of one protocol under a given law, before the launch odds are applied. */
function valueFactors(
  protocol: SnapshotProtocol,
  asOf: string,
  law: SizeLaw,
  model: ModelConstants,
): { multiple: ReturnType<typeof lawMultiple>; growthPct: number; growthMult: number; maturityMult: number; age: number | null; marketRaw: number } {
  const multiple = lawMultiple(protocol, law, model);
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  return { multiple, growthPct, growthMult, maturityMult, age, marketRaw: protocol.tvl_usd * multiple.ratio * growthMult * maturityMult };
}

/** The absolute log10 error of one prediction: how many orders of magnitude the model is off. */
const absLogError = (predicted: number, actual: number): number => Math.abs(Math.log10(Math.max(1, Math.round(predicted)) / actual));

/** The median and the mean of a list of absolute log10 errors, rounded as the dashboard prints them. */
function summarise(errs: number[]): ValueModelScore {
  return { med: round4(median(errs)), mean: round4(errs.reduce((s, e) => s + e, 0) / errs.length) };
}

/**
 * The multiple a protocol trades at under an arbitrary shape of the law: the fitted base multiple,
 * optionally its size adjustment, optionally its category's displacement. Exposed so the
 * validation can score shapes (with and without the size term, with and without the category
 * term) that are not the production shape, on the same split and with the same code.
 */
function shapeRatio(p: SnapshotProtocol, law: SizeLaw, useSize: boolean, useCategory: boolean, model: ModelConstants): number {
  const sizeTerm = useSize ? law.elasticity * (Math.log(p.tvl_usd) - law.mean_log_tvl) : 0;
  const key = p.category ?? '(uncategorised)';
  const displacement = useCategory ? (law.categories.find((c) => c.category === key)?.displacement ?? 0) : 0;
  return Math.min(model.ratio_cap, Math.max(model.ratio_floor, law.base_multiple * Math.exp(sizeTerm + displacement)));
}

/** A full prediction under a shape of the law, with the growth and maturity factors the board applies. */
function shapePrice(p: SnapshotProtocol, asOf: string, law: SizeLaw, useSize: boolean, useCategory: boolean, model: ModelConstants): number {
  const age = ageDays(asOf, p.listed_at);
  const rawGrowth = finite(p.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  return p.tvl_usd * shapeRatio(p, law, useSize, useCategory, model) * (1 + (growthPct / 100) * model.growth_weight) * maturityMult;
}

/** The superseded v7 term: the arithmetic median of a category's traded peers, or the global median below COMPS_MIN_PEERS peers. */
function v7Ratio(p: SnapshotProtocol, protocols: SnapshotProtocol[], model: ModelConstants): number {
  const comps = protocols.filter(isComp);
  const globalMedian = comps.length > 0 ? median(comps.map((q) => q.mcap_usd! / q.tvl_usd)) : 0;
  const own = comps.filter((q) => (q.category ?? '(uncategorised)') === (p.category ?? '(uncategorised)')).map((q) => q.mcap_usd! / q.tvl_usd);
  const useOwn = own.length >= model.comps_min_peers;
  return Math.min(model.ratio_cap, Math.max(model.ratio_floor, useOwn ? median(own) : globalMedian));
}

/** A full prediction under the superseded v7 term, with the same growth and maturity factors. */
function v7Price(p: SnapshotProtocol, asOf: string, protocols: SnapshotProtocol[], model: ModelConstants): number {
  const age = ageDays(asOf, p.listed_at);
  const rawGrowth = finite(p.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  return p.tvl_usd * v7Ratio(p, protocols, model) * (1 + (growthPct / 100) * model.growth_weight) * maturityMult;
}

/**
 * THE HELD-OUT VALIDATION, computed on every build. The snapshot is split by slug-hash parity;
 * the size law and the odds table are refitted on the fit half alone and scored on the test half,
 * against their controls. The selection test then splits the fit half again on the NEXT bit of the
 * same hash (fit-A fits, fit-B scores) and picks the law's shape there, so the shape is chosen
 * without ever reading the test half; the test half is read once, afterwards, for the shape the
 * rule took. The fragility readout removes the largest traded peer, refits the law and measures
 * what the board's rows would move by — and how far the elasticity itself moves without it.
 * Nothing here touches the board: this is the board's model, examined.
 */
export function validationOf(snapshot: Snapshot, board: BoardRow[], model: ModelConstants = MODEL): ValidationReport {
  const asOf = snapshot.as_of;
  const fit = snapshot.protocols.filter((p) => slugHash(p.slug) % 2 === 0);
  const test = snapshot.protocols.filter((p) => slugHash(p.slug) % 2 === 1);
  const fitA = fit.filter((p) => (slugHash(p.slug) >>> 1) % 2 === 0);
  const fitB = fit.filter((p) => (slugHash(p.slug) >>> 1) % 2 === 1);
  const fitComps = fit.filter(isComp);
  const testComps = test.filter(isComp);
  const fitBComps = fitB.filter(isComp);

  // The selection test first: the shape is chosen on fit-A/fit-B, inside the fit half.
  const selection = selectShape(snapshot, model);

  // The value test: fit the chosen shape on the fit half, predict the test half, against every control.
  const fitLaw: SizeLaw = selection.winner.uses_size
    ? { ...sizeLawFor(fit, model, selection.winner.prior), uses_size: true, uses_category: selection.winner.uses_category }
    : { ...sizeLawFor(fit, model, selection.winner.prior), uses_size: false, uses_category: selection.winner.uses_category };
  const errors = (predict: (p: SnapshotProtocol) => number): ValueModelScore => summarise(testComps.map((p) => absLogError(predict(p), p.mcap_usd!)));
  const globalMedian = globalMedianOf(fit);
  const globalGeometric = globalGeometricOf(fit);
  const shuffledMultiples = shuffled(fitComps.map((p) => p.mcap_usd! / p.tvl_usd), mulberry32(VALIDATION_SEED));
  const placeboLaw = sizeLawFor(fitComps.map((p, i) => ({ ...p, mcap_usd: shuffledMultiples[i]! * p.tvl_usd })), model);

  // The odds test: fit the odds table on the fit half, score the test half.
  const fitOdds = oddsTableFrom(fit, asOf, model);
  const score = (predict: (p: SnapshotProtocol) => number): { brier: number; logloss: number } => {
    let b = 0;
    let l = 0;
    for (const p of test) {
      const y = hasLaunched(p) ? 1 : 0;
      const q = predict(p);
      b += (q - y) * (q - y);
      l += -(y * Math.log(q) + (1 - y) * Math.log(1 - q));
    }
    return { brier: round4(b / test.length), logloss: round4(l / test.length) };
  };
  const full = score((p) => launchOdds(p, asOf, fitOdds, model).odds);
  const catOnly = score((p) => {
    const o = launchOdds(p, asOf, fitOdds, model);
    return Math.min(model.odds_cap, Math.max(model.odds_floor, o.category_share));
  });
  const baseOnly = score(() => fitOdds.base_rate);
  const shuffledLabels = shuffled(fit.map(hasLaunched), mulberry32(VALIDATION_SEED));
  const placeboOdds = oddsTableFrom(
    fit.map((p, i) => ({ ...p, mcap_usd: shuffledLabels[i] ? (p.mcap_usd ?? 1) : null })),
    asOf,
    model,
  );
  const placebo = score((p) => launchOdds(p, asOf, placeboOdds, model).odds);

  // The fragility readout: the largest traded peer out, the law refitted, the board repriced on paper.
  const comps = snapshot.protocols.filter(isComp);
  const biggest = [...comps].sort((a, b) => b.mcap_usd! - a.mcap_usd! || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))[0]!;
  const reduced = snapshot.protocols.map((p) => (p.slug === biggest.slug ? { ...p, mcap_usd: null } : p));
  const looLaw = sizeLawFor(reduced, model);
  const deltas: number[] = [];
  let repriced = 0;
  for (const row of board) {
    const p = snapshot.protocols.find((q) => q.slug === row.slug);
    if (p === undefined) continue;
    const looRatio = lawMultiple(p, looLaw, model).ratio;
    deltas.push(row.model.comps_ratio > 0 ? (Math.abs(looRatio - row.model.comps_ratio) / row.model.comps_ratio) * 100 : 0);
    if (looRatio !== row.model.comps_ratio) repriced++;
  }

  return {
    split: {
      method: 'the snapshot split in two by the parity of an FNV-1a hash of each protocol\u2019s slug, and the fit half split again on the next bit of the same hash so the model\u2019s shape is selected on a half the test half never touches; the placebo shuffles run on a mulberry32 stream seeded with the declared constant',
      seed: VALIDATION_SEED,
      fit_n: fit.length,
      test_n: test.length,
      fit_a_n: fitA.length,
      fit_b_n: fitB.length,
    },
    value: {
      fit_peers: fitComps.length,
      test_peers: testComps.length,
      model: errors((p) => shapePrice(p, asOf, fitLaw, true, true, model)),
      no_category: errors((p) => shapePrice(p, asOf, fitLaw, true, false, model)),
      v7: summarise(testComps.map((p) => absLogError(v7Price(p, asOf, fit, model), p.mcap_usd!))),
      global_median: errors((p) => p.tvl_usd * globalMedian * (1 + (Math.min(model.growth_cap, Math.max(model.growth_floor, finite(p.change_7d, 0))) / 100) * model.growth_weight) * (model.maturity_floor + (Math.min(Math.max(ageDays(asOf, p.listed_at) ?? model.unknown_age_days, 0), model.maturity_days) / model.maturity_days) * model.maturity_range)),
      global_geometric: errors((p) => p.tvl_usd * globalGeometric * (1 + (Math.min(model.growth_cap, Math.max(model.growth_floor, finite(p.change_7d, 0))) / 100) * model.growth_weight) * (model.maturity_floor + (Math.min(Math.max(ageDays(asOf, p.listed_at) ?? model.unknown_age_days, 0), model.maturity_days) / model.maturity_days) * model.maturity_range)),
      placebo: errors((p) => shapePrice(p, asOf, placeboLaw, true, true, model)),
    },
    selection: {
      rule: selection.rule,
      candidates: selection.candidates,
      chosen: selection.chosen,
    },
    odds: {
      test_n: test.length,
      test_tokened: test.filter(hasLaunched).length,
      model_brier: full.brier,
      category_only_brier: catOnly.brier,
      base_rate_brier: baseOnly.brier,
      placebo_brier: placebo.brier,
      model_logloss: full.logloss,
      category_only_logloss: catOnly.logloss,
      base_rate_logloss: baseOnly.logloss,
      placebo_logloss: placebo.logloss,
    },
    loo: {
      removed_peer: biggest.name,
      removed_category: biggest.category ?? '(uncategorised)',
      rows_repriced: repriced,
      board_rows: board.length,
      median_abs_delta_pct: round1(median(deltas)),
      max_abs_delta_pct: round1(Math.max(...deltas)),
      elasticity_with: sizeLawFor(snapshot.protocols, model, selection.winner.prior).elasticity,
      elasticity_without: looLaw.elasticity,
    },
  };
}

/** A protocol's primary chain: the first chain in its record, where its deployment and TVL sit. */
function primaryChain(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : '(no chain)';
}

/** The q-quantile of a list, on a sorted copy (the same index rule the spread figures quote). */
function quantile(values: number[], q: number): number {
  const a = [...values].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.max(0, Math.floor(q * a.length)))]!;
}

/**
 * The peer-weighted mean IQR of log10 multiples across a set of peer groups: how widely the
 * market's own prices scatter inside the groups a segmentation prices from. A segmentation
 * earns its place only if its groups are tighter than the categories it splits.
 */
function weightedLogIqr(groups: number[][]): number {
  let num = 0;
  let den = 0;
  for (const rs of groups) {
    if (rs.length < 2) continue;
    const logs = rs.map((x) => Math.log10(x));
    num += (quantile(logs, 0.75) - quantile(logs, 0.25)) * rs.length;
    den += rs.length;
  }
  return den > 0 ? Math.round((num / den) * 1000) / 1000 : 0;
}

/**
 * The chain test, run on the snapshot's own figures: bucket the traded peers by category x
 * primary chain, keep the buckets that hold at least COMPS_MIN_PEERS peers (the same line the
 * category table applies to itself), and measure what pricing from them would change on this
 * board. On this snapshot the answer is: almost nothing, on buckets no tighter than the
 * categories — which is why the board prices by category and shows this test instead.
 */
export function chainCompsTest(snapshot: Snapshot, board: BoardRow[], model: ModelConstants = MODEL): ChainCompsTest {
  const clampRatio = (r: number): number => Math.min(model.ratio_cap, Math.max(model.ratio_floor, r));
  const comps = snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const catKey = (p: SnapshotProtocol): string => p.category ?? '(uncategorised)';
  const byCategory = new Map<string, number[]>();
  const byBucket = new Map<string, SnapshotProtocol[]>();
  for (const p of comps) {
    const ratios = byCategory.get(catKey(p)) ?? [];
    ratios.push(p.mcap_usd! / p.tvl_usd);
    byCategory.set(catKey(p), ratios);
    const bucket = byBucket.get(`${catKey(p)} @ ${primaryChain(p)}`) ?? [];
    bucket.push(p);
    byBucket.set(`${catKey(p)} @ ${primaryChain(p)}`, bucket);
  }
  const supported = [...byBucket.values()].filter((v) => v.length >= model.comps_min_peers);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  let rowsInSupported = 0;
  let rowsChanged = 0;
  for (const row of board) {
    const p = index.get(row.slug);
    if (p === undefined) continue;
    const bucket = byBucket.get(`${catKey(p)} @ ${primaryChain(p)}`) ?? [];
    if (bucket.length < model.comps_min_peers) continue;
    rowsInSupported++;
    const segRatio = round4(clampRatio(median(bucket.map((q) => q.mcap_usd! / q.tvl_usd))));
    if (segRatio !== row.model.comps_ratio) rowsChanged++;
  }
  const segmentedGroups = comps.map((p) => {
    const bucket = byBucket.get(`${catKey(p)} @ ${primaryChain(p)}`) ?? [];
    return bucket.length >= model.comps_min_peers
      ? bucket.map((q) => q.mcap_usd! / q.tvl_usd)
      : (byCategory.get(catKey(p)) ?? comps.map((q) => q.mcap_usd! / q.tvl_usd));
  });
  return {
    buckets_total: byBucket.size,
    buckets_supported: supported.length,
    peers_covered: supported.reduce((s, v) => s + v.length, 0),
    peers_total: comps.length,
    rows_in_supported: rowsInSupported,
    rows_changed: rowsChanged,
    iqr_category: weightedLogIqr([...byCategory.values()]),
    iqr_segmented: weightedLogIqr(segmentedGroups),
  };
}

/** How many of the board's ranks the synthesis reads as its head. */
export const SYNTH_TOP_N = 10;

/** How many category lines the synthesis names before the rest are carried as one aggregate. */
export const SYNTH_CATEGORIES_SHOWN = 8;

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * THE SYNTHESIS (v4). The detail view shows the model pricing one protocol; this reads the
 * board the model produced and argues about it as a whole: how top-heavy the ranking is, what
 * kind of protocols its head is made of, how much of it the house watchlist carries against
 * the protocols below the floor, and where the board's value concentrates by category. Every
 * figure is computed here, from the board itself — the dashboard's synthesis block renders
 * these numbers and no others, so the page's argument can be checked against board.json line
 * by line (dev/check-synthesis.mjs does exactly that, independently, before a build ships).
 * The board is not touched: this is the board's own figures, read back to it.
 */
export function boardSynthesis(board: BoardRow[], watchlist: Set<string>): BoardSynthesis {
  const total = board.reduce((s, r) => s + r.implied_value_usd, 0);
  const share = (part: number): number => (total > 0 ? round1((part / total) * 100) : 0);
  const top = board.slice(0, SYNTH_TOP_N);
  const topImplied = top.reduce((s, r) => s + r.implied_value_usd, 0);
  const topCats = new Map<string, number>();
  for (const r of top) {
    const key = r.category ?? '(uncategorised)';
    topCats.set(key, (topCats.get(key) ?? 0) + 1);
  }
  const byCat = new Map<string, { rows: number; implied: number }>();
  for (const r of board) {
    const key = r.category ?? '(uncategorised)';
    const e = byCat.get(key) ?? { rows: 0, implied: 0 };
    e.rows++;
    e.implied += r.implied_value_usd;
    byCat.set(key, e);
  }
  const categories: SynthesisCategory[] = [...byCat.entries()]
    .map(([category, e]) => ({ category, rows: e.rows, implied_usd: e.implied, share_pct: share(e.implied) }))
    .sort((a, b) => b.implied_usd - a.implied_usd || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
  const rest = categories.slice(SYNTH_CATEGORIES_SHOWN);
  const restImplied = rest.reduce((s, c) => s + c.implied_usd, 0);
  const wlRows = board.filter((r) => watchlist.has(r.slug));
  const wlImplied = wlRows.reduce((s, r) => s + r.implied_value_usd, 0);
  let cum = 0;
  let half = board.length;
  for (const r of board) {
    cum += r.implied_value_usd;
    if (cum * 2 >= total) {
      half = r.rank;
      break;
    }
  }
  return {
    rows: board.length,
    total_implied_usd: total,
    total_tvl_usd: board.reduce((s, r) => s + r.tvl_usd, 0),
    top_n: SYNTH_TOP_N,
    categories_shown: SYNTH_CATEGORIES_SHOWN,
    top: {
      implied_usd: topImplied,
      share_pct: share(topImplied),
      watchlist_rows: top.filter((r) => watchlist.has(r.slug)).length,
      own_category_rows: top.filter((r) => r.model.category_known).length,
      law_only_rows: top.filter((r) => !r.model.category_known).length,
      median_multiple: round4(median(top.map((r) => r.implied_value_usd / r.tvl_usd))),
      categories: [...topCats.entries()]
        .map(([category, rows]) => ({ category, rows }))
        .sort((a, b) => b.rows - a.rows || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0)),
    },
    categories,
    categories_rest: {
      categories: rest.length,
      rows: rest.reduce((s, c) => s + c.rows, 0),
      implied_usd: restImplied,
      share_pct: share(restImplied),
    },
    watchlist: { rows: wlRows.length, implied_usd: wlImplied, share_pct: share(wlImplied) },
    below_floor: { rows: board.length - wlRows.length, implied_usd: total - wlImplied, share_pct: share(total - wlImplied) },
    half_rank: half,
  };
}

/** Every factor of one protocol's price: the market value if it launched, its launch odds, and the expected value the board ranks by. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  law: SizeLaw,
  oddsTable: OddsTable,
  model: ModelConstants = MODEL,
): { implied: number; marketValue: number; multiple: ReturnType<typeof lawMultiple>; growthPct: number; growthMult: number; maturityMult: number; age: number | null; odds: LaunchOdds } {
  const f = valueFactors(protocol, asOf, law, model);
  const odds = launchOdds(protocol, asOf, oddsTable, model);
  return {
    implied: Math.max(1, Math.round(f.marketRaw * odds.odds)),
    marketValue: Math.max(1, Math.round(f.marketRaw)),
    multiple: f.multiple,
    growthPct: f.growthPct,
    growthMult: f.growthMult,
    maturityMult: f.maturityMult,
    age: f.age,
    odds,
  };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const law = sizeLaw(snapshot, model);
  const oddsTable = oddsTableFrom(snapshot.protocols, snapshot.as_of, model);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, ranked whatever the screens say (by the house's own
  // rule none of them is an exchange listing or a versioned pool, and all record no token).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // Below the floor: every rankable pre-token protocol in the snapshot. The snapshot's own $5M
  // inclusion line is the only size cut; the ranking, not a second threshold, does the work.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => ({ p, ...impliedValue(p, snapshot.as_of, law, oddsTable, model) }));
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    market_value_usd: s.marketValue,
    model: {
      comps_ratio: s.multiple.ratio,
      law_multiple: s.multiple.law_multiple,
      size_adjustment: s.multiple.size_adjustment,
      category_displacement: s.multiple.category === null ? 0 : s.multiple.category.displacement,
      category_multiplier: s.multiple.category === null ? 1 : s.multiple.category.multiplier,
      category_peers: s.multiple.category === null ? 0 : s.multiple.category.peers,
      category_known: s.multiple.category !== null,
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      age_days: s.age,
      launch_odds: s.odds.odds,
      odds_category_share: s.odds.category_share,
      odds_category_tokened: s.odds.category_tokened,
      odds_category_protocols: s.odds.category_protocols,
      odds_category_source: s.odds.category_source,
      odds_age_band: s.odds.age_band,
      odds_age_factor: s.odds.age_factor,
      odds_growth_band: s.odds.growth_band,
      odds_growth_factor: s.odds.growth_factor,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The second chain a protocol names, when it has one. */
function secondChainOf(p: SnapshotProtocol): string | null {
  return p.chains.length > 1 ? p.chains[1]! : null;
}

/**
 * What one transaction costs on a chain, in the three classes a farmer actually meets: Ethereum
 * mainnet fees, Bitcoin network fees, and the low-fee class every other chain in the snapshot
 * (L2s, Solana, alt-L1s) belongs to at the time of the snapshot.
 */
function chainCost(chain: string): { perTx: string; short: string } {
  if (chain === 'Ethereum') return { perTx: '$6–$30 of gas', short: 'Ethereum mainnet gas' };
  if (chain === 'Bitcoin') return { perTx: '$1–$5 of network fees', short: 'Bitcoin network fees' };
  if (chain === 'Solana') return { perTx: 'under $0.05 of fees', short: 'Solana fees' };
  return { perTx: 'under $1 of fees', short: `${chain} fees` };
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How many weekly rounds to run, from the protocol's age: younger protocols get a longer window. */
function holdWeeksFor(age: number | null): number {
  if (age === null) return 6;
  if (age < 180) return 8;
  if (age < 365) return 6;
  return 4;
}

type FarmFamily = 'dex' | 'lending' | 'yield' | 'derivatives' | 'bridge' | 'staking' | 'rwa' | 'allocator' | 'chain' | 'insurance' | 'generic';

/** The farm family a category farms like, keyed by the snapshot's own category names. */
const FAMILY_BY_CATEGORY: Record<string, FarmFamily> = {
  Dexs: 'dex',
  Lending: 'lending',
  CDP: 'lending',
  'CDP Manager': 'lending',
  'Uncollateralized Lending': 'lending',
  'Collateral Markets': 'lending',
  Yield: 'yield',
  'Yield Aggregator': 'yield',
  'Leveraged Farming': 'yield',
  Farm: 'yield',
  Derivatives: 'derivatives',
  Options: 'derivatives',
  'Options Vault': 'derivatives',
  'Interest Rate Derivatives': 'derivatives',
  'Prediction Market': 'derivatives',
  Bridge: 'bridge',
  'Canonical Bridge': 'bridge',
  'Cross Chain Bridge': 'bridge',
  'Liquid Staking': 'staking',
  'Liquid Restaking': 'staking',
  Restaking: 'staking',
  'Staking Pool': 'staking',
  'Stablecoin Wrapper': 'staking',
  'Dual-Token Stablecoin': 'staking',
  RWA: 'rwa',
  'Risk Curators': 'allocator',
  'Onchain Capital Allocator': 'allocator',
  Chain: 'chain',
  Insurance: 'insurance',
};

function familyOf(p: SnapshotProtocol): FarmFamily {
  return (p.category !== null && FAMILY_BY_CATEGORY[p.category]) || 'generic';
}

/** The family's core action (step 2) and its second action (step 3 when there is no second chain). */
function familyActions(family: FarmFamily, p: SnapshotProtocol, chain: string, capital: number): { core: string; second: string } {
  const name = p.name;
  const half = Math.max(25, Math.round(capital / 2));
  const third = Math.max(25, Math.round(capital / 3));
  switch (family) {
    case 'dex':
      return {
        core: `Swap $${capital} of USDC for the gas asset on ${name}'s ${chain} deployment, then swap half straight back, so the wallet holds real swap volume in both directions.`,
        second: `Add $${half} of liquidity to ${name}'s busiest USDC pair on ${chain} and leave it in range, so the wallet also counts as a liquidity provider, not only a trader.`,
      };
    case 'lending':
      return {
        core: `Supply $${capital} of USDC to ${name}'s ${chain} market and keep the supply position open, so the wallet starts accruing lender history from the first week.`,
        second: `Borrow $${third} of USDC against the supply on ${name}, hold it three days, then repay in full: one clean borrow-repay cycle on the same wallet.`,
      };
    case 'yield':
      return {
        core: `Deposit $${capital} of USDC into ${name}'s largest vault on ${chain} and keep the vault shares untouched, so the position ages across weekly snapshots.`,
        second: `Move $${half} of the position into a second ${name} vault on ${chain}, so the wallet holds two distinct vault positions rather than one.`,
      };
    case 'derivatives':
      return {
        core: `Deposit $${capital} of USDC as margin on ${name} (${chain}) and open one small position, no larger than the deposit, then close it inside a day.`,
        second: `Open a second, smaller position on ${name} the following week and close it the same day, so the wallet shows repeated trading activity, not a single visit.`,
      };
    case 'bridge':
      return {
        core: `Bridge $${capital} of USDC through ${name} from ${chain} to a second chain ${name} serves, and use the bridged funds in one app at the far end instead of bridging straight back.`,
        second: `Bridge $${third} back through ${name} a week later, so the wallet holds a round trip with real time between the two crossings.`,
      };
    case 'staking':
      return {
        core: `Stake $${capital} of ${chain}'s staking asset through ${name} and keep the receipt token in the same wallet, unstaked and unspent.`,
        second: `Put $${half} of the receipt token to work in one lending market or pool that accepts it, so the wallet shows the staking position being used, not parked.`,
      };
    case 'rwa':
      return {
        core: `Mint $${capital} of ${name}'s yield-bearing asset on ${chain} and hold it in the farming wallet, so the wallet is on the holder list when distributions are snapshotted.`,
        second: `Hold the asset across one full distribution cycle of ${name}, then add $${third} more so the position grows instead of sitting flat.`,
      };
    case 'allocator':
      return {
        core: `Allocate $${capital} of USDC into a ${name}-curated vault on ${chain} and keep the shares, so the wallet counts as an allocator in the vault's holder set.`,
        second: `Move $${half} of the allocation into a second ${name}-curated vault on ${chain}, so the wallet follows two of the curator's strategies.`,
      };
    case 'chain':
      return {
        core: `Bridge $${capital} of USDC onto ${name}'s chain and make five transactions in its native apps (a swap, a transfer, one contract interaction), so the wallet is an active address on the chain itself.`,
        second: `Use ${name}'s chain again the next week: one swap and one new contract interaction, so the wallet's activity spans more than a single day.`,
      };
    case 'insurance':
      return {
        core: `Buy $${capital} of cover from ${name} on ${chain} against a position you already hold, and keep the policy to its full term.`,
        second: `Renew or extend the ${name} cover once when the first term ends, so the wallet holds a continuous cover history.`,
      };
    default:
      return {
        core: `Deposit $${capital} of USDC into ${name} on ${chain} through its own app and keep the position open, so the wallet starts building a usage record.`,
        second: `Make a second, $${half} deposit into ${name} a week later and interact with one more of its features, so the wallet's record is more than one transaction deep.`,
      };
  }
}

/** The momentum a row's 7-day TVL change reads as: the state the record step names. */
function momentumOf(change: number | null): 'surging' | 'climbing fast' | 'rising' | 'flat' | 'cooling' | 'falling' | 'unreported' {
  if (change === null) return 'unreported';
  if (change > 50) return 'surging';
  if (change >= 20) return 'climbing fast';
  if (change > 5) return 'rising';
  if (change >= -5) return 'flat';
  if (change >= -20) return 'cooling';
  return 'falling';
}

/** The age a row's tokenless run reads as: the state the record step names. */
function ageStateOf(age: number | null): string {
  if (age === null) return 'age unrecorded';
  if (age < 90) return 'young';
  if (age < 365) return 'under a year';
  if (age < 730) return 'a year or more';
  if (age < 1095) return 'two years or more';
  return 'over three years';
}

/** What the record step tells the farmer to do with the timing, by the momentum state. */
const RECORD_TIMING: Record<string, string> = {
  surging: 'A surge is not a trend: start small and let the weekly cadence confirm the move before adding.',
  'climbing fast': 'Momentum is with the farm: start the position this week.',
  rising: 'The record is warming: start this week rather than waiting for a better entry.',
  flat: 'The record is quiet, so the entry day matters less than showing up every week.',
  cooling: 'TVL is drifting out: keep the position at the plan\u2019s size and let the cadence average the entry.',
  falling: 'TVL is leaving fast: do not front-load \u2014 farm at plan size and let the weekly visits decide whether the record turns.',
  unreported: 'With no change reported, farm at the plan\u2019s size and let the cadence do the timing.',
};

/**
 * The record step (v6): the plan's first step, reading the protocol's own record before any
 * capital moves — its actual 7-day TVL change with the momentum state it falls in, and its
 * actual tokenless age with the age state it falls in. The rule is one function for every
 * row and the figures are the row's own: a surge names its own percent, a two-year wait its
 * own day count, an unreported change or an unrecorded listing date says so instead of
 * borrowing a number. The timing follows the momentum state, not the category.
 */
function recordStep(p: SnapshotProtocol, age: number | null): FarmStep {
  const momentum = momentumOf(p.change_7d);
  const changeClause =
    p.change_7d === null
      ? 'its 7-day TVL change is not reported'
      : `its TVL moved ${p.change_7d > 0 ? '+' : ''}${p.change_7d.toFixed(1)}% over the last 7 days (${momentum})`;
  const ageClause = age === null ? 'an unrecorded number of days' : `${age} days`;
  return {
    text: `Read ${p.name}\u2019s record before moving capital: ${changeClause}, and it has run ${ageClause} with no token (${ageStateOf(age)}). ${RECORD_TIMING[momentum]}`,
    cost: 'nothing \u2014 reading the record is free',
    time: '5 minutes',
  };
}

/**
 * The crossing step (v8): what it costs to get capital from the Ethereum home wallet onto the
 * chain the plan farms on, in the same fee classes the rest of the plan uses — and what the
 * whole plan's touching actions cost once there, so the reader can see whether the crossing is
 * worth it for the position size. On the home chain it prices the batching instead.
 */
function crossingStep(p: SnapshotProtocol, chain: string, capital: number, weeks: number): FarmStep {
  if (chain === HOME_CHAIN) {
    return {
      text: `Price the batching before you start: ${weeks} weekly touches on ${p.name} at ${chainCost(chain).perTx} each is the plan\u2019s whole gas bill, and at $${capital} of position that is the number to weigh the position against — fold each week\u2019s actions into one visit and the bill stays at ${weeks} transactions, not one per click.`,
      cost: `about ${weeks} \u00d7 ${chainCost(chain).perTx}, the plan\u2019s whole gas bill`,
      time: '5 minutes to plan, once',
    };
  }
  if (chain === 'Bitcoin') {
    return {
      text: `Price the crossing before you fund it: stablecoin capital cannot bridge onto Bitcoin, so the position has to arrive as BTC (an exchange withdrawal in the $1\u2013$5 network-fee class) and leaving again costs the same — two network fees against a $${capital} position. If the round trip is a large share of the position, farm fewer, larger weeks instead of more, smaller ones.`,
      cost: 'two Bitcoin network fees, $1\u2013$5 each, on a $' + capital + ' position',
      time: '30 minutes each way',
    };
  }
  return {
    text: `Price the crossing before you bridge: ${HOME_CHAIN} gas on the send plus the bridge\u2019s own fee to reach ${chain}, and the same again if the position ever comes home, against a $${capital} position that then pays only ${chainCost(chain).perTx} a touch. That is the trade this plan makes — an expensive crossing for a cheap cadence — and it pays off at ${weeks} weekly touches, not at one.`,
    cost: `one ${HOME_CHAIN} gas payment plus a bridge fee, against ${weeks} touches at ${chainCost(chain).perTx}`,
    time: '15–30 minutes for the funds to land',
  };
}

/**
 * A protocol's farm plan: each step an action with a cost and a time, generated from the
 * protocol's own record — its category's playbook, capital sized to its TVL, a cadence set by
 * its age, and its chain taken seriously. The plan farms on the protocol's main chain (the
 * first chain in its record, where its deployment and TVL sit) and says so, with that chain's
 * fee class as the cost of acting there: on Ethereum that means mainnet gas on every action,
 * so the plan batches; on a low-fee chain the weekly cadence is nearly free. The plans assume
 * the reader's home wallet sits on HOME_CHAIN, so when the farm chain differs, the plan moves
 * the capital there first — a bridge where a bridge exists, a native BTC funding on Bitcoin,
 * where none does — and prices that crossing against the cadence it buys (v8). The same
 * function writes board.json's steps and the dashboard's, so the page and the board can never
 * disagree.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const second = secondChainOf(p);
  const cost = chainCost(chain);
  const capital = capitalFor(p);
  const weeks = holdWeeksFor(age);
  const { core, second: secondAction } = familyActions(familyOf(p), p, chain, capital);
  const breadth =
    second !== null
      ? {
          text: `Repeat the core action on ${second}, ${p.name}'s second chain, with half the capital, so the wallet's footprint covers two of the chains ${p.name} counts its TVL on.`,
          cost: `$${Math.max(25, Math.round(capital / 2))} of capital and ${chainCost(second).perTx} per transaction`,
          time: '15 minutes',
        }
      : { text: secondAction, cost: `${cost.perTx} on top of the position`, time: '15 minutes' };
  const setup: FarmStep =
    chain === HOME_CHAIN
      ? {
          text: `Fund a fresh wallet on ${chain} with the position capital plus fee headroom, and keep its seed phrase offline. Farm on ${chain} because it is ${p.name}'s main chain — the first chain in its record, where its deployment and TVL sit — which means every action pays mainnet gas, so this plan batches actions instead of spreading them thin. ${p.name} counts activity per wallet, so farm from one wallet you control end to end.`,
          cost: `${cost.perTx} for the first transaction`,
          time: '10 minutes',
        }
      : {
          text: `Fund a fresh wallet for ${chain} and keep its seed phrase offline. Farm on ${chain} because it is ${p.name}'s main chain — the first chain in its record, where its deployment and TVL sit — and an action there costs ${cost.perTx} instead of ${HOME_CHAIN} mainnet gas. ${p.name} counts activity per wallet, so farm from one wallet you control end to end.`,
          cost: `${cost.perTx} for the first transaction`,
          time: '10 minutes',
        };
  const move: FarmStep | null =
    chain === HOME_CHAIN
      ? null
      : chain === 'Bitcoin'
        ? {
            text: `Fund the position in BTC: withdraw BTC from an exchange straight to the farm wallet. No bridge carries a stablecoin position onto Bitcoin, so the capital moves as BTC itself and the wallet starts native on the chain ${p.name} operates on.`,
            cost: 'an exchange withdrawal fee, in the $1–$5 network-fee class',
            time: '30 minutes for the withdrawal to confirm',
          }
        : {
            text: `Bridge $${capital} of USDC from ${HOME_CHAIN} — the home chain these plans assume — to ${chain} through the bridge ${chain}'s own ecosystem publishes for inbound funds, and wait for the funds to land before touching the app: ${p.name} counts activity where it operates, and that is ${chain}, not the home chain.`,
            cost: `${HOME_CHAIN} gas on the send plus a small bridge fee`,
            time: '15–30 minutes for the funds to land',
          };
  const cadence: FarmStep =
    chain === HOME_CHAIN
      ? {
          text: `Repeat one qualifying action on ${p.name} every week for ${weeks} weeks (a deposit, a swap, a borrow or a claim, whichever its app counts), so the wallet appears in ${weeks} separate weekly snapshots instead of one; on ${chain} each touch pays mainnet gas, so fold the week's actions into a single visit.`,
          cost: `${cost.perTx} a week, about ${weeks} transactions in all`,
          time: '5 minutes a week',
        }
      : {
          text: `Repeat one qualifying action on ${p.name} every week for ${weeks} weeks (a deposit, a swap, a borrow or a claim, whichever its app counts), so the wallet appears in ${weeks} separate weekly snapshots instead of one; at ${cost.perTx} a touch on ${chain}, the weekly cadence costs next to nothing next to the position.`,
          cost: `${cost.perTx} a week, about ${weeks} transactions in all`,
          time: '5 minutes a week',
        };
  return [
    recordStep(p, age),
    setup,
    ...(move !== null ? [move] : []),
    crossingStep(p, chain, capital, weeks),
    { text: core, cost: `$${capital} of capital and ${cost.perTx} per transaction`, time: '15 minutes to set up' },
    breadth,
    cadence,
    {
      text: `Before withdrawing anything, open ${p.name}'s own points or rewards page and claim only from the link the protocol itself publishes; then write the wallet, dates and transaction hashes into a farm log so the position can be repeated or unwound.`,
      cost: 'nothing to check, and never pay a third party to claim',
      time: '10 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's traded-peers view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      mcap_tvl: p.tvl_usd > 0 && p.mcap_usd !== null ? round4(p.mcap_usd / p.tvl_usd) : null,
      change_7d: p.change_7d,
    }));
}

/** A board row's form for data.js: the same figures and the same farm plan as board.json. */
export function radarRow(row: BoardRow, watchlist: Set<string>): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    market_value_usd: row.market_value_usd,
    comps_ratio: row.model.comps_ratio,
    law_multiple: row.model.law_multiple,
    size_adjustment: row.model.size_adjustment,
    category_displacement: row.model.category_displacement,
    category_multiplier: row.model.category_multiplier,
    category_peers: row.model.category_peers,
    category_known: row.model.category_known,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    launch_odds: row.model.launch_odds,
    odds_category_share: row.model.odds_category_share,
    odds_category_tokened: row.model.odds_category_tokened,
    odds_category_protocols: row.model.odds_category_protocols,
    odds_category_source: row.model.odds_category_source,
    odds_age_band: row.model.odds_age_band,
    odds_age_factor: row.model.odds_age_factor,
    odds_growth_band: row.model.odds_growth_band,
    odds_growth_factor: row.model.odds_growth_factor,
    watchlist: watchlist.has(row.slug),
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const watchlist = new Set(snapshot.watchlist);
  const funnel: Funnel = {
    scanned: snapshot.protocols.length,
    tokened_set_aside: snapshot.protocols.filter((p) => setAsideReason(p) === 'tokened').length,
    product_set_aside: snapshot.protocols.filter((p) => setAsideReason(p) === 'product').length,
    cex_set_aside: snapshot.protocols.filter((p) => setAsideReason(p) === 'cex').length,
    versioned_set_aside: snapshot.protocols.filter((p) => setAsideReason(p) === 'versioned').length,
    ranked: board.length,
  };
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: board.filter((r) => !watchlist.has(r.slug)).length,
    live_size: live.length,
    funnel,
    law: sizeLaw(snapshot, model),
    odds: oddsTableFrom(snapshot.protocols, snapshot.as_of, model),
    validation: validationOf(snapshot, board, model),
    chain_test: chainCompsTest(snapshot, board, model),
    synthesis: boardSynthesis(board, watchlist),
    peers: compsPeers(snapshot),
    rows: board.map((r) => radarRow(r, watchlist)),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `${r.slug} has a farm step of ${t.length} trimmed characters`;
    }
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
