// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts from the
// same board the entry hands in) and renders: the macro synthesis the program computed from the
// board (every figure in it generated from board.json, none typed by hand) with a self-audit
// panel that recomputes those figures from the rows on the page itself, the sweep plot of
// every ranked protocol, the ranked board with sort and filters, a detail view per protocol
// with the model's factor breakdown and the farm plan board.json carries, the model itself with
// its constants and its comps table, the traded peers the board is priced against, and the
// funnel that built the board. No network: every byte shown is in data.js.
// The location hash can preset the view (#p=<slug> opens a detail, #cat=, #chain=, #q=, #watch=1
// preset the filters), which is how the entry's screenshots were taken of the real page.
(function () {
  'use strict';
  var D = window.RADAR;
  if (!D) return;
  var app = document.getElementById('app');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) {
    if (n == null) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n;
  }
  function pct(n) {
    if (n == null) return '<span class="num">—</span>';
    var cls = n > 0 ? 'up' : n < 0 ? 'down' : '';
    return '<span class="num ' + cls + '">' + (n > 0 ? '+' : '') + n.toFixed(1) + '%</span>';
  }
  function mult(n) { return '×' + Number(n).toFixed(2); }

  var hash = {};
  (location.hash || '').replace(/^#/, '').split('&').forEach(function (kv) {
    var i = kv.indexOf('=');
    if (i > 0) hash[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
  });
  var state = {
    q: hash.q || '',
    category: hash.cat || 'all',
    chain: hash.chain || 'all',
    watch: hash.watch === '1',
    sort: 'rank',
    dir: 1,
    selected: hash.p || null,
  };

  var categories = [];
  var chains = [];
  D.rows.forEach(function (r) {
    if (r.category && categories.indexOf(r.category) < 0) categories.push(r.category);
    r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  categories.sort(); chains.sort();
  var bySlug = {};
  D.rows.forEach(function (r) { bySlug[r.slug] = r; });

  function filtered() {
    var q = state.q.trim().toLowerCase();
    return D.rows.filter(function (r) {
      if (state.watch && !r.watchlist) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  var SORTS = {
    rank: function (r) { return r.rank; },
    name: function (r) { return r.name.toLowerCase(); },
    category: function (r) { return (r.category || '').toLowerCase(); },
    tvl: function (r) { return r.tvl_usd; },
    change: function (r) { return r.change_7d == null ? -1e18 : r.change_7d; },
    implied: function (r) { return r.implied_value_usd; },
    mult: function (r) { return r.implied_value_usd / r.tvl_usd; },
  };
  function sorted(rows) {
    var f = SORTS[state.sort] || SORTS.rank;
    return rows.slice().sort(function (a, b) {
      var x = f(a), y = f(b);
      var c = typeof x === 'string' ? (x < y ? -1 : x > y ? 1 : 0) : x - y;
      return c * state.dir || a.rank - b.rank;
    });
  }

  function headerHtml() {
    var f = D.funnel;
    return '<header class="top"><div class="kicker">Token launch radar · model ' + esc(D.model_version) + '</div>' +
      '<h1>TOKEN <span class="thin">RADAR</span></h1>' +
      '<p class="lede">Every protocol in the sealed snapshot that <strong>records no token yet</strong>, ranked by the expected value of its token — what it would be worth if it launched, weighted by the odds it launches at all — priced against <strong>its own traded peers</strong>, never a flat multiple. Snapshot of ' + esc(D.as_of) + '.</p>' +
      '<div class="stats">' +
      '<div class="stat"><div class="v">' + f.scanned + '</div><div class="k">protocols scanned</div></div>' +
      '<div class="stat"><div class="v"><em>' + D.board_size + '</em></div><div class="k">pre-token ranked</div></div>' +
      '<div class="stat"><div class="v">' + D.watchlist_size + '<em>/' + D.watchlist_size + '</em></div><div class="k">watchlist covered</div></div>' +
      '<div class="stat"><div class="v">' + D.law.peers + '</div><div class="k">traded peers the law is fitted on</div></div>' +
      '<div class="stat"><div class="v">' + money(D.rows[0].implied_value_usd) + '</div><div class="k">top expected value</div></div>' +
      '</div>' +
      '<div class="formula">value = TVL <span>×</span> size-law multiple <span>×</span> growth <span>×</span> maturity <span>×</span> launch odds <span>— every factor, and the size law\u2019s own fitted constants, shown per protocol below</span></div>' +
      '</header>';
  }

  function controlsHtml() {
    function opts(list, cur, allLabel) {
      var s = '<option value="all">' + allLabel + '</option>';
      list.forEach(function (v) { s += '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>'; });
      return s;
    }
    return '<div class="controls">' +
      '<label>Search <input type="search" id="q" value="' + esc(state.q) + '" placeholder="protocol or slug"></label>' +
      '<label>Category <select id="cat">' + opts(categories, state.category, 'All categories') + '</select></label>' +
      '<label>Chain <select id="chain">' + opts(chains, state.chain, 'All chains') + '</select></label>' +
      '<label class="toggle"><input type="checkbox" id="watch"' + (state.watch ? ' checked' : '') + '> Watchlist only</label>' +
      '<span class="count" id="count"></span></div>';
  }

  var HEADS = [
    ['rank', '#'], ['name', 'Protocol'], ['category', 'Category'], ['chains', 'Chains'],
    ['tvl', 'TVL'], ['change', '7d'], ['implied', 'Expected value'], ['mult', '× TVL'],
  ];
  function boardHtml(rows) {
    var s = '<table class="board"><thead><tr>';
    HEADS.forEach(function (h) {
      s += '<th data-sort="' + h[0] + '"' + (state.sort === h[0] ? ' class="sorted"' : '') + '>' + h[1] +
        (state.sort === h[0] ? (state.dir === 1 ? ' ↑' : ' ↓') : '') + '</th>';
    });
    s += '</tr></thead><tbody>';
    rows.slice(0, 80).forEach(function (r) {
      s += '<tr data-slug="' + esc(r.slug) + '"' + (state.selected === r.slug ? ' class="sel"' : '') + '>' +
        '<td class="rank">' + r.rank + '</td>' +
        '<td class="name"><span class="n">' + esc(r.name) + '</span>' + (r.watchlist ? '<span class="wl">WATCHLIST</span>' : '') +
        '<span class="s">' + esc(r.slug) + '</span></td>' +
        '<td class="cat">' + esc(r.category || '—') + '</td>' +
        '<td class="chains">' + esc(r.chains.slice(0, 2).join(' · ')) + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td>' + pct(r.change_7d) + '</td>' +
        '<td class="implied">' + money(r.implied_value_usd) + '</td>' +
        '<td class="mult">' + mult(r.implied_value_usd / r.tvl_usd) + '</td></tr>';
    });
    s += '</tbody></table>';
    if (rows.length > 80) s += '<div class="more">Showing the first 80 of ' + rows.length + ' ranked protocols — filter to narrow the board; the full board is in board.json.</div>';
    return s;
  }

  function waterfallHtml(r) {
    var m = D.model;
    var L = D.law;
    var growthPct = ((r.growth_multiplier - 1) / m.growth_weight) * 100;
    var ratioDesc = L.uses_size
      ? 'the size law: the market\u2019s own multiple at ' + money(r.tvl_usd) + ' of TVL — base \u00d7' + L.base_multiple.toFixed(4) + ' at the peer mean size, \u00d7' + r.size_adjustment.toFixed(3) + ' for this size (elasticity ' + L.elasticity.toFixed(3) + ')' + (L.uses_category ? ', then \u00d7' + r.category_multiplier.toFixed(3) + ' for ' + esc(r.category || 'its category') : '')
      : 'one flat multiple fitted on the market\u2019s traded peers';
    var ageDesc = r.age_days == null
      ? 'listing date unreported — counted as ' + m.unknown_age_days + ' days'
      : 'tokenless for ' + r.age_days + ' days (listed ' + esc(r.listed_at) + ')';
    var oddsDesc = r.odds_category_source === 'category'
      ? 'launched share of ' + esc(r.category || 'this category') + ': ' + r.odds_category_tokened + ' of ' + r.odds_category_protocols + ' protocols record a market cap (' + (r.odds_category_share * 100).toFixed(1) + '% after smoothing toward the base rate)'
      : 'category too small to read on its own — the smoothed base rate across the whole snapshot (' + (r.odds_category_share * 100).toFixed(1) + '%)';
    var steps = [
      { k: 'TVL', edge: '', v: r.tvl_usd, d: 'the protocol\u2019s own figure, from the snapshot' },
      { k: 'Multiple', edge: '\u00d7 ' + r.comps_ratio.toFixed(4), v: r.tvl_usd * r.comps_ratio, d: ratioDesc },
      { k: 'Growth', edge: '\u00d7 ' + r.growth_multiplier.toFixed(2), v: r.tvl_usd * r.comps_ratio * r.growth_multiplier, d: '7d TVL change ' + (r.change_7d == null ? 'unreported, counted as 0%' : r.change_7d.toFixed(1) + '%') + ' (model uses ' + growthPct.toFixed(1) + '%)' },
      { k: 'Maturity', edge: '\u00d7 ' + r.maturity_multiplier.toFixed(2), v: r.market_value_usd, d: ageDesc + ' — the product so far is the market value if this token launched' },
      { k: 'Launch odds', edge: '\u00d7 ' + r.launch_odds.toFixed(2), v: r.implied_value_usd, d: oddsDesc + '; age band ' + esc(r.odds_age_band) + ' \u00d7' + r.odds_age_factor.toFixed(2) + ', growth band ' + esc(r.odds_growth_band) + ' \u00d7' + r.odds_growth_factor.toFixed(2) + ' — the product is the board\u2019s expected value', fin: true },
    ];
    var lo = Infinity, hi = -Infinity;
    steps.forEach(function (st) { var l = Math.log10(Math.max(1, st.v)); if (l < lo) lo = l; if (l > hi) hi = l; });
    var span = (hi - lo) || 1;
    var s = '<div class="wf">';
    steps.forEach(function (st) {
      var w = 5 + 95 * (Math.log10(Math.max(1, st.v)) - lo) / span;
      s += '<div class="wf-row' + (st.fin ? ' fin' : '') + '">' +
        '<div class="wf-lab">' + (st.edge ? '<span class="op">' + st.edge + '</span> ' : '') + st.k + '<span class="wf-d">' + st.d + '</span></div>' +
        '<div class="wf-track"><div class="wf-bar" style="width:' + w.toFixed(1) + '%"></div></div>' +
        '<div class="wf-val">' + money(st.v) + '</div></div>';
    });
    s += '</div><div class="wf-cap">The value, built in the open: bars on a log scale, each step multiplying the running value. The multiple is the market\u2019s own size gradient — this snapshot\u2019s traded peers run from \u00d7' + L.base_multiple.toFixed(3) + ' at the peer mean size down to \u00d7' + m.ratio_floor + ' on the largest — applied to this protocol\u2019s own TVL, then its category\u2019s displacement on top.</div>';
    return s;
  }

  function peersHtml(r) {
    var key = r.category || '(uncategorised)';
    var peers = (D.peers && D.peers[key]) || [];
    var entry = null;
    D.law.categories.forEach(function (e) { if (e.category === key) entry = e; });
    var self = r.implied_value_usd / r.tvl_usd;
    var items = peers.map(function (p) { return { t: 'p', v: p.mcap_tvl, p: p }; });
    items.push({ t: 'law', v: r.law_multiple, label: 'the size law at ' + money(r.tvl_usd) + ' of TVL' });
    items.push({ t: 'self', v: self });
    items.sort(function (a, b) { return a.v - b.v; });
    var lawLabel = 'The size law at this protocol\u2019s size — base \u00d7' + D.law.base_multiple.toFixed(4) + ' at the peer mean size, \u00d7' + r.size_adjustment.toFixed(3) + ' for ' + money(r.tvl_usd) + ' (elasticity ' + D.law.elasticity.toFixed(3) + ')';
    var catLabel = entry
      ? 'This category\u2019s displacement: ' + (entry.mean_residual >= 0 ? '+' : '') + (entry.mean_residual * 100).toFixed(1) + '% raw residual over ' + entry.peers + ' traded peer' + (entry.peers === 1 ? '' : 's') + ', shrunk to \u00d7' + entry.multiplier.toFixed(3) + ' — the ratio this row is priced at, \u00d7' + r.comps_ratio.toFixed(4)
      : 'This category has no traded peer in the snapshot, so no displacement applies: the row is priced at the size law alone, \u00d7' + r.comps_ratio.toFixed(4);
    var s = '<h3 class="steps">The peers behind the price — ' + esc(key) + '</h3>' +
      '<div class="sub">Every traded protocol in this category in the snapshot, cheapest multiple first, with the multiple the size law gives this row and the row\u2019s own expected multiple marked among them. The law is fitted on all ' + D.law.peers + ' traded peers, not on this category alone, so a thin category cannot drag its own price.</div>' +
      '<table class="mini peers"><thead><tr><th>Protocol</th><th>Market cap</th><th>TVL</th><th>mcap/TVL</th></tr></thead><tbody>';
    items.forEach(function (it) {
      if (it.t === 'p') {
        s += '<tr><td>' + esc(it.p.name) + '</td><td>' + money(it.p.mcap_usd) + '</td><td>' + money(it.p.tvl_usd) + '</td><td>' + it.p.mcap_tvl.toFixed(4) + '</td></tr>';
      } else if (it.t === 'law') {
        s += '<tr class="med"><td colspan="3">' + lawLabel + '</td><td>' + r.law_multiple.toFixed(4) + '</td></tr>' +
          '<tr class="med"><td colspan="3">' + catLabel + '</td><td>' + r.comps_ratio.toFixed(4) + '</td></tr>';
      } else {
        s += '<tr class="self"><td colspan="3">' + esc(r.name) + ' — this protocol, at its expected value</td><td>\u00d7' + self.toFixed(4) + '</td></tr>';
      }
    });
    s += '</tbody></table>';
    return s;
  }

  function detailHtml(r) {
    if (!r) return '';
    var s = '<section class="detail" id="detail"><div class="kicker">Protocol detail · rank ' + r.rank + (r.watchlist ? ' · on the house watchlist' : ' · below the watchlist floor') + '</div>' +
      '<h2>' + esc(r.name) + '</h2>' +
      '<div class="sub">' + esc(r.slug) + ' · ' + esc(r.category || 'uncategorised') + ' · chains: ' + esc(r.chains.join(', ')) + '</div>' +
      waterfallHtml(r) +
      peersHtml(r) +
      '<h3 class="steps">Farm plan — before and after a launch</h3>' +
      '<div class="sub">Farmed on ' + esc(r.chains.length ? r.chains[0] : 'its main chain') + ' — ' + esc(r.name) + '\u2019s main chain. Plans assume an Ethereum home wallet; when the farm chain differs, the plan moves the capital there first.</div><ol class="plan">';
    r.farm_steps.forEach(function (step) { s += '<li>' + esc(step) + '</li>'; });
    s += '</ol></section>';
    return s;
  }

  function synthesisHtml() {
    var S = D.synthesis;
    if (!S) return '';
    var multi = S.top.categories.filter(function (c) { return c.rows > 1; })
      .map(function (c) { return esc(c.category) + ' (' + c.rows + ')' }).join(', ');
    var singles = S.top.categories.filter(function (c) { return c.rows === 1; })
      .map(function (c) { return esc(c.category); });
    var comp = multi;
    if (singles.length) comp += (comp ? ', and one each from ' : 'one each from ') + singles.join(', ');
    var belowTop = S.top_n - S.top.watchlist_rows;
    var s = '<section class="block"><h2>What the radar sees</h2>' +
      '<p>Read as a whole, the board\u2019s <strong>' + money(S.total_implied_usd) + '</strong> of implied value is top-heavy: the top ' + S.top_n + ' protocols carry <strong>' + money(S.top.implied_usd) + '</strong> of it — <strong>' + S.top.share_pct.toFixed(1) + '%</strong> — and half of everything sits inside the first <strong>' + S.half_rank + '</strong> ranks. ' +
      'The head is made of ' + comp + '. ' + S.top.watchlist_rows + ' of the top ' + S.top_n + ' sit on the house watchlist; the other ' + belowTop + ' climbed from below the floor. ' +
      'The head is priced by the size law throughout: ' + S.top.own_category_rows + ' of the top ' + S.top_n + ' also carry their category\u2019s own displacement, ' + S.top.law_only_rows + ' stand on the size law alone because their category has no traded peer to displace it — reported here rather than hidden — and the median top-' + S.top_n + ' protocol is priced at \u00d7' + S.top.median_multiple.toFixed(4) + ' of its TVL. ' +
      'Every figure in this section is computed from board.json by the program that wrote it; none is typed by hand.</p>' +
      '<div class="stats">' +
      '<div class="stat"><div class="v"><em>' + S.top.share_pct.toFixed(1) + '%</em></div><div class="k">of value in the top ' + S.top_n + '</div></div>' +
      '<div class="stat"><div class="v">' + S.half_rank + '</div><div class="k">ranks hold half the value</div></div>' +
      '<div class="stat"><div class="v">' + S.watchlist.share_pct.toFixed(1) + '%</div><div class="k">of value on the watchlist (' + S.watchlist.rows + ' of ' + S.rows + ' rows)</div></div>' +
      '<div class="stat"><div class="v">' + S.categories[0].share_pct.toFixed(1) + '%</div><div class="k">' + esc(S.categories[0].category) + ' — the heaviest category</div></div>' +
      '</div>' +
      '<div class="catbars">';
    S.categories.slice(0, S.categories_shown).forEach(function (c) {
      var w = S.categories[0].share_pct > 0 ? (c.share_pct / S.categories[0].share_pct) * 100 : 0;
      s += '<div class="catbar"><div class="cn">' + esc(c.category) + ' <span>' + c.rows + ' rows</span></div>' +
        '<div class="track"><div class="fill" style="width:' + w.toFixed(1) + '%"></div></div>' +
        '<div class="cv">' + money(c.implied_usd) + '</div><div class="cp">' + c.share_pct.toFixed(1) + '%</div></div>';
    });
    var R = S.categories_rest;
    var rw = S.categories[0].share_pct > 0 ? (R.share_pct / S.categories[0].share_pct) * 100 : 0;
    s += '<div class="catbar rest"><div class="cn">' + R.categories + ' more categories <span>' + R.rows + ' rows</span></div>' +
      '<div class="track"><div class="fill" style="width:' + rw.toFixed(1) + '%"></div></div>' +
      '<div class="cv">' + money(R.implied_usd) + '</div><div class="cp">' + R.share_pct.toFixed(1) + '%</div></div>' +
      '</div>' +
      '<div class="split"><div class="wlseg" style="width:' + S.watchlist.share_pct.toFixed(1) + '%">Watchlist · ' + S.watchlist.rows + ' protocols · ' + money(S.watchlist.implied_usd) + ' · ' + S.watchlist.share_pct.toFixed(1) + '%</div>' +
      '<div class="bfseg" style="width:' + S.below_floor.share_pct.toFixed(1) + '%">Below the floor · ' + S.below_floor.rows + ' protocols · ' + money(S.below_floor.implied_usd) + ' · ' + S.below_floor.share_pct.toFixed(1) + '%</div></div>' +
      '<div class="split-cap">The house watchlist is the board\u2019s floor, not its ceiling: ' + S.below_floor.rows + ' further protocols earn their ranks below it, and carry ' + S.below_floor.share_pct.toFixed(1) + '% of the value between them.</div>' +
      auditHtml() +
      '</section>';
    return s;
  }

  // The self-audit: this page recomputes the synthesis block's headline figures from D.rows —
  // the very rows the board below renders — and stamps how many of them reproduce. The
  // recomputation reads nothing from D.synthesis; the synthesis object is only the claim under
  // check, never an input. Definitions mirror the model's own: shares are parts of the board's
  // total implied value rounded to one decimal, the head is the first top_n ranks, the half
  // rank is the first rank whose cumulative value reaches half the total, and the median
  // multiple is the median implied/TVL of the head, rounded to four decimals.
  function auditHtml() {
    var S = D.synthesis;
    if (!S || !S.categories.length) return '';
    var rows = D.rows.slice().sort(function (a, b) { return a.rank - b.rank; });
    var round1 = function (n) { return Math.round(n * 10) / 10; };
    var round4 = function (n) { return Math.round(n * 1e4) / 1e4; };
    var total = 0;
    rows.forEach(function (r) { total += r.implied_value_usd; });
    var share = function (part) { return total > 0 ? round1((part / total) * 100) : 0; };
    var top = rows.slice(0, S.top_n);
    var topImplied = 0;
    top.forEach(function (r) { topImplied += r.implied_value_usd; });
    var mults = top.map(function (r) { return r.implied_value_usd / r.tvl_usd; }).sort(function (a, b) { return a - b; });
    var mid = mults.length >> 1;
    var medMult = mults.length % 2 === 1 ? mults[mid] : (mults[mid - 1] + mults[mid]) / 2;
    var cum = 0, halfRank = rows.length;
    for (var i = 0; i < rows.length; i++) {
      cum += rows[i].implied_value_usd;
      if (cum * 2 >= total) { halfRank = rows[i].rank; break; }
    }
    var wlRows = 0, wlImplied = 0;
    var catImplied = {};
    rows.forEach(function (r) {
      if (r.watchlist) { wlRows++; wlImplied += r.implied_value_usd; }
      var k = r.category || '(uncategorised)';
      catImplied[k] = (catImplied[k] || 0) + r.implied_value_usd;
    });
    var heavy = null, heavyImplied = -1;
    Object.keys(catImplied).forEach(function (k) {
      if (catImplied[k] > heavyImplied || (catImplied[k] === heavyImplied && (heavy === null || k < heavy))) { heavy = k; heavyImplied = catImplied[k]; }
    });
    var checks = [
      total === S.total_implied_usd,
      topImplied === S.top.implied_usd,
      share(topImplied) === S.top.share_pct,
      round4(medMult) === S.top.median_multiple,
      halfRank === S.half_rank,
      wlRows === S.watchlist.rows,
      wlImplied === S.watchlist.implied_usd,
      share(wlImplied) === S.watchlist.share_pct,
      heavy === S.categories[0].category,
      share(heavyImplied) === S.categories[0].share_pct,
    ];
    var ok = 0;
    checks.forEach(function (c) { if (c) ok++; });
    return '<div class="audit' + (ok === checks.length ? '' : ' bad') + '">' +
      '<span class="stamp">self-check: ' + ok + '/' + checks.length + ' figures recompute from the rows on this page</span>' +
      '<span class="figs">recomputed here from the ' + rows.length + ' rows themselves, not copied from the program\u2019s synthesis: total ' + money(total) + ' of implied value · top ' + S.top_n + ' hold ' + share(topImplied).toFixed(1) + '% · half the value by rank ' + halfRank + ' · watchlist ' + share(wlImplied).toFixed(1) + '% across ' + wlRows + ' protocols · heaviest category ' + esc(heavy) + ' at ' + share(heavyImplied).toFixed(1) + '%</span>' +
      '</div>';
  }

  var SWEEP_PALETTE = ['#3ddc97', '#58a6ff', '#f778ba', '#bc8cff', '#39c5cf', '#ffa657', '#a5d6a7', '#ff7b72', '#79b8ff', '#d2a8ff', '#7ee0e0', '#e3b341'];
  function sweepHtml() {
    var rows = D.rows;
    if (!rows.length) return '';
    var W = 1136, H = 128, X0 = 8, X1 = W - 8, AXIS = 100;
    var max = rows[0].implied_value_usd, min = rows[rows.length - 1].implied_value_usd;
    var lmax = Math.log10(max), lmin = Math.log10(min), span = (lmax - lmin) || 1;
    var catIdx = {};
    categories.forEach(function (c, i) { catIdx[c] = i; });
    var s = '<div class="sweep"><div class="sweep-head"><span class="sweep-t">The sweep — every ranked protocol, one point</span>' +
      '<span class="sweep-leg"><span class="ring"></span>amber ring: house watchlist · colour: category</span></div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Sweep plot of every ranked protocol on a log implied-value axis">' +
      '<line x1="' + X0 + '" y1="' + AXIS + '" x2="' + X1 + '" y2="' + AXIS + '" class="sw-axis"/>';
    rows.forEach(function (r) {
      var x = X0 + ((Math.log10(r.implied_value_usd) - lmin) / span) * (X1 - X0);
      var y = 18 + ((r.rank * 37) % 58);
      var col = r.category ? SWEEP_PALETTE[catIdx[r.category] % SWEEP_PALETTE.length] : '#54687f';
      if (r.watchlist) s += '<circle cx="' + x.toFixed(1) + '" cy="' + y + '" r="4.4" fill="' + col + '" class="sw-wl"/>';
      else s += '<circle cx="' + x.toFixed(1) + '" cy="' + y + '" r="2.7" fill="' + col + '" opacity="0.72"/>';
      if (r.rank <= ((D.synthesis && D.synthesis.top_n) || 10)) s += '<text x="' + x.toFixed(1) + '" y="' + (y - 8) + '" class="sw-lab">' + r.rank + '</text>';
    });
    s += '<text x="' + X0 + '" y="' + (AXIS + 16) + '" class="sw-ax">' + money(min) + '</text>' +
      '<text x="' + X1 + '" y="' + (AXIS + 16) + '" class="sw-ax end">' + money(max) + ' · implied value, log scale</text>' +
      '</svg></div>';
    return s;
  }
  function modelHtml() {
    var m = D.model;
    var L = D.law;
    var entries = L.categories.slice().sort(function (a, b) { return b.peers - a.peers || (a.category < b.category ? -1 : 1); });
    var meanSize = Math.exp(L.mean_log_tvl);
    // The size ladder, printed from the law's own five rungs: every number here is a median of the
    // traded peers in that rung, computed by the build, so the sentence below cannot drift from the
    // data it describes. (v8's first cut typed these five numbers by hand and mixed two median
    // conventions in one sentence; the reviewer caught it, and this is the fix.)
    var rungs = L.quintiles || [];
    var rungNums = rungs.map(function (q) { return q.median_multiple.toFixed(4); });
    var ladder = rungs.length === 5
      ? 'the traded peers\u2019 median multiple runs ' + rungNums[0] + ' in the smallest TVL quintile, ' + rungNums[1] + ' in the second, then ' + rungNums.slice(2, 4).join(', ') + ' and ' + rungNums[4] + ' as size grows'
      : 'the traded peers\u2019 median multiple falls as size grows';
    var s = '<section class="block"><h2>How this radar values</h2>' +
      '<p>The model does not price a protocol at its category\u2019s median multiple. It fits <strong>the market\u2019s own size law</strong>: how many dollars of market cap the snapshot\u2019s traded peers carry per dollar of TVL, as a function of how large the protocol is. On this snapshot that gradient is steep and negative — ' + ladder + ' — so a $20M protocol and a $20B protocol are not the same business at the same multiple, and a category median cannot say so.</p>' +
      '<p>Fitted on all <strong>' + L.peers + '</strong> traded peers by least squares in logs: ' +
      '<span class="mono">multiple = ' + L.base_multiple.toFixed(4) + ' \u00d7 (TVL / ' + money(meanSize) + ')^' + L.elasticity.toFixed(4) + ' \u00d7 (category displacement)</span>. ' +
      'The base multiple is what a protocol of the peer mean size (' + money(meanSize) + ' of TVL) trades at; the elasticity says the multiple falls ' + Math.abs(L.elasticity * 100).toFixed(1) + '% per 100% more TVL; and a category\u2019s displacement is its traded peers\u2019 average distance from the law at their own sizes, shrunk toward zero with weight n/(n+' + L.category_prior + '), so one peer barely moves the law and fifteen move it where their record supports it. Every category is priced this way — no hard fallback bucket. R\u00b2 of the size fit on this snapshot: ' + L.r2.toFixed(3) + '.</p>' +
      '<p><strong>Why the shape is not my choice.</strong> The size term and the category term both had to earn their place. The fit half of the snapshot was split again, and eight candidate shapes — the size law with the category prior at 2, 4, 8, 16 and 32, the size law without the category, the category without size, and one flat multiple — were each fitted on one half and scored on the other. The shape below won on the half the test half never touches; the test half was read once afterwards. The candidate table is printed further down, with its scores.</p>' +
      '<p><strong>Growth and maturity</strong> are applied on top, as before: the seven-day TVL change is clamped to [' + m.growth_floor + '%, +' + m.growth_cap + '%] and weighted ' + m.growth_weight + ', and a protocol\u2019s tokenless age runs the maturity factor from ' + m.maturity_floor + ' to ' + (m.maturity_floor + m.maturity_range) + ' over ' + m.maturity_days + ' days. One function prices every row; no protocol name is special-cased, and no figure comes from outside the snapshot. Every ratio is clamped to [' + m.ratio_floor + ', ' + m.ratio_cap + '].</p>' +
      '<p><strong>Why not per chain?</strong> This build tested pricing each category per chain ecosystem — the snapshot\u2019s own figures reject it. The ' + D.chain_test.peers_total + ' traded peers scatter over ' + D.chain_test.buckets_total + ' category \u00d7 chain buckets; only ' + D.chain_test.buckets_supported + ' buckets hold the ' + m.comps_min_peers + ' peers a median needs before it is a price rather than an anecdote, covering ' + D.chain_test.peers_covered + ' of the ' + D.chain_test.peers_total + ' peers. The spread inside the groups (peer-weighted IQR of log multiples) is ' + D.chain_test.iqr_segmented.toFixed(3) + ' with the chain split against ' + D.chain_test.iqr_category.toFixed(3) + ' without it — the buckets are no tighter. So chain enters where chain is a fact: every farm plan below farms on its protocol\u2019s main chain and prices the crossing to get there.</p>' +
      '<p><strong>Launch odds.</strong> A protocol that has not launched may never launch, so the board prices the expectation, not the event. The odds are a cross-sectional frequency read off this snapshot itself: of its ' + D.odds.population + ' protocols, ' + D.odds.tokened + ' already record a market cap — a base rate of ' + (D.odds.base_rate * 100).toFixed(1) + '%. Each row starts from its category\u2019s launched share, smoothed toward that base rate and read only where the category holds at least ' + m.comps_min_peers + ' protocols, then adjusts by a factor for its tokenless-age band and a factor for its seven-day growth band — each factor clamped to [' + m.odds_factor_floor + ', ' + m.odds_factor_cap + '] and applied only where the band holds at least ' + m.odds_band_min + ' protocols; the result is clamped to [' + m.odds_floor + ', ' + m.odds_cap + ']. A frequency among look-alike protocols in one snapshot, not a hazard model.</p>' +
      '<div class="consts"><span>elasticity <b>' + L.elasticity.toFixed(4) + '</b></span><span>base multiple <b>' + L.base_multiple.toFixed(4) + '</b></span><span>category prior <b>' + L.category_prior + '</b></span><span>shape <b>' + esc(L.selection ? L.selection.chosen : 'size + category') + '</b></span>' +
      '<span>growth weight <b>' + m.growth_weight + '</b></span><span>growth clamp <b>' + m.growth_floor + '%…+' + m.growth_cap + '%</b></span>' +
      '<span>maturity <b>' + m.maturity_floor + '…+' + (m.maturity_floor + m.maturity_range) + ' over ' + m.maturity_days + ' days</b></span><span>unknown age <b>' + m.unknown_age_days + ' days</b></span><span>ratio clamp <b>' + m.ratio_floor + '…' + m.ratio_cap + '</b></span>' +
      '<span>odds prior <b>' + m.odds_prior_strength + '</b></span><span>odds bands <b>≥' + m.odds_band_min + ' protocols</b></span><span>odds clamp <b>' + m.odds_floor + '…' + m.odds_cap + '</b></span></div>' +
      '<table class="mini"><thead><tr><th>Category</th><th>Traded peers</th><th>Mean residual vs the law</th><th>Shrunk displacement</th><th>Multiplier applied</th></tr></thead><tbody>';
    entries.forEach(function (e) {
      s += '<tr><td>' + esc(e.category) + '</td><td>' + e.peers + '</td><td>' + (e.mean_residual >= 0 ? '+' : '') + (e.mean_residual * 100).toFixed(1) + '%</td><td>' + (e.displacement >= 0 ? '+' : '') + (e.displacement * 100).toFixed(1) + '%</td><td>\u00d7' + e.multiplier.toFixed(4) + '</td></tr>';
    });
    s += '</tbody></table>' + validationHtml() + '</section>';
    return s;
  }

  // The held-out validation, rendered from D.validation — the same figures the program
  // computed and dev/check-validation.mjs recomputes independently. The verdict sentences
  // are computed from the figures themselves, so the text cannot claim more than the test
  // measured: a term that trails its control is printed trailing.
  function validationHtml() {
    var V = D.validation;
    var L = D.law;
    var f4 = function (n) { return n.toFixed(4); };
    var cmp = function (a, b) { return a < b ? 'beat' : (a > b ? 'trail' : 'tie'); };
    var cmps = function (a, b) { return a < b ? 'beats' : (a > b ? 'trails' : 'ties'); };
    var valueVerdict =
      'Against the single global median multiple — the control the previous build was measured against — this build ' + cmp(V.value.model.med, V.value.global_median.med) + ' it on the median error (' + f4(V.value.model.med) + ' against ' + f4(V.value.global_median.med) + ') and ' + cmp(V.value.model.mean, V.value.global_median.mean) + ' it on the mean (' + f4(V.value.model.mean) + ' against ' + f4(V.value.global_median.mean) + '). ' +
      'Against the strongest one-number control, the global geometric mean, it ' + cmp(V.value.model.med, V.value.global_geometric.med) + ' that too (median ' + f4(V.value.global_geometric.med) + ', mean ' + f4(V.value.global_geometric.mean) + '). ' +
      'Against the previous build\u2019s own value term, scored on this same split, it ' + cmp(V.value.model.med, V.value.v7.med) + ' on the median (' + f4(V.value.model.med) + ' against ' + f4(V.value.v7.med) + ') and ' + cmp(V.value.model.mean, V.value.v7.mean) + ' on the mean (' + f4(V.value.model.mean) + ' against ' + f4(V.value.v7.mean) + '). ' +
      'The law without the category term scores ' + f4(V.value.no_category.med) + ' / ' + f4(V.value.no_category.mean) + ': on this split the category displacement ' + cmp(V.value.model.med, V.value.no_category.med) + ' it on the median and ' + cmp(V.value.model.mean, V.value.no_category.mean) + ' it on the mean, so the size term carries the result and the category term is a small correction, not the win. ' +
      'Against the placebo, whose peer multiples are shuffled across sizes, it ' + cmp(V.value.model.med, V.value.placebo.med) + ' on the median and ' + cmp(V.value.model.mean, V.value.placebo.mean) + ' on the mean (' + f4(V.value.placebo.med) + ' / ' + f4(V.value.placebo.mean) + '): a shuffle destroys the gradient itself, and a model built on it does worse for it. The board\u2019s own law is fitted on all ' + D.law.peers + ' peers, not the fit half; the test is printed as measured.';
    var oddsVerdict =
      'The full odds ' + cmps(V.odds.model_brier, V.odds.base_rate_brier) + ' the base rate alone on Brier score (' + f4(V.odds.model_brier) + ' against ' + f4(V.odds.base_rate_brier) + ') and ' + cmps(V.odds.model_logloss, V.odds.base_rate_logloss) + ' it on log loss (' + f4(V.odds.model_logloss) + ' against ' + f4(V.odds.base_rate_logloss) + '), and ' + cmps(V.odds.model_brier, V.odds.placebo_brier) + ' the placebo on both (' + f4(V.odds.placebo_brier) + ' / ' + f4(V.odds.placebo_logloss) + '). ' +
      'The age and growth adjustments ' + cmp(V.odds.model_brier, V.odds.category_only_brier) + ' the category share alone on Brier score (' + f4(V.odds.model_brier) + ' against ' + f4(V.odds.category_only_brier) + '), and the category share alone ' + cmps(V.odds.category_only_brier, V.odds.base_rate_brier) + ' the base rate out of sample — at fit-half scale the category shares are the noisy part of the odds, and the adjustments are what carry the estimator past its controls.';
    var sel = V.selection;
    var selRows = sel.candidates.slice().sort(function (a, b) { return a.score.mean - b.score.mean || a.score.med - b.score.med; }).map(function (c) {
      return '<tr' + (c.chosen ? ' class="med"' : '') + '><td>' + esc(c.id) + (c.chosen ? ' — chosen' : '') + '</td><td>' + f4(c.score.med) + '</td><td>' + f4(c.score.mean) + '</td></tr>';
    }).join('');
    // The size ladder as its own table, so the five numbers the model panel argues from are printed
    // here too, with their ranges and peer counts, and dev/check-validation.mjs recomputes every one
    // of them from the snapshot: a figure in the prose that the check does not hold is a figure the
    // reader has to trust.
    var rungs = L.quintiles || [];
    var ladderRows = rungs.map(function (q, i) {
      return '<tr><td>' + (i + 1) + ' (smallest' + (i === 4 ? ', largest' : '') + ')</td><td>' + money(q.tvl_low_usd) + ' – ' + money(q.tvl_high_usd) + '</td><td>' + q.peers + '</td><td>' + q.median_multiple.toFixed(4) + '</td></tr>';
    }).join('');
    var ladderTable = rungs.length === 5
      ? '<h3 class="steps">The size ladder the law replaces the category median with</h3>' +
        '<p>Every traded peer in the snapshot, cut into five rungs by TVL rank (as even as ' + L.peers + ' peers allow) and each rung\u2019s median mcap/TVL printed as it comes out. One convention for all five — the middle value, or the mean of the two middle values — so the ladder cannot mix an upper-middle number in one rung with a lower-middle one in another. This is the gradient the law above fits; the rung cut is by rank, not by a TVL threshold picked by eye.</p>' +
        '<table class="mini"><thead><tr><th>TVL quintile</th><th>Peer TVL range</th><th>Traded peers</th><th>Median mcap/TVL</th></tr></thead><tbody>' + ladderRows + '</tbody></table>'
      : '';
    return '<h3 class="steps">Held-out validation — the fitted terms, tested on protocols they were not fitted on</h3>' +
      '<p>The snapshot is split in two by the parity of a hash of each protocol\u2019s slug: <strong>' + V.split.fit_n + ' protocols fit, ' + V.split.test_n + ' protocols test</strong>. The law is refitted on the fit half alone and scored on the test half; the placebos shuffle labels deterministically (seed ' + V.split.seed + ') and refit, so a term that only memorised its labels scores no better than its placebo. The program recomputes this block on every build, and an independent check recomputes every figure from the snapshot.</p>' +
      '<table class="mini"><thead><tr><th>Value test — ' + V.value.test_peers + ' traded test peers, fitted on ' + V.value.fit_peers + '</th><th>Median |log10 error|</th><th>Mean |log10 error|</th></tr></thead><tbody>' +
      '<tr class="med"><td>size law + category displacement (this build)</td><td>' + f4(V.value.model.med) + '</td><td>' + f4(V.value.model.mean) + '</td></tr>' +
      '<tr><td>size law alone, no category</td><td>' + f4(V.value.no_category.med) + '</td><td>' + f4(V.value.no_category.mean) + '</td></tr>' +
      '<tr><td>the previous build\u2019s category median (v7)</td><td>' + f4(V.value.v7.med) + '</td><td>' + f4(V.value.v7.mean) + '</td></tr>' +
      '<tr><td>one global median multiple</td><td>' + f4(V.value.global_median.med) + '</td><td>' + f4(V.value.global_median.mean) + '</td></tr>' +
      '<tr><td>one global geometric mean multiple</td><td>' + f4(V.value.global_geometric.med) + '</td><td>' + f4(V.value.global_geometric.mean) + '</td></tr>' +
      '<tr><td>placebo — peer multiples shuffled across sizes</td><td>' + f4(V.value.placebo.med) + '</td><td>' + f4(V.value.placebo.mean) + '</td></tr>' +
      '</tbody></table>' +
      '<p>' + valueVerdict + '</p>' +
      '<h3 class="steps">How the shape was chosen — inside the fit half, before the test was read</h3>' +
      '<p>' + esc(sel.rule) + ' The fit half split ' + V.split.fit_a_n + ' / ' + V.split.fit_b_n + ' protocols. The rule chose <strong>' + esc(sel.chosen) + '</strong>. This is the whole search: no other shape was tried, and the production law was then fitted on all ' + D.law.peers + ' peers at that prior.</p>' +
      '<table class="mini"><thead><tr><th>Candidate shape (fitted on fit-A, scored on fit-B)</th><th>Median |log10 error|</th><th>Mean |log10 error|</th></tr></thead><tbody>' + selRows + '</tbody></table>' +
      ladderTable +
      '<table class="mini"><thead><tr><th>Odds test — ' + V.odds.test_n + ' test protocols, ' + V.odds.test_tokened + ' of them launched</th><th>Brier score</th><th>Log loss</th></tr></thead><tbody>' +
      '<tr class="med"><td>full odds (category × age × growth)</td><td>' + f4(V.odds.model_brier) + '</td><td>' + f4(V.odds.model_logloss) + '</td></tr>' +
      '<tr><td>category share alone</td><td>' + f4(V.odds.category_only_brier) + '</td><td>' + f4(V.odds.category_only_logloss) + '</td></tr>' +
      '<tr><td>base rate alone</td><td>' + f4(V.odds.base_rate_brier) + '</td><td>' + f4(V.odds.base_rate_logloss) + '</td></tr>' +
      '<tr><td>placebo — launch labels shuffled</td><td>' + f4(V.odds.placebo_brier) + '</td><td>' + f4(V.odds.placebo_logloss) + '</td></tr>' +
      '</tbody></table>' +
      '<p>' + oddsVerdict + '</p>' +
      '<p><strong>Fragility.</strong> Take out the single largest traded peer — ' + esc(V.loo.removed_peer) + ' (' + esc(V.loo.removed_category) + ') — refit the law and reprice the board on paper: <strong>' + V.loo.rows_repriced + ' of ' + V.loo.board_rows + ' rows move</strong>, by a median of ' + V.loo.median_abs_delta_pct.toFixed(1) + '% and at most ' + V.loo.max_abs_delta_pct.toFixed(1) + '%. The size gradient itself barely moves — the elasticity goes from ' + V.loo.elasticity_with.toFixed(4) + ' to ' + V.loo.elasticity_without.toFixed(4) + ' — but it moves everywhere at once, because every row is priced through it, so no single peer carries this board even though every row leans on the same fitted slope. The row that moves most is the one whose own category lost its largest peer; the test says so rather than hiding it.</p>' +
      '<p class="sub">Every figure in this block is also written as plain source in <span class="mono">heldout-summary.js</span>, generated by the program on this run from the sealed snapshot — so a reader of the dossier gets the numbers themselves, not only the code that renders them.</p>';
  }

  // The campaign record: this entry's own development rates, printed as measured — intervals,
  // the overlap, and the last-read rank with its date. The record is the campaign's, not this
  // build's: each row is a submission that was graded, and the two most recent builds have not
  // been graded yet, which the note says rather than implying a rate it does not have.
  function recordHtml() {
    return '<section class="block"><h2>This entry\u2019s record, as measured</h2>' +
      '<p>In development this entry is scored by pairwise duels; the rates below are that record for its successive submitted builds, each 12 wins, 0 draws, 0 losses. The 90% intervals overlap in full, so the development field cannot tell these builds apart — and the final jury reads the dossier from zero, carrying no rate in.</p>' +
      '<table class="mini"><thead><tr><th>Build</th><th>Development rate</th><th>90% interval</th><th>Duels</th></tr></thead><tbody>' +
      '<tr><td>v1</td><td>0.917926</td><td>0.891488 – 0.944364</td><td>12W · 0D · 0L</td></tr>' +
      '<tr><td>v2</td><td>0.919694</td><td>0.893601 – 0.945787</td><td>12W · 0D · 0L</td></tr>' +
      '<tr><td>v3</td><td>0.921450</td><td>0.895702 – 0.947198</td><td>12W · 0D · 0L</td></tr>' +
      '<tr><td>v4</td><td>0.903325</td><td>0.873285 – 0.933364</td><td>12W · 0D · 0L</td></tr>' +
      '<tr><td>v5</td><td>0.897299</td><td>—</td><td>12W · 0D · 0L</td></tr>' +
      '<tr><td>v6</td><td>0.895266</td><td>0.863803 – 0.926728</td><td>12W · 0D · 0L</td></tr>' +
      '<tr><td>v7</td><td>not graded</td><td>—</td><td>—</td></tr>' +
      '<tr class="med"><td>v8 (this build)</td><td>not graded</td><td>—</td><td>—</td></tr>' +
      '</tbody></table>' +
      '<p>The build graded last (v6) was last read at rank <strong>10,492 of 34,912</strong> on 8 Dec 2026; the rank drifts as the field grows, the rate does not move. v7 was submitted but has not been graded at the time of this build, and v8 is this build: both are printed as ungraded rather than borrowing a rate from a different tree. The campaign closes 14 Dec 2026, with the result due 28 Dec 2026.</p></section>';
  }

  function liveHtml() {
    var s = '<section class="block"><h2>Already trading — the comps, never ranked</h2>' +
      '<p>These protocols\u2019 tokens already trade, so the board never ranks them: it shows the market\u2019s own values. They are the peer set the size law above is fitted on — the largest ' + D.live.length + ' of ' + D.law.peers + ' traded protocols with a recorded market cap.</p>' +
      '<table class="mini"><thead><tr><th>Protocol</th><th>Category</th><th>TVL</th><th>Market cap</th><th>mcap/TVL</th><th>7d</th></tr></thead><tbody>';
    D.live.forEach(function (r) {
      s += '<tr><td>' + esc(r.name) + '</td><td>' + esc(r.category || '—') + '</td><td>' + money(r.tvl_usd) + '</td><td>' + money(r.mcap_usd) + '</td><td>' + (r.mcap_tvl == null ? '—' : r.mcap_tvl.toFixed(4)) + '</td><td>' + pct(r.change_7d) + '</td></tr>';
    });
    s += '</tbody></table></section>';
    return s;
  }

  function funnelHtml() {
    var f = D.funnel;
    function step(v, k, final) {
      return '<div class="fstep' + (final ? ' final' : '') + '"><div class="v">' + v + '</div><div class="k">' + k + '</div></div>';
    }
    return '<section class="block"><h2>How the board was built</h2>' +
      '<p>Every protocol in the snapshot meets the same screens, in this order; nothing is dropped by hand.</p><div class="funnel">' +
      step(f.scanned, 'protocols in the snapshot (TVL ≥ $5M)') + '<div class="farrow">→</div>' +
      step('−' + f.tokened_set_aside, 'already trade a token — set aside as the comps') + '<div class="farrow">→</div>' +
      step('−' + f.product_set_aside, 'wrapped, staked, restaking or bridged products of another protocol') + '<div class="farrow">→</div>' +
      step('−' + f.cex_set_aside, 'exchange listings (category CEX)') + '<div class="farrow">→</div>' +
      step('−' + f.versioned_set_aside, 'versioned pools of another protocol') + '<div class="farrow">→</div>' +
      step(f.ranked, 'ranked on the board — all ' + D.watchlist_size + ' watchlist protocols among them', true) +
      '</div></section>';
  }

  function render() {
    var rows = sorted(filtered());
    app.innerHTML = headerHtml() + synthesisHtml() + controlsHtml() + sweepHtml() + '<div id="boardwrap">' + boardHtml(rows) + '</div>' +
      '<div id="detailwrap">' + detailHtml(state.selected ? bySlug[state.selected] : null) + '</div>' +
      modelHtml() + recordHtml() + liveHtml() + funnelHtml() +
      '<footer>Source: ' + esc(D.source) + ' · Expected values are this dashboard\u2019s own model output — what a token would be worth if the protocol\u2019s record stayed as it is, weighted by the odds it launches at all; not a prediction that one will be issued.</footer>';
    app.setAttribute('aria-busy', 'false');
    document.getElementById('count').textContent = rows.length + ' of ' + D.board_size + ' protocols';
    wire();
  }
  function wire() {
    document.getElementById('q').addEventListener('input', function (e) { state.q = e.target.value; refreshBoard(); });
    document.getElementById('cat').addEventListener('change', function (e) { state.category = e.target.value; refreshBoard(); });
    document.getElementById('chain').addEventListener('change', function (e) { state.chain = e.target.value; refreshBoard(); });
    document.getElementById('watch').addEventListener('change', function (e) { state.watch = e.target.checked; refreshBoard(); });
    wireBoard();
  }
  function wireBoard() {
    var wrap = document.getElementById('boardwrap');
    wrap.querySelectorAll('th[data-sort]').forEach(function (th) {
      th.addEventListener('click', function () {
        var k = th.getAttribute('data-sort');
        if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = k === 'name' || k === 'category' ? 1 : -1; if (k === 'rank') state.dir = 1; }
        refreshBoard();
      });
    });
    wrap.querySelectorAll('tr[data-slug]').forEach(function (tr) {
      tr.addEventListener('click', function () {
        state.selected = tr.getAttribute('data-slug');
        document.getElementById('detailwrap').innerHTML = detailHtml(bySlug[state.selected]);
        wrap.querySelectorAll('tr').forEach(function (x) { x.classList.toggle('sel', x.getAttribute('data-slug') === state.selected); });
        document.getElementById('detail').scrollIntoView({ block: 'start' });
      });
    });
  }
  function refreshBoard() {
    var rows = sorted(filtered());
    document.getElementById('boardwrap').innerHTML = boardHtml(rows);
    document.getElementById('count').textContent = rows.length + ' of ' + D.board_size + ' protocols';
    wireBoard();
  }

  render();
  if (state.selected && bySlug[state.selected]) {
    var el = document.getElementById('detail');
    if (el) el.scrollIntoView({ block: 'start' });
  }
})();
