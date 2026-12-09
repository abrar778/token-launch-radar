/* Token Radar — board page.
   Renders everything from window.RADAR (see ../data.js):
     RADAR.rows[]          ranked scored protocols
     RADAR.live[]          already-tokened comparables (set aside)
     RADAR.comps.rows[]    per-chain peer medians
     RADAR.coverage{}      universe accounting
     RADAR.fit_summary{}   model internals
   Structure: header + chain strip + spotlight(top 5) + controls(filter/search)
   + ranked table + coverage block. Detail sheet opens on row click. */
(function () {
  'use strict';

  const R = window.RADAR;
  if (!R || !Array.isArray(R.rows)) return;

  /* ---------- formatting helpers ---------- */

  const fmtUSD = (v) => {
    if (v == null || !isFinite(v)) return '—';
    if (v >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
    if (v >= 1e3) return '$' + (v / 1e3).toFixed(0) + 'k';
    return '$' + Math.round(v);
  };
  const fmtPct = (v) => (v == null ? '—' : (v >= 0 ? '+' : '') + v.toFixed(1) + '%');
  const fmtRatio = (log) => {
    if (log == null || !isFinite(log)) return '—';
    return (Math.pow(10, log) * 100).toFixed(1) + '%';
  };
  const fmtOdds = (v) => (v == null ? '—' : (v * 100).toFixed(1) + '%');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const changeClass = (v) => (v == null ? '' : v >= 0 ? 'up' : 'down');

  /* ---------- state ---------- */

  const state = { category: 'All', query: '', openSlug: null };

  /* ---------- build the page skeleton once ---------- */

  function buildPage() {
    const board = document.getElementById('board');
    board.setAttribute('aria-busy', 'false');

    const totalTvl = R.rows.reduce((a, r) => a + (r.tvl_usd || 0), 0);
    const categories = [...new Set(R.rows.map((r) => r.category))].sort();

    board.innerHTML = `
      <header class="masthead">
        <p class="kicker">Pre-token radar · model ${esc(R.model_version || '')} · as of ${esc(R.as_of)}</p>
        <h1>Which protocols are worth farming <em>before</em> they launch a token?</h1>
        <p class="dek">${R.board_size} scored protocols with no token, TVL ${fmtUSD(totalTvl)} across
          ${R.comps.rows.length} chains. Implied value = TVL × a Huber-fitted launch ratio,
          cross-checked against peer mcap/TVL odds on the same chain. Full method in the dossier.</p>
      </header>

      <section class="chain-strip" aria-label="Peer medians per chain">
        <h2 class="strip-title">Chain peers</h2>
        <div class="strip-cards" id="chainCards"></div>
      </section>

      <section class="spotlight" aria-label="Top five">
        <h2 class="strip-title">Top five this week</h2>
        <div class="spot-cards" id="spotCards"></div>
      </section>

      <section class="board-section">
        <div class="controls">
          <label class="control search">
            <span class="control-label">Search</span>
            <input id="searchBox" type="search" placeholder="Protocol, chain…" autocomplete="off">
          </label>
          <label class="control">
            <span class="control-label">Category</span>
            <select id="categorySelect">
              <option value="All">All (${R.rows.length})</option>
              ${categories.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
            </select>
          </label>
          <span class="result-count" id="resultCount"></span>
        </div>
        <div class="table-wrap">
          <table class="rank-table" id="rankTable">
            <thead>
              <tr>
                <th scope="col" class="col-rank">#</th>
                <th scope="col" class="col-name">Protocol</th>
                <th scope="col" class="col-cat">Category</th>
                <th scope="col" class="col-num">TVL</th>
                <th scope="col" class="col-num">7d</th>
                <th scope="col" class="col-num">Implied value</th>
                <th scope="col" class="col-num">Band</th>
                <th scope="col" class="col-num">Peer odds</th>
              </tr>
            </thead>
            <tbody id="rankBody"></tbody>
          </table>
          <p class="empty" id="emptyNote" hidden>No protocols match that filter.</p>
        </div>
      </section>

      <section class="coverage" aria-label="Universe coverage">
        <h2 class="strip-title">Coverage</h2>
        <div class="cov-grid" id="covGrid"></div>
        <p class="cov-note" id="covNote"></p>
      </section>

      <footer class="colophon">
        Source: ${esc(R.source || 'DefiLlama')}. Bootstrap band: ${R.fit_summary.bootstrap_samples}
        seeded refits (seed ${R.fit_summary.bootstrap_seed}). Cross-validated MAPE:
        blend ${(R.fit_summary.cv.blend * 100).toFixed(1)}% vs heuristic
        ${(R.fit_summary.cv.heuristic * 100).toFixed(1)}%.
      </footer>

      <div class="sheet-backdrop" id="sheetBackdrop" hidden></div>
      <aside class="sheet" id="sheet" role="dialog" aria-modal="true" aria-label="Protocol detail" hidden></aside>
    `;
  }

  /* ---------- chain strip: top chains by peer-odds sample count ---------- */

  function renderChainStrip() {
    const top = R.comps.rows.filter((c) => c.n >= 8).slice(0, 10);
    document.getElementById('chainCards').innerHTML = top.map((c) => `
      <div class="chain-card">
        <span class="chain-name">${esc(c.chain)}</span>
        <span class="chain-odds">${fmtOdds(c.median)}</span>
        <span class="chain-n">${c.n} peers</span>
      </div>`).join('');
  }

  /* ---------- spotlight: the five highest-ranked rows ---------- */

  function renderSpotlight() {
    document.getElementById('spotCards').innerHTML = R.rows.slice(0, 5).map((r) => `
      <button class="spot-card" data-slug="${esc(r.slug)}">
        <span class="spot-rank">${r.rank}</span>
        <span class="spot-name">${esc(r.name)}</span>
        <span class="spot-meta">${esc(r.category)} · ${fmtUSD(r.tvl_usd)} TVL</span>
        <span class="spot-value">${fmtUSD(r.implied_value_usd)}
          <small>${fmtOdds(r.peer_multiple)} peer odds</small></span>
      </button>`).join('');
  }

  /* ---------- filtering + ranked table ---------- */

  function currentRows() {
    const q = state.query.trim().toLowerCase();
    return R.rows.filter((r) => {
      if (state.category !== 'All' && r.category !== state.category) return false;
      if (!q) return true;
      return (r.name + ' ' + r.category + ' ' + r.chains.join(' ')).toLowerCase().includes(q);
    });
  }

  function renderTable() {
    const rows = currentRows();
    const body = document.getElementById('rankBody');
    body.innerHTML = rows.map((r) => `
      <tr class="rank-row" data-slug="${esc(r.slug)}" tabindex="0"
          aria-label="Open detail for ${esc(r.name)}">
        <td class="col-rank"><span class="rank-badge ${r.rank <= 5 ? 'top' : ''}">${r.rank}</span></td>
        <td class="col-name">
          <span class="proto-name">${esc(r.name)}</span>
          <span class="proto-chains">${esc(r.chains.slice(0, 3).join(' · '))}${r.chains.length > 3 ? ' +' + (r.chains.length - 3) : ''}</span>
        </td>
        <td class="col-cat"><span class="cat-pill">${esc(r.category)}</span></td>
        <td class="col-num">${fmtUSD(r.tvl_usd)}</td>
        <td class="col-num ${changeClass(r.change_7d)}">${fmtPct(r.change_7d)}</td>
        <td class="col-num strong">${fmtUSD(r.implied_value_usd)}</td>
        <td class="col-num muted">${fmtUSD(r.value_low_usd)}–${fmtUSD(r.value_high_usd)}</td>
        <td class="col-num">${fmtOdds(r.peer_multiple)}</td>
      </tr>`).join('');
    document.getElementById('resultCount').textContent =
      rows.length === R.rows.length ? `${rows.length} rows` : `${rows.length} of ${R.rows.length}`;
    document.getElementById('emptyNote').hidden = rows.length > 0;
  }

  /* ---------- coverage accounting ---------- */

  function renderCoverage() {
    const c = R.coverage;
    const items = [
      ['Protocols tracked', c.no_token, 'the whole no-token universe'],
      ['Ranked on the board', c.ranked, 'scored with the fitted model'],
      ['Set aside', c.set_aside, 'live-tokened comparables used as peers'],
      ['Excluded by rule', c.excluded_rule, 'below floor / too thin'],
      ['Excluded — product', c.excluded_product, 'infrastructure, not farmable'],
      ['Excluded — already tokened', c.excluded_token, 'dual-listed oddities'],
    ];
    document.getElementById('covGrid').innerHTML = items.map(([label, n, why]) => `
      <div class="cov-item">
        <span class="cov-num">${n}</span>
        <span class="cov-label">${esc(label)}</span>
        <span class="cov-why">${esc(why)}</span>
      </div>`).join('');
    document.getElementById('covNote').textContent =
      `Floor: implied value below ${fmtUSD(R.floor_usd)} is not shown. ` +
      `${R.early_size} early-stage and ${R.versioned_size} versioned entries are scored but flagged in the dossier; ` +
      `${R.live_size} live-tokened protocols are kept aside as pricing peers.`;
  }

  /* ---------- detail sheet: per-row model breakdown ---------- */

  function openSheet(slug) {
    const r = R.rows.find((x) => x.slug === slug);
    if (!r) return;
    state.openSlug = slug;
    const sheet = document.getElementById('sheet');
    const f = r.fit || {};
    sheet.innerHTML = `
      <button class="sheet-close" id="sheetClose" aria-label="Close detail">×</button>
      <p class="sheet-rank">Rank ${r.rank} of ${R.rows.length}</p>
      <h2>${esc(r.name)}</h2>
      <p class="sheet-cat">${esc(r.category)} · ${esc(r.chains.join(', '))}</p>
      <div class="sheet-stats">
        <div><span class="k">TVL</span><span class="v">${fmtUSD(r.tvl_usd)}</span></div>
        <div><span class="k">7d change</span><span class="v ${changeClass(r.change_7d)}">${fmtPct(r.change_7d)}</span></div>
        <div><span class="k">Implied value</span><span class="v strong">${fmtUSD(r.implied_value_usd)}</span></div>
        <div><span class="k">Age</span><span class="v">${r.age_days == null ? 'unknown' : r.age_days + ' days'}</span></div>
      </div>
      <h3>Model breakdown</h3>
      <dl class="sheet-model">
        <div><dt>Fitted ratio</dt><dd>${fmtRatio(f.fitted_log_ratio)} of TVL</dd></div>
        <div><dt>Heuristic ratio</dt><dd>${fmtRatio(f.heuristic_log_ratio)}</dd></div>
        <div><dt>Blended ratio</dt><dd>${fmtRatio(f.blended_log_ratio)}</dd></div>
        <div><dt>Band low / high</dt><dd>${fmtUSD(r.value_low_usd)} – ${fmtUSD(r.value_high_usd)}</dd></div>
        <div><dt>Peer odds (chain median mcap/TVL)</dt><dd>${fmtOdds(r.peer_multiple)}</dd></div>
      </dl>
      <h3>Model drivers</h3>
      <dl class="sheet-model">
        <div><dt>Momentum (7d)</dt><dd>${r.momentum == null ? '—' : r.momentum.toFixed(3)}</dd></div>
        <div><dt>Seasoning (age)</dt><dd>${r.seasoning == null ? '—' : r.seasoning.toFixed(3)}</dd></div>
        <div><dt>Chain focus</dt><dd>${r.focus == null ? '—' : r.focus.toFixed(3)}</dd></div>
        <div><dt>Chain count</dt><dd>${r.chain_n}</dd></div>
      </dl>
      <h3>Integrity strip</h3>
      <p class="sheet-integrity">${r.integrity && r.integrity.flags.length ? r.integrity.flags.map((f) => `<span class="flag">${esc(f)}</span>`).join(' ') : '<span class="flag ok">full record — no gaps</span>'} <strong>${r.integrity ? r.integrity.score + '/6' : ''}</strong></p>
      <h3>Farm economics</h3>
      <dl class="sheet-econ">
        <div><dt>Capital needed</dt><dd>${r.economics ? '$' + r.economics.capital_usd : '—'}</dd></div>
        <div><dt>Hold window</dt><dd>${r.economics ? r.economics.hold_days + ' days' : '—'}</dd></div>
        <div><dt>Estimated gas over the hold</dt><dd>${r.economics ? '$' + r.economics.gas_usd.toFixed(2) : '—'}</dd></div>
        <div><dt>Time cost</dt><dd>${r.economics ? '30 min setup + 10 min/week' : '—'}</dd></div>
      </dl>
      <p class="sheet-cta">
        <a href="https://defillama.com/protocol/${esc(r.slug)}" target="_blank" rel="noopener">View on DefiLlama ↗</a>
      </p>`;
    sheet.hidden = false;
    document.getElementById('sheetBackdrop').hidden = false;
    document.body.classList.add('sheet-open');
    document.getElementById('sheetClose').focus();
  }

  function closeSheet() {
    state.openSlug = null;
    document.getElementById('sheet').hidden = true;
    document.getElementById('sheetBackdrop').hidden = true;
    document.body.classList.remove('sheet-open');
  }

  /* ---------- events ---------- */

  function wireEvents() {
    document.getElementById('searchBox').addEventListener('input', (e) => {
      state.query = e.target.value;
      renderTable();
    });
    document.getElementById('categorySelect').addEventListener('change', (e) => {
      state.category = e.target.value;
      renderTable();
    });
    // one delegated click handler covers the table, spotlight and backdrop
    document.addEventListener('click', (e) => {
      const row = e.target.closest('.rank-row, .spot-card');
      if (row) { openSheet(row.dataset.slug); return; }
      if (e.target.closest('#sheetBackdrop') || e.target.closest('#sheetClose')) closeSheet();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.openSlug) { closeSheet(); return; }
      if (e.key === 'Enter') {
        const row = e.target.closest && e.target.closest('.rank-row');
        if (row) openSheet(row.dataset.slug);
      }
    });
  }

  /* ---------- boot ---------- */

  buildPage();
  renderChainStrip();
  renderSpotlight();
  renderCoverage();
  renderTable();
  wireEvents();
})();
