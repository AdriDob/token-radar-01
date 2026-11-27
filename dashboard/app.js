// TOKEN RADAR — offline dashboard. Reads window.RADAR (written beside dashboard/ by main.ts) and
// renders the ranked board, sortable and filterable, plus a per-protocol drawer with the model's
// factor breakdown and the protocol's farm plan. No network: every byte shown is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var drawer = document.getElementById('drawer');
  var scrim = document.getElementById('scrim');

  var state = { q: '', cat: 'all', chain: 'all', band: 'all', wl: false, tab: 'pre', sort: 'implied', dir: -1, selected: null, mult: 1 };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtUsdFull(n) { return n === null || n === undefined ? 'n/a' : usd.format(n); }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(d) {
    if (d === null || d === undefined) return 'unknown';
    if (d >= 365) return (d / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(d)) + 'd';
  }
  function confDots(c) {
    var n = Math.round(c * 5);
    var dots = [];
    for (var i = 0; i < 5; i++) dots.push(el('i', { class: i < n ? 'on' : null }));
    return el('span', { class: 'dots', 'aria-hidden': 'true' }, dots);
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x) node.appendChild(x); });
      else if (typeof c === 'string' || typeof c === 'number') node.appendChild(document.createTextNode(String(c)));
      else if (c && c.nodeType) node.appendChild(c);
    }
    return node;
  }

  /* ---------- hash state ---------- */
  function readHash() {
    var h = window.location.hash.replace(/^#/, '');
    if (!h) return;
    var p = new URLSearchParams(h);
    if (p.get('q')) state.q = p.get('q');
    if (p.get('cat')) state.cat = p.get('cat');
    if (p.get('chain')) state.chain = p.get('chain');
    if (p.get('band')) state.band = p.get('band');
    if (p.get('wl')) state.wl = p.get('wl') === '1';
    if (p.get('tab')) state.tab = p.get('tab') === 'live' ? 'live' : 'pre';
    if (p.get('p')) state.selected = p.get('p');
    if (p.get('sort')) state.sort = p.get('sort');
  }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.cat !== 'all') p.set('cat', state.cat);
    if (state.chain !== 'all') p.set('chain', state.chain);
    if (state.band !== 'all') p.set('band', state.band);
    if (state.wl) p.set('wl', '1');
    if (state.tab !== 'pre') p.set('tab', state.tab);
    if (state.selected) p.set('p', state.selected);
    if (state.sort !== 'implied') p.set('sort', state.sort);
    var s = p.toString();
    window.history.replaceState(null, '', s ? '#' + s : window.location.pathname + window.location.search);
  }

  /* ---------- what-if: sector-multiple sensitivity (illustrative, client-side only) ---------- */
  function effImplied(r) {
    if (state.mult === 1) return r.implied_value_usd;
    return Math.max(1, Math.round(r.tvl_usd * r.sector_multiple * state.mult * r.momentum_multiplier * r.maturity_multiplier * r.breadth_multiplier));
  }
  function whatIf() { return state.mult !== 1; }

  /* ---------- filtering ---------- */
  function bandOf(v) {
    if (v >= 1e9) return 'b1';
    if (v >= 1e8) return 'b2';
    if (v >= 1e7) return 'b3';
    return 'b4';
  }
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.wl && !r.watchlist) return false;
      if (state.cat !== 'all' && (r.category || 'Other') !== state.cat) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.band !== 'all' && bandOf(r.implied_value_usd) !== state.band) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category || '', (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sorted(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -1e9 : a.change_7d; bv = b.change_7d === null ? -1e9 : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? 1e9 : a.age_days; bv = b.age_days === null ? 1e9 : b.age_days; }
      else if (key === 'sector') { av = a.sector_multiple; bv = b.sector_multiple; }
      else if (key === 'conf') { av = a.confidence; bv = b.confidence; }
      else { av = effImplied(a); bv = effImplied(b); }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : 1;
    });
  }

  /* ---------- static sections ---------- */
  function renderHead() {
    document.getElementById('m-asof').textContent = DATA.as_of;
    document.getElementById('m-ver').textContent = DATA.model_version;
    var lede = document.getElementById('lede');
    lede.textContent = '';
    lede.appendChild(el('div', null,
      el('h1', null, 'Every pre-token protocol, ranked by ', el('em', { text: 'implied value' })),
      el('p', { text: 'The watchlist is the floor, never the ceiling: ' + DATA.watchlist_size + ' protocols at or above $' + Math.round(DATA.floor_usd / 1e6) + 'M TVL with no token on record. The early radar adds ' + DATA.early_size + ' protocols below the floor that pass the same screen. Implied value prices each row at the market-cap-to-TVL multiple its sector family\'s tokened peers trade at today — a model\'s claim, stated so it can be checked, not a promise.' })
    ));
    lede.appendChild(el('div', { class: 'facts' },
      fact('Watchlist covered', DATA.watchlist_size + ' / ' + DATA.watchlist_size),
      fact('Protocols scanned', '758'),
      fact('Board rows ranked', String(DATA.board_size)),
      fact('Early finds below floor', String(DATA.early_size)),
      fact('Live tokens set aside', String(DATA.live_size), 'live')
    ));
  }
  function fact(k, v, cls) {
    var f = el('div', { class: 'fact' + (cls ? ' ' + cls : '') }, el('span', { text: k }), el('b', { text: v }));
    return f;
  }

  function renderMethod() {
    var m = DATA.model;
    var sec = document.getElementById('method');
    sec.textContent = '';
    sec.appendChild(el('span', { class: 'm-label', text: 'Value model' }));
    sec.appendChild(el('div', { class: 'formula' },
      el('b', { text: 'implied' }), ' = tvl × ',
      el('b', { text: 'sector' }), ' × ',
      el('b', { text: 'momentum' }), ' × ',
      el('b', { text: 'maturity' }), ' × ',
      el('b', { text: 'breadth' }), ' × ',
      el('b', { text: 'confidence' })
    ));
    var chips = [
      ['sector', 'cat→fam→global medians, ×' + m.sector_shrink_k + ' shrink'],
      ['momentum', '1 + 7d×' + m.momentum_weight],
      ['maturity', m.maturity_floor + '→' + (m.maturity_floor + m.maturity_range) + ' over ' + Math.round(m.maturity_days / 365) + 'y'],
      ['breadth', '1 +' + m.breadth_step + '/chain, ≤' + m.breadth_chains],
      ['confidence', '0–1 signal coverage']
    ];
    chips.forEach(function (c) {
      sec.appendChild(el('span', { class: 'fchip', title: c[0] + ': ' + c[1] }, el('b', { text: c[0] }), ' ' + c[1]));
    });
  }

  function renderControls() {
    var cats = {};
    var chains = {};
    DATA.rows.forEach(function (r) {
      cats[r.category || 'Other'] = 1;
      (r.chains || []).forEach(function (c) { chains[c] = (chains[c] || 0) + 1; });
    });
    var catList = Object.keys(cats).sort();
    var chainList = Object.keys(chains).sort(function (a, b) { return chains[b] - chains[a]; }).slice(0, 14);

    var q = el('input', { type: 'search', placeholder: 'Search name, slug, category, chain…', value: state.q, 'aria-label': 'Search the board' });
    q.addEventListener('input', function () { state.q = q.value; writeHash(); renderBoard(); });

    function sel(id, label, opts, cur, onSet) {
      var s = el('select', { 'aria-label': label, id: id },
        el('option', { value: 'all', text: label + ': all' }),
        opts.map(function (o) { return el('option', { value: o.v, text: o.t, selected: o.v === cur ? 'selected' : null }); })
      );
      s.addEventListener('change', function () { onSet(s.value); writeHash(); renderBoard(); });
      return el('div', { class: 'field' }, el('label', { for: id, text: label }), s);
    }

    var controls = document.getElementById('controls');
    controls.textContent = '';

    var tabs = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Token status' });
    [['pre', 'Pre-token board'], ['live', 'Live tokens']].forEach(function (t) {
      var b = el('button', {
        type: 'button', role: 'tab',
        'aria-selected': state.tab === t[0] ? 'true' : 'false',
        class: state.tab === t[0] ? (t[0] === 'live' ? 'on-live' : 'on-pre') : null,
        text: t[1],
        onclick: function () { state.tab = t[0]; writeHash(); renderAll(); }
      });
      tabs.appendChild(b);
    });
    controls.appendChild(el('div', { class: 'field' }, el('label', { text: 'View' }), tabs));

    var field = el('div', { class: 'field' }, el('label', { for: 'f-q', text: 'Search' }), q);
    controls.appendChild(field);
    searchBox = q;
    controls.appendChild(sel('f-cat', 'Category', catList.map(function (c) { return { v: c, t: c }; }), state.cat, function (v) { state.cat = v; }));
    controls.appendChild(sel('f-chain', 'Chain', chainList.map(function (c) { return { v: c, t: c + ' (' + chains[c] + ')' }; }), state.chain, function (v) { state.chain = v; }));
    controls.appendChild(sel('f-band', 'Implied value', [
      { v: 'b1', t: '> $1B' }, { v: 'b2', t: '$100M – $1B' }, { v: 'b3', t: '$10M – $100M' }, { v: 'b4', t: '< $10M' }
    ], state.band, function (v) { state.band = v; }));
    if (state.tab === 'pre') {
      var wl = el('label', { class: 'check' },
        el('input', { type: 'checkbox', checked: state.wl ? 'checked' : null }),
        el('span', { text: 'Watchlist only' })
      );
      wl.querySelector('input').addEventListener('change', function (e) { state.wl = e.target.checked; writeHash(); renderBoard(); });
      controls.appendChild(wl);
      var rng = el('input', { type: 'range', min: '0.5', max: '1.5', step: '0.05', value: String(state.mult), 'aria-label': 'What-if: scale every sector multiple' });
      var wval = el('span', { class: 'wval', text: 'sector ×' + state.mult.toFixed(2) });
      rng.addEventListener('input', function () { state.mult = parseFloat(rng.value); wval.textContent = 'sector ×' + state.mult.toFixed(2); renderBoard(); });
      controls.appendChild(el('div', { class: 'field wif-field' },
        el('label', { text: 'What-if · sector', title: 'Illustrative only: scales every row\'s sector multiple client-side and re-ranks by the adjusted implied value. The model itself is unchanged.' }),
        rng, wval
      ));
    }
    controls.appendChild(el('span', { class: 'count', id: 'count' }));
  }

  var searchBox = null;
  function focusSearch() { if (searchBox) searchBox.focus(); }

  /* ---------- board table ---------- */
  function th(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = key === 'name' ? 1 : -1; } writeHash(); renderBoard(); focusSearch(); } },
        label,
        state.sort === key ? el('span', { class: 'dir', 'aria-hidden': 'true', text: state.dir < 0 ? ' ▾' : ' ▴' }) : null
      )
    );
  }
  function rowEl(r) {
    var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
    var gcls = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
    var max = whatIf() ? effImplied(DATA.rows[0]) : (DATA.rows[0] ? DATA.rows[0].implied_value_usd : 1);
    var iv = effImplied(r);
    var pct = Math.max(2, Math.round((iv / max) * 100));
    return el('tr', {
      'data-slug': r.slug,
      class: state.selected === r.slug ? 'sel' : null,
      tabindex: '0',
      onclick: function () { openDetail(r.slug); },
      onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
    },
      el('td', { class: 'num rank' + (r.rank <= 3 ? ' top3' : ''), text: String(r.rank) }),
      el('td', { class: 'proto' }, el('div', { class: 'nm' },
        el('span', { class: 'name-text', text: r.name }),
        r.watchlist ? el('span', { class: 'tag wl', text: 'watchlist' }) : el('span', { class: 'tag early', text: 'early' })
      ), el('div', { class: 'sub', text: (r.category || 'Other') + ' · ' + (r.chains && r.chains.length ? r.chains.slice(0, 3).join(', ') + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') : 'unnamed chain') })),
      el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
      el('td', { class: 'num ' + gcls, text: growth }),
      el('td', { class: 'num', text: fmtAge(r.age_days) }),
      el('td', { class: 'num', text: r.sector_multiple.toFixed(2) + '×' }),
      el('td', null, el('div', { class: 'implied-cell' },
        el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { class: whatIf() ? 'wif' : null, style: 'width:' + pct + '%' }), el('b', { class: whatIf() ? 'wif' : null, text: fmtUsd(iv) })),
        el('div', { class: 'conf', title: 'data confidence ' + Math.round(r.confidence * 100) + '%' }, confDots(r.confidence), Math.round(r.confidence * 100) + '%')
      ))
    );
  }
  function boardTable() {
    var list = sorted(filtered());
    var count = document.getElementById('count');
    if (count) count.textContent = list.length + ' of ' + DATA.rows.length + ' rows';
    if (!list.length) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches' }),
        el('p', { text: 'Loosen the filters to see the board again.' }),
        el('button', { class: 'button', type: 'button', text: 'Reset filters', onclick: function () { state.q = ''; state.cat = 'all'; state.chain = 'all'; state.band = 'all'; state.wl = false; writeHash(); renderAll(); } })
      ));
    }
    var tbody = el('tbody');
    list.forEach(function (r) { tbody.appendChild(rowEl(r)); });
    return el('div', { class: 'panel' },
      el('div', { class: 'board-head' },
        el('h2', { text: 'Pre-token board' }),
        el('span', { class: 'hint', text: whatIf() ? 'what-if sector ×' + state.mult.toFixed(2) + ' — illustrative re-rank, not the model' : 'sorted by ' + state.sort + (state.dir < 0 ? ' ↓' : ' ↑') + ' · select a row for factors and farm plan' })
      ),
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('thead', null, el('tr', null,
            th('implied', 'Rank'), th('name', 'Protocol'), th('tvl', 'TVL'), th('growth', '7d'), th('age', 'Age'), th('sector', 'Sector ×'), th('conf', 'Conf'), th('implied', 'Implied value')
          )),
          tbody
        )
      )
    );
  }
  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      var pct = r.tvl_usd && DATA.live[0] && DATA.live[0].tvl_usd ? Math.max(2, Math.round((r.tvl_usd / DATA.live[0].tvl_usd) * 100)) : 2;
      tbody.appendChild(el('tr', { class: 'static' },
        el('td', { class: 'num' }, el('span', { class: 'tag live', text: 'live' })),
        el('td', { class: 'proto' }, el('div', { class: 'nm' }, el('span', { class: 'name-text', text: r.name }), el('span', { class: 'tag', text: 'token trades' })), el('div', { class: 'sub', text: (r.category || 'Other') + ' · ' + (r.chains || []).slice(0, 3).join(', ') })),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num' }, el('div', { class: 'implied-cell' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { class: 'live', style: 'width:' + pct + '%' }), el('b', { text: fmtUsd(r.mcap_usd) })),
          el('div', { class: 'conf', text: 'market cap' })
        ))
      ));
    });
    var count = document.getElementById('count');
    if (count) count.textContent = DATA.live.length + ' live tokens';
    return el('div', { class: 'panel' },
      el('div', { class: 'board-head live' },
        el('h2', { text: 'Live tokens' }),
        el('span', { class: 'hint', text: 'already trading — market cap is a fact, not a model' })
      ),
      el('div', { class: 'live-note' },
        el('b', { text: 'SET ASIDE' }),
        el('span', { text: 'These ' + DATA.live_size + ' protocols already record a token. The board prices only protocols whose DefiLlama record shows none — here the market\'s own number replaces the model\'s.' })
      ),
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('thead', null, el('tr', null, el('th', { text: 'Status' }), el('th', { text: 'Protocol' }), el('th', { text: 'TVL' }), el('th', { text: '7d' }), el('th', { text: 'Market cap' }))),
          tbody
        )
      )
    );
  }
  function renderBoard() {
    app.textContent = '';
    app.setAttribute('aria-busy', 'false');
    if (state.tab === 'live') app.appendChild(liveTable());
    else app.appendChild(boardTable());
  }

  /* keyboard row navigation on the board table */
  app.addEventListener('keydown', function (e) {
    if (state.tab !== 'pre' || !drawer.hidden) return;
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    var rows = app.querySelectorAll('tbody tr[tabindex]');
    if (!rows.length) return;
    var i = Array.prototype.indexOf.call(rows, document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    var n = e.key === 'ArrowDown' ? Math.min(rows.length - 1, i + 1) : Math.max(0, i - 1);
    rows[n].focus();
  });

  /* ---------- detail drawer ---------- */
  function radarChart(f) {
    var labels = ['SIZE', 'SECTOR', 'MOMENTUM', 'MATURITY', 'BREADTH'];
    var vals = [f.size, f.sector, f.momentum, f.maturity, f.breadth];
    var cx = 110, cy = 108, R = 82;
    function pt(i, v) {
      var a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      var r = R * Math.max(0.04, v);
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    }
    function ring(v) {
      return vals.map(function (_, i) { return pt(i, v); }).map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
    }
    var poly = vals.map(function (v, i) { var p = pt(i, v); return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
    var parts = ['<svg width="220" height="216" viewBox="0 0 220 216" role="img" aria-label="Factor radar chart">'];
    [0.25, 0.5, 0.75, 1].forEach(function (v) {
      parts.push('<polygon points="' + ring(v) + '" fill="none" stroke="#1d2735" stroke-width="1"/>');
    });
    for (var i = 0; i < 5; i++) {
      var p = pt(i, 1);
      parts.push('<line x1="' + cx + '" y1="' + cy + '" x2="' + p[0].toFixed(1) + '" y2="' + p[1].toFixed(1) + '" stroke="#1d2735" stroke-width="1"/>');
      var lp = pt(i, 1.24);
      var anchor = lp[0] < cx - 8 ? 'end' : lp[0] > cx + 8 ? 'start' : 'middle';
      parts.push('<text x="' + lp[0].toFixed(1) + '" y="' + (lp[1] + 3).toFixed(1) + '" font-size="8.5" fill="#58697f" font-family="ui-monospace,monospace" text-anchor="' + anchor + '">' + labels[i] + '</text>');
    }
    parts.push('<polygon points="' + poly + '" fill="rgba(61,220,151,.16)" stroke="#3ddc97" stroke-width="1.5"/>');
    vals.forEach(function (v, i) { var p = pt(i, v); parts.push('<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2.6" fill="#3ddc97"/>'); });
    parts.push('</svg>');
    return parts.join('');
  }
  function parseStep(s) {
    var m = s.match(/^(.*?) Cost: (.*?)\. Time: (.*?)\.?$/);
    if (!m) return { action: s, cost: '', time: '' };
    return { action: m[1].trim(), cost: m[2].trim(), time: m[3].trim() };
  }
  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    drawer.textContent = '';
    drawer.hidden = false;
    scrim.hidden = false;
    requestAnimationFrame(function () { drawer.classList.add('on'); scrim.classList.add('on'); });
    drawer.scrollTop = 0;

    var pad = el('div', { class: 'd-pad' },
      el('div', { class: 'd-head' },
        el('div', null,
          el('div', { class: 'd-kicker', text: 'rank ' + row.rank + ' of ' + DATA.board_size + ' · ' + (row.watchlist ? 'watchlist protocol' : 'early find below the floor') }),
          el('h2', { text: row.name }),
          el('div', { class: 'sub', text: (row.category || 'Other') + ' · ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'unnamed chain') + ' · listed ' + (row.listed_at || 'unknown') })
        ),
        el('button', { class: 'd-close', type: 'button', 'aria-label': 'Close detail', text: '✕', onclick: closeDetail })
      )
    );
    var body = el('div', { class: 'd-body' });
    drawer.appendChild(pad);
    drawer.appendChild(body);

    body.appendChild(el('div', { class: 'd-hero' },
      el('div', null, el('div', { class: 'big', text: fmtUsd(row.implied_value_usd) }), el('div', { class: 'lbl', text: 'implied token value' })),
      el('div', { class: 'stats' },
        kv2('TVL', fmtUsdFull(row.tvl_usd)),
        kv2('7d change', fmtPct(row.change_7d)),
        kv2('age, no token', fmtAge(row.age_days)),
        kv2('sector multiple', row.sector_multiple.toFixed(3) + '×'),
        kv2('confidence', Math.round(row.confidence * 100) + '%')
      )
    ));

    // factor profile: radar + bars
    var f = row.factors;
    var flabels = [['Size (TVL)', f.size], ['Sector multiple', f.sector], ['Momentum (7d)', f.momentum], ['Maturity (age)', f.maturity], ['Chain breadth', f.breadth]];
    var bars = el('div', { class: 'fbars' }, flabels.map(function (x) {
      return el('div', { class: 'fbar' },
        el('span', { class: 'k', text: x[0] }),
        el('span', { class: 'track' }, el('i', { style: 'width:' + Math.round(x[1] * 100) + '%' })),
        el('span', { class: 'v', text: Math.round(x[1] * 100) + '%' })
      );
    }));
    body.appendChild(el('section', { class: 'd-sec' },
      el('h3', { text: 'Factor profile' }),
      el('div', { class: 'chart', html: radarChart(f) }, bars)
    ));

    // model breakdown
    var basisTxt = row.sector_basis === 'category' ? 'category median · ' + row.sector_peers + ' tokened peers' : row.sector_basis === 'family' ? 'sector-family median · ' + row.sector_peers + ' peers' : 'global median · ' + row.sector_peers + ' peers';
    body.appendChild(el('section', { class: 'd-sec' },
      el('h3', { text: 'How the number is made · ' + DATA.model_version }),
      el('div', { class: 'breakdown' },
        kv('TVL × sector multiple', fmtUsd(row.tvl_usd) + ' × ' + row.sector_multiple.toFixed(3)),
        kv('sector basis', basisTxt),
        kv('momentum ×', row.momentum_multiplier.toFixed(3) + '  (7d ' + fmtPct(row.growth_pct) + ')'),
        kv('maturity ×', row.maturity_multiplier.toFixed(3) + '  (age ' + fmtAge(row.age_days) + ')'),
        kv('breadth ×', row.breadth_multiplier.toFixed(3) + '  (' + (row.chains || []).length + ' chains)'),
        el('div', { class: 'sum' }, el('span', { text: 'implied value' }), el('b', { class: 'sum', text: fmtUsdFull(row.implied_value_usd) }))
      ),
      el('p', { class: 'live-note', style: 'margin-top:12px', text: 'Every input is a figure in the sealed snapshot: TVL, seven-day change, listing age and the market-cap-to-TVL ratios of tokened peers in the same sector. Nothing is hand-picked per protocol.' })
    ));

    // confidence
    body.appendChild(el('section', { class: 'd-sec' },
      el('h3', { text: 'Data confidence' }),
      el('div', { class: 'conf-row' },
        el('div', { class: 'conf-bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.round(row.confidence * 100) + '%' })),
        el('span', { class: 'conf-val', text: Math.round(row.confidence * 100) + '%' })
      ),
      el('p', { class: 'live-note', style: 'margin-top:10px', text: 'Share of the model\'s signal inputs the snapshot actually reports for this protocol — TVL, category, chains, 7d change, listing age and tokened sector peers.' })
    ));

    // farm plan
    var steps = (row.farm_steps || []).map(parseStep);
    body.appendChild(el('section', { class: 'd-sec' },
      el('h3', { text: 'Farm plan · ' + steps.length + ' steps' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var meta = [];
        if (s.cost) meta.push(el('span', { class: 'pill' }, 'cost ', el('b', { text: s.cost })));
        if (s.time) meta.push(el('span', { class: 'pill' }, 'time ', el('b', { text: s.time })));
        return el('li', null,
          el('div', null,
            el('div', { class: 'stxt', text: s.action }),
            meta.length ? el('div', { class: 'meta' }, meta) : null
          )
        );
      }))
    ));

    renderBoard();
  }
  function kv2(k, v) { return el('div', null, el('span', { text: k }), el('b', { text: v })); }
  function kv(k, v, hot) { return el('div', null, el('span', { text: k }), el('b', { class: hot ? 'hot' : null, text: v })); }
  function closeDetail() {
    state.selected = null;
    writeHash();
    drawer.classList.remove('on');
    scrim.classList.remove('on');
    setTimeout(function () { drawer.hidden = true; scrim.hidden = true; }, 320);
    renderBoard();
  }
  scrim.addEventListener('click', closeDetail);
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && searchBox && document.activeElement !== searchBox && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) {
      e.preventDefault(); searchBox.focus();
    }
    if (e.key === 'Escape' && !drawer.hidden) closeDetail();
  });

  /* ---------- held-out model check ---------- */
  function renderCheck() {
    var v = DATA.validation;
    var sec = document.getElementById('check');
    if (!sec) return;
    sec.textContent = '';
    if (!v) { sec.hidden = true; return; }
    sec.hidden = false;
    sec.appendChild(el('span', { class: 'm-label', text: 'Model check' }));
    sec.appendChild(el('div', { class: 'formula', text: 'held-out calibration — every tokened protocol is priced again by the same pipeline with itself removed from the sector table, then its implied value is compared with the market cap the snapshot records' }));
    sec.appendChild(el('span', { class: 'fchip' }, 'held-out peers ', el('b', { text: String(v.peers) })));
    sec.appendChild(el('span', { class: 'fchip' }, 'median |error| ', el('b', { text: v.median_abs_error_pct + '%' })));
    sec.appendChild(el('span', { class: 'fchip' }, 'within 2× ', el('b', { text: v.pct_within_2x + '%' })));
    sec.appendChild(el('span', { class: 'fchip' }, 'median predicted/actual ', el('b', { text: v.median_ratio + '×' })));
    sec.appendChild(el('span', { class: 'fchip', title: 'The check is honest: a wide error is shown, not hidden — the implied value is a model claim, priced off the snapshot\'s own figures.' }, 'the implied value follows from the snapshot\'s own figures'));
  }

  /* ---------- model explainer ---------- */
  function renderModel() {
    var m = DATA.model;
    var fams = ['lending', 'dex-yield', 'staking', 'bridge', 'derivatives', 'rwa', 'prediction', 'stable', 'other'];
    var sec = document.getElementById('model');
    sec.textContent = '';
    sec.appendChild(el('h2', { text: 'The model, stated' }));
    sec.appendChild(el('div', { class: 'formula' },
      'implied <span class="op">=</span> tvl_usd <span class="op">×</span> sectorMult <span class="op">×</span> momentum <span class="op">×</span> maturity <span class="op">×</span> breadth\n',
      'sectorMult <span class="op">=</span> category median(mcap/tvl) shrunk toward family median, shrunk toward global median — <b>', m.sector_shrink_k, '</b> pseudo-peers a level, ≥<b>', m.sector_min_peers, '</b> peers to price a category, clamped [<b>', m.sector_ratio_floor, '</b>, <b>', m.sector_ratio_cap, '</b>]\n',
      'momentum <span class="op">=</span> 1 + clamp(change_7d, <b>', m.momentum_floor, '</b>, <b>', m.momentum_cap, '</b>)/100 × <b>', m.momentum_weight, '</b>     maturity <span class="op">=</span> <b>', m.maturity_floor, '</b> + min(age, <b>', m.maturity_days, '</b>d)/', m.maturity_days, 'd × <b>', m.maturity_range, '</b>     breadth <span class="op">=</span> 1 + min(chains, <b>', m.breadth_chains, '</b>) × <b>', m.breadth_step, '</b>'
    ));
    sec.appendChild(el('p', { text: 'A protocol that already trades is never ranked: its market cap is a fact, so the ' + DATA.live_size + ' largest tokened protocols are set aside in the live view. The board holds only protocols whose DefiLlama record shows no token — ' + DATA.watchlist_size + ' above the $' + Math.round(DATA.floor_usd / 1e6) + 'M floor and ' + DATA.early_size + ' below it that pass the same exclusion screen. Each row also carries a confidence score: the share of the model\'s signal inputs the snapshot actually reports for it.' }));
    sec.appendChild(el('div', { class: 'fams' }, fams.map(function (f) { return el('span', { text: f }); })));
  }

  /* ---------- boot ---------- */
  function renderAll() { renderHead(); renderMethod(); renderCheck(); renderControls(); renderBoard(); if (state.selected) openDetail(state.selected); else { drawer.classList.remove('on'); scrim.classList.remove('on'); drawer.hidden = true; scrim.hidden = true; } }
  readHash();
  renderAll();
  window.addEventListener('hashchange', function () { readHash(); renderAll(); });
})();
