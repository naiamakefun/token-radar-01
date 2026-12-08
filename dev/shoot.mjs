// Take the entry's three screenshots from the real page, rendered on the real build.
// Not part of the entry's program: a dev tool. It opens out/dashboard/index.html on file://,
// waits for the page's own render, and captures three frames at the sizes RULES.txt allows
// (long side <= 1440, short side >= 800): the board, a protocol's detail view, a filtered board.
//
// Usage, from the repository root, after a build:
//   node dev/shoot.mjs <out dir> <slug-for-detail> <category-for-filter>

import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repo = resolve(here, '..');
const outDir = resolve(process.argv[2] ?? join(repo, 'out'));
const slug = process.argv[3] ?? '';
const category = process.argv[4] ?? '';

const pageUrl = 'file://' + join(outDir, 'dashboard', 'index.html');
const shotsDir = join(outDir, 'screenshots');
mkdirSync(shotsDir, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'] });

async function open(hash, height) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(pageUrl + (hash ? `#${hash}` : ''), { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('app')?.getAttribute('aria-busy') === 'false', { timeout: 20000 });
  await page.waitForTimeout(400);
  return { page, ctx };
}

// 1. The board: the page as it opens. The viewport is the frame, so no clip can disagree with it.
{
  const { page, ctx } = await open('', 1440);
  await page.screenshot({ path: join(shotsDir, '1-board.png') });
  await ctx.close();
}

// 2. One protocol's detail view: its waterfall, its peer ladder, its farm plan. The hash opens the
//    detail and the page scrolls itself to it; the shot below waits for that scroll to settle and
//    then frames the detail section from its own top edge.
if (slug) {
  const { page, ctx } = await open(`p=${encodeURIComponent(slug)}`, 1200);
  await page.waitForTimeout(500);
  const top = await page.evaluate(() => {
    const el = document.getElementById('detail');
    if (el === null) return 0;
    const y = el.getBoundingClientRect().top + window.scrollY - 16;
    window.scrollTo(0, Math.max(0, y));
    return Math.max(0, y);
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(shotsDir, '2-detail.png') });
  process.stdout.write(`detail frame anchored at y=${Math.round(top)}\n`);
  await ctx.close();
}

// 3. A filtered view: the board narrowed by a category, so the reader sees the filters working.
if (category) {
  const { page, ctx } = await open(`cat=${encodeURIComponent(category)}`, 1320);
  await page.evaluate(() => {
    const el = document.getElementById('boardwrap');
    if (el !== null) window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - 190));
  });
  await page.waitForTimeout(300);
  const count = await page.evaluate(() => document.getElementById('count')?.textContent ?? '');
  await page.screenshot({ path: join(shotsDir, '3-filtered.png') });
  process.stdout.write(`filtered frame: ${count}\n`);
  await ctx.close();
}

await browser.close();
console.log(`wrote ${shotsDir}`);
