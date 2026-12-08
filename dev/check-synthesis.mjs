// The synthesis consistency gate: dev/check-synthesis.mjs.
//
// The dashboard argues about the board as a whole (how top-heavy it is, what its head is made of,
// where its value concentrates). Every one of those figures is computed by the program and carried
// in data.js under `synthesis`; this check recomputes each of them independently — from board.json,
// with its own code, importing nothing from lib/model.ts — and fails on the first field that does
// not reproduce. A page whose argument cannot be rebuilt from the board it describes is a page
// making claims, not reporting figures.
//
// Usage, from the repository root:
//   node dev/check-synthesis.mjs [--input <snapshot.json>] [--out <build dir>]

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repo = resolve(here, '..');

/** The contract, restated here so this file is not a copy of the model's own definitions. */
const TOP_N = 10;
const CATEGORIES_SHOWN = 8;
const round1 = (n) => Math.round(n * 10) / 10;
const round4 = (n) => Math.round(n * 1e4) / 1e4;

function arg(name, fallback) {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 && at + 1 < process.argv.length ? process.argv[at + 1] : fallback;
}

const inputFile = arg('input', process.env.MAKEFUN_INPUT ?? '/tmp/kit/token-radar-01-kit/input/snapshot.json');
const snapshot = JSON.parse(readFileSync(expandInput(inputFile), 'utf8'));
const watchlist = new Set(snapshot.watchlist);

function expandInput(p) {
  return p.endsWith('.json') ? p : join(p, 'snapshot.json');
}

let outDir = arg('out', '');
if (outDir === '') {
  outDir = mkdtempSync(join(tmpdir(), 'token-radar-synth-'));
  execFileSync(process.execPath, [join(repo, 'main.ts'), '--input', inputFile, '--output', outDir], {
    cwd: repo,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, MAKEFUN_OUTPUT_DIR: outDir },
  });
}

const rawBoard = JSON.parse(readFileSync(join(outDir, 'board.json'), 'utf8'));
const board = (Array.isArray(rawBoard) ? rawBoard : rawBoard.rows).slice().sort((a, b) => a.rank - b.rank);
const dataText = readFileSync(join(outDir, 'data.js'), 'utf8');
const RADAR = JSON.parse(dataText.replace(/^\s*window\.RADAR\s*=\s*/, '').replace(/;\s*$/, ''));
const S = RADAR.synthesis;

let failures = 0;
const failuresList = [];
function expect(group, name, actual, claimed) {
  const ok = actual === claimed;
  if (!ok) {
    failures++;
    failuresList.push(`${group}: ${name} — recomputed ${JSON.stringify(actual)}, page claims ${JSON.stringify(claimed)}`);
  }
  return ok;
}
function group(name, fn) {
  const before = failures;
  fn();
  process.stdout.write(`${failures === before ? 'PASS' : 'FAIL'}  ${name}${failures === before ? '' : ` (${failures - before} field${failures - before === 1 ? '' : 's'})`}\n`);
}

// ---------------------------------------------------------------- the recomputation

const total = board.reduce((s, r) => s + r.implied_value_usd, 0);
const share = (part) => (total > 0 ? round1((part / total) * 100) : 0);
const median = (values) => {
  const a = [...values].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 === 1 ? a[m] : (a[m - 1] + a[m]) / 2;
};

group('totals', () => {
  expect('totals', 'rows', board.length, S.rows);
  expect('totals', 'total_implied_usd', total, S.total_implied_usd);
  expect('totals', 'total_tvl_usd', board.reduce((s, r) => s + r.tvl_usd, 0), S.total_tvl_usd);
  expect('totals', 'top_n (declared)', TOP_N, S.top_n);
  expect('totals', 'categories_shown (declared)', CATEGORIES_SHOWN, S.categories_shown);
});

group('the head', () => {
  const top = board.slice(0, TOP_N);
  const topImplied = top.reduce((s, r) => s + r.implied_value_usd, 0);
  expect('head', 'implied_usd', topImplied, S.top.implied_usd);
  expect('head', 'share_pct', share(topImplied), S.top.share_pct);
  expect('head', 'watchlist_rows', top.filter((r) => watchlist.has(r.slug)).length, S.top.watchlist_rows);
  expect('head', 'own_category_rows', top.filter((r) => r.model.category_known === true).length, S.top.own_category_rows);
  expect('head', 'law_only_rows', top.filter((r) => r.model.category_known !== true).length, S.top.law_only_rows);
  expect('head', 'median_multiple', round4(median(top.map((r) => r.implied_value_usd / r.tvl_usd))), S.top.median_multiple);
  const cats = new Map();
  for (const r of top) cats.set(r.category ?? '(uncategorised)', (cats.get(r.category ?? '(uncategorised)') ?? 0) + 1);
  const counted = [...cats.entries()]
    .map(([category, rows]) => ({ category, rows }))
    .sort((a, b) => b.rows - a.rows || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
  expect('head', 'categories', JSON.stringify(counted), JSON.stringify(S.top.categories));
});

group('category concentration', () => {
  const byCat = new Map();
  for (const r of board) {
    const key = r.category ?? '(uncategorised)';
    const e = byCat.get(key) ?? { rows: 0, implied: 0 };
    e.rows++;
    e.implied += r.implied_value_usd;
    byCat.set(key, e);
  }
  const cats = [...byCat.entries()]
    .map(([category, e]) => ({ category, rows: e.rows, implied_usd: e.implied, share_pct: share(e.implied) }))
    .sort((a, b) => b.implied_usd - a.implied_usd || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
  expect('categories', 'lines', cats.length, S.categories.length);
  const n = Math.min(cats.length, S.categories.length);
  for (let i = 0; i < n; i++) {
    expect('categories', `line ${i + 1} category`, cats[i].category, S.categories[i].category);
    expect('categories', `line ${i + 1} rows`, cats[i].rows, S.categories[i].rows);
    expect('categories', `line ${i + 1} implied_usd`, cats[i].implied_usd, S.categories[i].implied_usd);
    expect('categories', `line ${i + 1} share_pct`, cats[i].share_pct, S.categories[i].share_pct);
  }
  const rest = cats.slice(CATEGORIES_SHOWN);
  expect('categories', 'tail categories', rest.length, S.categories_rest.categories);
  expect('categories', 'tail rows', rest.reduce((s, c) => s + c.rows, 0), S.categories_rest.rows);
  expect('categories', 'tail implied_usd', rest.reduce((s, c) => s + c.implied_usd, 0), S.categories_rest.implied_usd);
  expect('categories', 'tail share_pct', share(rest.reduce((s, c) => s + c.implied_usd, 0)), S.categories_rest.share_pct);
});

group('watchlist vs below the floor', () => {
  const wl = board.filter((r) => watchlist.has(r.slug));
  const wlImplied = wl.reduce((s, r) => s + r.implied_value_usd, 0);
  expect('split', 'watchlist rows', wl.length, S.watchlist.rows);
  expect('split', 'watchlist implied_usd', wlImplied, S.watchlist.implied_usd);
  expect('split', 'watchlist share_pct', share(wlImplied), S.watchlist.share_pct);
  expect('split', 'below_floor rows', board.length - wl.length, S.below_floor.rows);
  expect('split', 'below_floor implied_usd', total - wlImplied, S.below_floor.implied_usd);
  expect('split', 'below_floor share_pct', share(total - wlImplied), S.below_floor.share_pct);
});

group('concentration readout', () => {
  let cum = 0;
  let half = board.length;
  for (const r of board) {
    cum += r.implied_value_usd;
    if (cum * 2 >= total) {
      half = r.rank;
      break;
    }
  }
  expect('concentration', 'half_rank', half, S.half_rank);
});

// ---------------------------------------------------------------- the page's own self-audit

group("the page's self-audit", () => {
  // The audit panel on the page recomputes ten figures from the rows it renders and stamps how
  // many reproduce. This check reads the panel's own code and counts the comparisons it makes,
  // so the stamp on the page cannot quietly widen or narrow the audit without this gate failing:
  // the ten figures are the total, the head's implied value and share, the head's median
  // multiple, the half rank, the watchlist's rows, value and share, and the heaviest category's
  // name and share.
  const app = readFileSync(join(outDir, 'dashboard', 'app.js'), 'utf8');
  const at = app.indexOf('var checks = [');
  const end = at >= 0 ? app.indexOf('];', at) : -1;
  const block = at >= 0 && end > at ? app.slice(at, end) : '';
  const comparisons = block
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('var checks') && l !== '];');
  expect('audit', 'the page audits ten figures', comparisons.length, 10);
  // And the figures it audits are exactly the ones this check recomputed above.
  const audited = comparisons.join(' ');
  for (const token of ['total === S.total_implied_usd', 'topImplied === S.top.implied_usd', 'S.top.share_pct', 'S.top.median_multiple', 'halfRank === S.half_rank', 'wlRows === S.watchlist.rows', 'S.watchlist.implied_usd', 'S.watchlist.share_pct', 'S.categories[0].category', 'S.categories[0].share_pct']) {
    expect('audit', `audits ${token}`, audited.includes(token), true);
  }
});


if (failures === 0) {
  process.stdout.write('\nsynthesis check passed — every synthesis figure recomputes from board.json\n');
} else {
  process.stdout.write(`\n${failures} field${failures === 1 ? '' : 's'} did not reproduce:\n`);
  for (const f of failuresList.slice(0, 20)) process.stdout.write(`  ${f}\n`);
  process.exitCode = 1;
}
