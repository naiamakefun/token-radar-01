// The local replica of token-radar-01's seven validity gates, plus determinism: dev/check-gates.mjs.
//
// It is deliberately NOT an import of the entry's model: it reads main.ts's output as the scorer
// would (from /output), parses board.json itself, re-derives the dossier with the vendor library
// the gate uses, and re-checks each line of RULES.txt's gate list. What it proves is that a build
// passes the shape the scorer refuses on — not that the numbers are good. The numbers have their
// own checks (dev/check-synthesis.mjs, dev/check-validation.mjs).
//
// Usage, from the repository root:
//   node dev/check-gates.mjs
// It builds twice into two temporary output directories, compares every file byte for byte,
// then runs the seven gate lines over the first build.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES } from '../vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const repo = resolve(here, '..');
/** The sealed input the build reads: the kit's, or the one named on the command line. */
const inputArg = process.argv[2] ?? process.env.MAKEFUN_INPUT ?? '/tmp/kit/token-radar-01-kit/input/snapshot.json';
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');

/** The bounty's own caps (kit.json dossier_max_bytes, RULES.txt screenshots). */
const DOSSIER_CAP = 1_572_864;
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAP = 524_288;
const DASHBOARD_CAP = { max_files: 400, max_bytes: 4_194_304 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

const snapshot = JSON.parse(readFileSync(inputFile, 'utf8'));
const slugs = new Set(snapshot.protocols.map((p) => p.slug));
const watchlist = new Set(snapshot.watchlist);

let failures = 0;
function line(ok, name, detail) {
  if (!ok) failures++;
  process.stdout.write(`${ok ? 'PASS' : 'FAIL'}  ${name} — ${detail}\n`);
}

/** A fresh build into a temp directory, returning that directory. */
function build() {
  const out = mkdtempSync(join(tmpdir(), 'token-radar-gate-'));
  execFileSync(process.execPath, [join(repo, 'main.ts'), '--input', inputFile, '--output', out], {
    cwd: repo,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, MAKEFUN_OUTPUT_DIR: out },
  });
  return out;
}

const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

/** Every regular file under a directory, as relative paths, in path order. */
function walk(root, rel = '') {
  const out = [];
  for (const e of readdirSync(join(root, rel), { withFileTypes: true })) {
    const p = rel === '' ? e.name : `${rel}/${e.name}`;
    if (e.isDirectory()) out.push(...walk(root, p));
    else if (e.isFile()) out.push(p);
  }
  return out.sort();
}

// ---------------------------------------------------------------- determinism

const runA = build();
const runB = build();
const filesA = walk(runA);
const filesB = walk(runB);
const sameSet = filesA.length === filesB.length && filesA.every((f, i) => f === filesB[i]);
const differing = sameSet ? filesA.filter((f) => sha(join(runA, f)) !== sha(join(runB, f))) : filesA;
line(
  sameSet && differing.length === 0,
  'determinism',
  sameSet
    ? `${filesA.length} files in each run, ${differing.length === 0 ? 'every file byte-identical (sha256)' : `${differing.length} differ: ${differing.join(', ')}`}`
    : `the two runs wrote different file sets: ${filesA.length} against ${filesB.length}`,
);

const out = runA;

// ---------------------------------------------------------------- dashboard_files

const dashDir = join(out, 'dashboard');
const dashFiles = existsSync(dashDir) ? walk(dashDir) : [];
const dashBytes = dashFiles.reduce((n, f) => n + statSync(join(dashDir, f)).size, 0);
const hasHtml = dashFiles.some((f) => f.endsWith('.html'));
const hasCss = dashFiles.some((f) => f.endsWith('.css'));
const hasJs = dashFiles.some((f) => f.endsWith('.js'));
const remoteRefs = [];
for (const f of dashFiles) {
  const text = readFileSync(join(dashDir, f), 'utf8');
  if (/https?:\/\//.test(text)) remoteRefs.push(f);
}
line(
  dashFiles.length > 0 && hasHtml && hasCss && hasJs && dashFiles.length <= DASHBOARD_CAP.max_files && dashBytes <= DASHBOARD_CAP.max_bytes && remoteRefs.length === 0,
  'dashboard_files',
  `${dashFiles.length} files, ${dashBytes} bytes total, index.html + css + js present, ${remoteRefs.length === 0 ? 'no network addresses' : `network address in ${remoteRefs.join(', ')}`}`,
);

// ---------------------------------------------------------------- board_file

const boardPath = join(out, 'board.json');
const rawBoard = JSON.parse(readFileSync(boardPath, 'utf8'));
const rows = Array.isArray(rawBoard) ? rawBoard : rawBoard.rows;
const invented = rows.filter((r) => !slugs.has(r.slug));
const badShape = rows.filter(
  (r) =>
    typeof r.slug !== 'string' ||
    typeof r.name !== 'string' ||
    r.name.length === 0 ||
    !Number.isSafeInteger(r.rank) ||
    r.rank <= 0 ||
    !Number.isSafeInteger(r.implied_value_usd) ||
    r.implied_value_usd <= 0 ||
    r.implied_value_usd > 100_000_000_000_000 ||
    !Array.isArray(r.farm_steps),
);
line(
  rows.length >= 100 && rows.length <= 4000 && invented.length === 0 && badShape.length === 0,
  'board_file',
  `${rows.length} rows, ${(statSync(boardPath).size / 1024).toFixed(1)} KiB, ${invented.length === 0 ? 'every slug in the snapshot' : `invented slugs: ${invented.slice(0, 3).map((r) => r.slug).join(', ')}`}, ranks and implied values whole and in range`,
);

// ---------------------------------------------------------------- sorted_by_value

const ranks = rows.map((r) => r.rank).sort((a, b) => a - b);
const ranksOk = ranks.length === rows.length && ranks.every((r, i) => r === i + 1);
let monotone = true;
for (let i = 1; i < rows.length; i++) if (rows[i].implied_value_usd > rows[i - 1].implied_value_usd) monotone = false;
const allEqual = rows.length >= 2 && rows.every((r) => r.implied_value_usd === rows[0].implied_value_usd);
line(
  ranksOk && monotone && !allEqual,
  'sorted_by_value',
  `ranks exactly 1..${rows.length}, implied value never rises as rank ascends, values not all equal`,
);

// ---------------------------------------------------------------- coverage

const missing = [...watchlist].filter((s) => !rows.some((r) => r.slug === s));
line(missing.length === 0, 'coverage', missing.length === 0 ? `all ${watchlist.size} watchlist slugs on the board` : `missing: ${missing.slice(0, 5).join(', ')}`);

// ---------------------------------------------------------------- farm_steps

const stepCounts = new Map();
const badSteps = [];
for (const r of rows) {
  stepCounts.set(r.farm_steps.length, (stepCounts.get(r.farm_steps.length) ?? 0) + 1);
  if (r.farm_steps.length < 3 || r.farm_steps.length > 12) badSteps.push(`${r.slug}: ${r.farm_steps.length} steps`);
  for (const s of r.farm_steps) {
    const t = String(s).trim();
    if (t.length < 20 || t.length > 600) badSteps.push(`${r.slug}: a step of ${t.length} chars`);
  }
}
const stepSummary = [...stepCounts.entries()].sort((a, b) => a[0] - b[0]).map(([n, c]) => `${c} rows hold ${n}`).join(', ');
line(badSteps.length === 0, 'farm_steps', badSteps.length === 0 ? `every row holds 3..12 steps, each 20..600 trimmed chars (${stepSummary})` : badSteps.slice(0, 3).join('; '));

// ---------------------------------------------------------------- screenshots

const shotDir = join(out, 'screenshots');
const shots = existsSync(shotDir) ? readdirSync(shotDir).filter((n) => !n.startsWith('.')).sort() : [];
const shotIssues = [];
const shotDetail = [];
for (const name of shots) {
  const path = join(shotDir, name);
  const size = statSync(path).size;
  const bytes = readFileSync(path);
  const isPng = bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const isJpeg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (!IMAGE_NAME.test(name)) shotIssues.push(`${name}: bad name`);
  if (size > SCREENSHOT_CAP) shotIssues.push(`${name}: ${size} bytes`);
  if (!isPng && !isJpeg) shotIssues.push(`${name}: not PNG/JPEG`);
  let w = 0;
  let h = 0;
  if (isPng) {
    w = bytes.readUInt32BE(16);
    h = bytes.readUInt32BE(20);
    const long = Math.max(w, h);
    const short = Math.min(w, h);
    if (long > 1440) shotIssues.push(`${name}: long side ${long}`);
    if (short < 800) shotIssues.push(`${name}: short side ${short}`);
  }
  shotDetail.push(`${name} ${w}x${h} ${(size / 1024).toFixed(1)} KiB`);
}
line(
  shots.length >= 3 && shots.length <= 4 && shotIssues.length === 0,
  'screenshots',
  shotIssues.length === 0 ? shotDetail.join('; ') : shotIssues.join('; '),
);

// ---------------------------------------------------------------- dossier_matches

const dossierPath = join(out, 'dossier.json');
const onDisk = readFileSync(dossierPath);
const rebuilt = buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: { max: 4, max_bytes: SCREENSHOT_CAP }, dashboard: DASHBOARD_CAP });
const byteEqual = Buffer.compare(Buffer.from(rebuilt), onDisk) === 0;
const dossierDoc = JSON.parse(onDisk.toString('utf8'));
const textBytes = Buffer.byteLength(dossierDoc.text, 'utf8');
line(
  byteEqual && onDisk.length <= DOSSIER_CAP,
  'dossier_matches',
  `${byteEqual ? 'recomputed dossier byte-identical' : 'recomputed dossier DIFFERS'} (${(onDisk.length / 1024).toFixed(1)} KiB, cap ${(DOSSIER_CAP / 1024).toFixed(0)} KiB; source text ${textBytes} of ${TEXT_MAX_BYTES} bytes, ${dossierDoc.images.length} images, cover ${dossierDoc.images[0]?.name ?? '—'})`,
);

process.stdout.write(`\n${failures === 0 ? '8/8 checks passed' : `${failures} of 8 checks failed`}\n`);
process.exit(failures === 0 ? 0 : 1);
