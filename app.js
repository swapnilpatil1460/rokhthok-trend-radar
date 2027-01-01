(() => {
  "use strict";

  const state = {
    data: null,
    status: "READY",
    region: "ALL",
    category: "ALL",
    search: "",
    sort: "score",
    empMetric: "median_views",
    igTab: "handles",
    igScope: "kop",
    catChart: null,
    empChart: null,
    theme: localStorage.getItem("rtr_theme") || "light",
  };

  const REGION_META = {
    kolhapur: { label: "कोल्हापूर", en: "Kolhapur" },
    western_mh: { label: "पश्चिम महाराष्ट्र", en: "Western MH" },
    maharashtra: { label: "महाराष्ट्र", en: "Maharashtra" },
    india: { label: "भारत / इतर", en: "India / Other" },
  };

  const CAT_LABELS = {
    alert: "alert",
    weather: "weather",
    scam: "scam",
    policy: "policy",
    protest: "protest",
    crime: "crime",
    civic: "civic",
    rural: "rural",
    court: "court",
    culture: "culture",
  };

  function el(id) { return document.getElementById(id); }

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(raw) {
    const s = String(raw || "").trim();
    return s.startsWith("https://") || s.startsWith("http://") ? s : "#";
  }

  function scoreClass(score) {
    if (score >= 60) return "score-hot";
    if (score >= 45) return "score-strong";
    return "score-mid";
  }

  function fmtNum(n) {
    if (n === null || n === undefined || Number.isNaN(Number(n))) return "—";
    return Number(n).toLocaleString("en-IN");
  }

  function fmtAge(hours) {
    if (hours === null || hours === undefined) return "—";
    const h = Number(hours);
    if (h < 1) return `${Math.max(1, Math.round(h * 60))}m ago`;
    if (h < 48) return `${h.toFixed(1)}h ago`;
    return `${Math.round(h / 24)}d ago`;
  }

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function applyTheme(t) {
    state.theme = t === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", state.theme);
    localStorage.setItem("rtr_theme", state.theme);
    const btn = el("themeBtn");
    if (btn) btn.textContent = state.theme === "dark" ? "☀ Light" : "☾ Dark";
    if (state.data) {
      renderCategoryChart();
      renderEmpiricalChart();
    }
  }

  function showError(msg) {
    const b = el("errorBanner");
    b.hidden = false;
    b.textContent = msg;
  }

  function hideError() {
    el("errorBanner").hidden = true;
  }

  function renderHeaderAndKpis() {
    const d = state.data;
    const counts = d.counts || {};
    const health = d.health || {};
    const isOffline = health.status === "offline_waiting";
    const chip = el("statusChip");
    chip.classList.toggle("offline", isOffline);
    el("statusText").textContent = isOffline ? "OFFLINE SNAPSHOT" : "LIVE RADAR";
    el("syncStamp").textContent = `Updated ${d.generated_at_ist_label || d.generated_at_ist || "—"}`;

    const readyStories = d.ready_stories || [];
    const topScore = readyStories.length ? readyStories[0].virality_score : 0;
    const topCat = readyStories.length ? readyStories[0].category : "—";
    const localCount = counts.kolhapur_ready ?? readyStories.filter(s => s.region_tier === "kolhapur").length;
    const mhCount = counts.maharashtra_ready ?? readyStories.filter(s => s.region_tier === "maharashtra" || s.region_tier === "western_mh").length;
    const feedsOk = (health.feeds_ok ?? 0) + (health.feeds_not_modified ?? 0);
    const feedsTotal = (health.web_feeds_configured ?? 0) + (health.yt_channels_configured ?? 0);

    el("kpiRow").innerHTML = `
      <div class="kpi-card accent">
        <div class="kpi-label">Kolhapur Ready</div>
        <div class="kpi-value hot">${fmtNum(localCount)}</div>
        <div class="kpi-sub">${fmtNum(counts.kolhapur_watching ?? 0)} watching · Track 1</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">MH State Ready</div>
        <div class="kpi-value ok">${fmtNum(mhCount)}</div>
        <div class="kpi-sub">state + W.MH · Track 2</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Top Virality Score</div>
        <div class="kpi-value">${Number(topScore).toFixed(1)}</div>
        <div class="kpi-sub">out of 100 · category <code>${esc(topCat)}</code></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">IG Pages Tracked</div>
        <div class="kpi-value">${fmtNum((health.instagram_discovery || {}).handles_configured ?? 19)}</div>
        <div class="kpi-sub">${fmtNum((health.instagram_discovery || {}).kolhapur_handles_count ?? 7)} Kolhapur · ${fmtNum((health.instagram_discovery || {}).mh_handles_count ?? 12)} MH</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Feed Health</div>
        <div class="kpi-value ok">${feedsOk}/${feedsTotal || feedsOk}</div>
        <div class="kpi-sub">${fmtNum(health.feeds_failed ?? 0)} failed · ${fmtNum(health.elapsed_sec ?? 0)}s cycle</div>
      </div>
    `;
  }

  function renderCategoryChart() {
    const heat = (state.data.virality_analysis || {}).live_category_heat || [];
    el("catCountPill").textContent = `${heat.length} active categories`;

    const pillsWrap = el("categoryQuickPills");
    pillsWrap.innerHTML = [
      `<button type="button" class="filter-chip ${state.category === "ALL" ? "active" : ""}" data-cat="ALL">all (${(state.data.ready_stories || []).length})</button>`,
      ...heat.map(h =>
        `<button type="button" class="filter-chip ${state.category === h.category ? "active" : ""}" data-cat="${esc(h.category)}">${esc(h.category)} (${h.ready_stories})</button>`
      ),
    ].join("");

    pillsWrap.querySelectorAll("button").forEach(btn => {
      btn.addEventListener("click", () => {
        state.category = btn.dataset.cat;
        el("categorySelect").value = state.category;
        updateAllFilters();
      });
    });

    if (typeof Chart === "undefined") return;
    const ctx = el("categoryChart").getContext("2d");
    if (state.catChart) state.catChart.destroy();

    const labels = heat.map(h => `${h.category} (${h.ready_stories})`);
    const avgVals = heat.map(h => h.avg_score);
    const maxVals = heat.map(h => h.max_score);
    const ink = cssVar("--ink-muted");
    const grid = cssVar("--border");
    const crimson = cssVar("--c-mom");
    const amber = cssVar("--c-share");

    state.catChart = new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Peak Score",
            data: maxVals,
            backgroundColor: crimson,
            borderRadius: 6,
            barPercentage: 0.72,
          },
          {
            label: "Avg Score",
            data: avgVals,
            backgroundColor: amber,
            borderRadius: 6,
            barPercentage: 0.72,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        onClick: (_e, elems) => {
          if (!elems.length) return;
          const cat = heat[elems[0].index].category;
          state.category = state.category === cat ? "ALL" : cat;
          el("categorySelect").value = state.category;
          updateAllFilters();
        },
        plugins: {
          legend: {
            position: "top",
            align: "end",
            labels: { color: ink, boxWidth: 10, boxHeight: 10, font: { family: "JetBrains Mono", size: 11 } },
          },
          tooltip: {
            callbacks: {
              afterBody: (items) => {
                const h = heat[items[0].dataIndex];
                return `Ready stories: ${h.ready_stories} (click to filter)`;
              },
            },
          },
        },
        scales: {
          x: {
            min: 0,
            max: 100,
            grid: { color: grid },
            ticks: { color: ink, font: { family: "JetBrains Mono", size: 10.5 } },
          },
          y: {
            grid: { display: false },
            ticks: { color: cssVar("--ink"), font: { family: "JetBrains Mono", size: 11, weight: "600" } },
          },
        },
      },
    });
  }

  function renderEmpiricalChart() {
    const va = state.data.virality_analysis || {};
    const emp = va.empirical_by_category || [];
    el("empiricalNote").textContent = va.sample_size_note || "Empirical IG Reels history";
    el("breakoutRules").innerHTML = (va.breakout_dna_rules || []).slice(0, 3).map(r => `<li>${esc(r)}</li>`).join("");

    if (typeof Chart === "undefined") return;
    const ctx = el("empiricalChart").getContext("2d");
    if (state.empChart) state.empChart.destroy();

    const metric = state.empMetric;
    const sorted = [...emp].sort((a, b) => (b[metric] || 0) - (a[metric] || 0));
    const labels = sorted.map(e => `${e.category} (n=${e.n})`);
    const vals = sorted.map(e => e[metric] || 0);
    const ink = cssVar("--ink-muted");
    const grid = cssVar("--border");
    const colorMap = {
      median_views: cssVar("--c-conv"),
      median_sends_pct: cssVar("--c-mom"),
      median_hold3s_pct: cssVar("--c-prox"),
    };
    const labelMap = {
      median_views: "Median IG Views",
      median_sends_pct: "Median Sends / Reach (%)",
      median_hold3s_pct: "Median 3s Hold (%)",
    };

    state.empChart = new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [{
          label: labelMap[metric],
          data: vals,
          backgroundColor: colorMap[metric],
          borderRadius: 6,
          barPercentage: 0.65,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctxItem) => {
                const v = ctxItem.raw;
                if (metric === "median_views") return `${fmtNum(v)} median views`;
                return `${v}%`;
              },
              afterLabel: () => "Exploratory (n<20 reels)",
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: cssVar("--ink"), font: { family: "JetBrains Mono", size: 10.5 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: grid },
            ticks: {
              color: ink,
              font: { family: "JetBrains Mono", size: 10.5 },
              callback: (v) => metric === "median_views" ? (v >= 1000 ? `${Math.round(v / 1000)}K` : v) : `${v}%`,
            },
          },
        },
      },
    });
  }

  function renderRegionBars() {
    const ready = state.data.ready_stories || [];
    const tiers = ["kolhapur", "western_mh", "maharashtra", "india"];
    const rows = tiers.map(tier => {
      const items = ready.filter(s => s.region_tier === tier);
      const avg = items.length ? items.reduce((sum, x) => sum + x.virality_score, 0) / items.length : 0;
      const peak = items.length ? Math.max(...items.map(x => x.virality_score)) : 0;
      return { tier, count: items.length, avg, peak };
    });

    el("regionBars").innerHTML = rows.map(r => {
      const meta = REGION_META[r.tier];
      const active = state.region === r.tier ? "active" : "";
      const width = Math.min(100, Math.round(r.avg));
      return `
        <div class="region-row ${active}" data-region="${r.tier}" role="button" tabindex="0">
          <div class="region-top">
            <span class="region-name">${meta.label} <span class="subtle-note">· ${meta.en}</span></span>
            <span class="region-stats">${r.count} stories · avg <b>${r.avg.toFixed(1)}</b> · peak ${r.peak.toFixed(1)}</span>
          </div>
          <div class="bar-track"><div class="bar-fill ${r.tier}" style="width:${width}%"></div></div>
        </div>
      `;
    }).join("");

    el("regionBars").querySelectorAll(".region-row").forEach(row => {
      const toggle = () => {
        const tier = row.dataset.region;
        state.region = state.region === tier ? "ALL" : tier;
        el("regionSelect").value = state.region;
        updateAllFilters();
      };
      row.addEventListener("click", toggle);
      row.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
    });
  }

  function renderTrackList(targetId, metaId, items, emptyMsg) {
    const grid = el(targetId);
    const meta = el(metaId);
    if (!grid) return;
    if (meta) meta.textContent = `${items.length} verified`;
    grid.innerHTML = items.map((s, idx) => `
      <article class="track-row" data-cid="${esc(s.cluster_id)}" role="button" tabindex="0">
        <span class="track-rank">${idx + 1}</span>
        <div>
          <div class="track-title">${esc(s.title)}</div>
          <div class="pick-meta">
            <span class="badge badge-mr">${esc(s.region)}</span>
            <span class="badge badge-cat">${esc(s.category)}</span>
            <span class="badge">${s.unique_publishers} src</span>
            <span class="badge">${fmtAge(s.age_hours)}</span>
          </div>
        </div>
        <span class="score-pill ${scoreClass(s.virality_score)}">${Number(s.virality_score).toFixed(1)}</span>
      </article>
    `).join("") || `<div class="empty-state">${esc(emptyMsg)}</div>`;

    grid.querySelectorAll(".track-row").forEach(row => {
      const open = () => openDrawerById(row.dataset.cid);
      row.addEventListener("click", open);
      row.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    });
  }

  function renderTop5() {
    const kop = state.data.top5_kolhapur || [];
    const mh = state.data.top5_maharashtra || [];
    renderTrackList("top5KopGrid", "top5KopMeta", kop, "No fresh verified Kolhapur stories right now — check Watching filter.");
    renderTrackList("top5MhGrid", "top5MhMeta", mh, "No fresh verified Maharashtra state stories right now.");
  }

  function populateCategorySelect() {
    const sel = el("categorySelect");
    const allCats = new Set([
      ...(state.data.ready_stories || []).map(s => s.category),
      ...(state.data.watching_stories || []).map(s => s.category),
    ]);
    const sorted = [...allCats].filter(Boolean).sort();
    sel.innerHTML = `<option value="ALL">All Categories</option>` + sorted.map(c => `<option value="${esc(c)}">${esc(CAT_LABELS[c] || c)}</option>`).join("");
  }

  function getFilteredStories() {
    const ready = state.data.ready_stories || [];
    const watch = state.data.watching_stories || [];
    let pool = state.status === "READY" ? ready : (state.status === "WATCHING" ? watch : [...ready, ...watch]);
    if (state.region !== "ALL") pool = pool.filter(s => s.region_tier === state.region);
    if (state.category !== "ALL") pool = pool.filter(s => s.category === state.category);
    if (state.search.trim()) {
      const q = state.search.trim().toLowerCase();
      pool = pool.filter(s =>
        String(s.title || "").toLowerCase().includes(q) ||
        String(s.region || "").toLowerCase().includes(q) ||
        String(s.category || "").toLowerCase().includes(q) ||
        (s.publishers || []).some(p => String(p).toLowerCase().includes(q))
      );
    }
    const copy = [...pool];
    if (state.sort === "score") copy.sort((a, b) => b.virality_score - a.virality_score);
    else if (state.sort === "newest") copy.sort((a, b) => (a.age_hours ?? 999) - (b.age_hours ?? 999));
    else if (state.sort === "sources") copy.sort((a, b) => (b.unique_publishers || 0) - (a.unique_publishers || 0) || b.virality_score - a.virality_score);
    return copy;
  }

  function renderMiniStack(bd) {
    if (!bd) return "";
    const parts = [
      { v: bd.momentum_velocity || 0, c: "var(--c-mom)" },
      { v: bd.shareability_arousal || 0, c: "var(--c-share)" },
      { v: bd.convergence_freshness || 0, c: "var(--c-conv)" },
      { v: bd.hyperlocal_proximity || 0, c: "var(--c-prox)" },
      { v: bd.visual_production_fit || 0, c: "var(--c-vis)" },
    ];
    return `<div class="mini-stack" title="Score breakdown: Momentum / Shareability / Convergence / Hyperlocal / Visual">` +
      parts.map(p => `<i style="width:${Math.max(0, Math.min(100, p.v))}%;background:${p.c}"></i>`).join("") +
      `</div>`;
  }

  function renderStoryList() {
    const items = getFilteredStories();
    const top5Ids = new Set((state.data.top5_scheduler_picks || []).map(s => s.cluster_id));
    const hasFilters = state.region !== "ALL" || state.category !== "ALL" || Boolean(state.search.trim());
    el("clearFiltersBtn").hidden = !hasFilters;
    el("resultMeta").textContent = `Showing ${items.length} ${state.status === "ALL" ? "stories" : state.status.toLowerCase() + " stories"}${hasFilters ? " (filtered)" : ""}`;

    if (!items.length) {
      el("storyList").innerHTML = `<div class="empty-state">No stories match your current filters. Try clearing filters or switching status.</div>`;
      return;
    }

    el("storyList").innerHTML = items.map(s => {
      const scCls = scoreClass(s.virality_score);
      const isTop5 = top5Ids.has(s.cluster_id);
      const why = (s.why_viral || []).slice(0, 2).join(" • ");
      return `
        <article class="story-row" data-cid="${esc(s.cluster_id)}" role="button" tabindex="0">
          <div class="score-dial ${scCls}">
            <strong>${Number(s.virality_score).toFixed(1)}</strong>
            <span>/ 100</span>
          </div>
          <div class="story-main">
            <h3 class="story-title">${esc(s.title)}</h3>
            <div class="story-badges">
              ${isTop5 ? `<span class="badge badge-top5">TOP 5 PICK</span>` : ""}
              <span class="badge ${s.status === "READY" ? "badge-ready" : "badge-watch"}">${s.status === "READY" ? "READY" : "WATCHING"}</span>
              <span class="badge badge-mr">${esc(s.region)}</span>
              <span class="badge badge-cat">${esc(s.category)}</span>
              <span class="badge">${(s.platforms || []).join(" + ") || "web"}</span>
            </div>
            ${why ? `<p class="story-why">${esc(why)}</p>` : ""}
          </div>
          <div class="story-side">
            ${renderMiniStack(s.score_breakdown)}
            <div class="side-stats">${s.unique_publishers || 1} ${(s.unique_publishers || 1) === 1 ? "source" : "sources"} · ${fmtAge(s.age_hours)}</div>
            <div class="side-stats">${esc((s.publishers || []).slice(0, 2).join(", "))}${(s.publishers || []).length > 2 ? " +" + ((s.publishers || []).length - 2) : ""}</div>
          </div>
        </article>
      `;
    }).join("");

    el("storyList").querySelectorAll(".story-row").forEach(row => {
      const open = () => openDrawerById(row.dataset.cid);
      row.addEventListener("click", open);
      row.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    });
  }

  function renderSourceFooter() {
    const h = state.data.health || {};
    const ig = h.instagram_discovery || {};
    const ytPop = h.youtube_most_popular || {};
    el("sourceGrid").innerHTML = `
      <div class="source-tile">
        <div class="label">Web RSS &amp; News Sitemaps</div>
        <div class="val">${fmtNum(h.web_feeds_configured ?? 0)} feeds</div>
        <div class="desc">Sakal, Lokmat, Pudhari, Loksatta, TV9, ABP, Zee, Saam, News18, MT, NDTV, BBC, S News, Google Trends IN</div>
      </div>
      <div class="source-tile">
        <div class="label">Official YouTube RSS</div>
        <div class="val">${fmtNum(h.yt_channels_configured ?? 0)} channels</div>
        <div class="desc">Real-time video uploads · YT API Trending: ${esc(ytPop.status === "active" ? "Active" : "Optional key unset")}</div>
      </div>
      <div class="source-tile">
        <div class="label">Instagram Discovery</div>
        <div class="val">${esc(ig.status === "active" ? "Active" : "Awaiting API Token")}</div>
        <div class="desc">${fmtNum(ig.handles_configured ?? 13)} handles ready (Meta Business Discovery API · zero scraping)</div>
      </div>
      <div class="source-tile">
        <div class="label">Latest Radar Cycle</div>
        <div class="val">${fmtNum(h.feeds_ok ?? 0)} OK · ${fmtNum(h.feeds_not_modified ?? 0)} cached</div>
        <div class="desc">${fmtNum(h.feeds_failed ?? 0)} failed · ${fmtNum(h.elapsed_sec ?? 0)}s elapsed · ${fmtNum(h.new_items ?? 0)} new items</div>
      </div>
    `;
  }

  function renderInstagramRadar() {
    const ig = state.data.instagram_radar || {};
    const isActive = ig.status === "active";
    const handles = ig.handles || [];
    const reels = ig.trending_reels || [];
    const buzz = ig.viral_reels_news || [];

    const chip = el("igStatusChip");
    const statusTxt = el("igStatusText");
    if (chip && statusTxt) {
      chip.classList.toggle("waiting", !isActive);
      chip.classList.toggle("offline", !isActive);
      statusTxt.textContent = isActive ? "LIVE IG API" : "RSS BUZZ LIVE · API STANDBY";
    }
    const sub = el("igRadarSub");
    const kopCnt = ig.kolhapur_handles_count ?? handles.filter(h => h.is_kolhapur).length;
    const mhCnt = ig.mh_handles_count ?? handles.filter(h => !h.is_kolhapur).length;
    if (sub) {
      sub.textContent = `${kopCnt} Kolhapur IG combo pages + ${mhCnt} MH state newsrooms · ${buzz.length} viral Reels news stories · ${reels.length} live API posts`;
    }
    const scopeRow = el("igScopeRow");
    if (scopeRow) scopeRow.hidden = state.igTab !== "handles";
    const body = el("igRadarBody");
    if (!body) return;

    if (state.igTab === "buzz") {
      if (!buzz.length) {
        body.innerHTML = `<div class="empty-state">No fresh Reels or viral Instagram news stories in the last 48h.</div>`;
        return;
      }
      body.innerHTML = `<div class="ig-grid">` + buzz.map(s => `
        <article class="ig-card" data-igcid="${esc(s.cluster_id)}" role="button" tabindex="0">
          <div class="ig-card-top">
            <span class="badge ${s.status === "READY" ? "badge-ready" : "badge-watch"}">${s.status === "READY" ? "READY" : "WATCHING"}</span>
            <span class="score-pill ${scoreClass(s.virality_score)}">${Number(s.virality_score).toFixed(1)}</span>
          </div>
          <div class="ig-card-title">${esc(s.title)}</div>
          <div class="story-badges">
            <span class="badge badge-mr">${esc(s.region)}</span>
            <span class="badge">${s.unique_publishers || 1} src</span>
            <span class="badge">${fmtAge(s.age_hours)}</span>
          </div>
        </article>
      `).join("") + `</div>`;
      body.querySelectorAll(".ig-card").forEach(card => {
        const open = () => openDrawerById(card.dataset.igcid);
        card.addEventListener("click", open);
        card.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
      });
      return;
    }

    if (state.igTab === "reels") {
      if (!isActive || !reels.length) {
        const notice = isActive
          ? `<div class="ig-notice"><strong>Meta IG Business Discovery is active</strong>, awaiting the next 10-minute poll cycle for outlier Reels from your ${handles.length} tracked pages.</div>`
          : `<div class="ig-notice"><strong>Live Instagram Reels velocity is ready to switch on (zero scraping).</strong> Add <code>META_IG_ACCESS_TOKEN</code> and <code>META_IG_BUSINESS_ID</code> to <code>rokhthok_news_reel/.env</code> and the next 10-minute radar run will automatically populate outlier Reels (likes, comments, velocity/hr, and handle multiplier) here. Meanwhile, the <strong>Reels News</strong> tab tracks viral Reels covered by Marathi news outlets live.</div>`;
        body.innerHTML = notice;
        return;
      }
      body.innerHTML = `<div class="ig-grid">` + reels.map(r => `
        <a class="ig-card" href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer">
          <div class="ig-card-top">
            <span class="ig-handle-name">@${esc(r.username)}</span>
            <span class="score-pill ${r.outlier_ratio >= 2 ? "score-hot" : "score-strong"}">${Number(r.outlier_ratio).toFixed(1)}x</span>
          </div>
          <div class="ig-card-title">${esc(r.title)}</div>
          <div class="story-badges">
            <span class="badge badge-cat">${esc(r.media_type)}</span>
            <span class="badge badge-mr">${esc(r.region)}</span>
            <span class="badge">${fmtAge(r.age_hours)}</span>
          </div>
          <div class="ig-stats-row">
            <span>♥ ${fmtNum(r.likes)}</span>
            <span>💬 ${fmtNum(r.comments)}</span>
            <span>⚡ ${Number(r.velocity_per_hr).toFixed(1)}/hr</span>
          </div>
        </a>
      `).join("") + `</div>`;
      return;
    }

    // Tracked IG pages directory (Kolhapur combo prioritized!)
    const scoped = state.igScope === "kop"
      ? handles.filter(h => h.is_kolhapur)
      : (state.igScope === "mh" ? handles.filter(h => !h.is_kolhapur) : handles);
    const note = state.igScope === "kop"
      ? `<div class="ig-notice"><strong>Kolhapur IG Combo (${scoped.length} pages):</strong> Mix of verified newsrooms, official police alerts (<code>@kolhapur_police</code>), and top hyperlocal viral community pages (<code>@kolhapur_forever</code>, <code>@aamhimemekar</code>) so you catch trending local Reels early while newsrooms verify facts.</div>`
      : (state.igScope === "mh"
        ? `<div class="ig-notice"><strong>Maharashtra Boom Newsrooms (${scoped.length} pages):</strong> Includes fixed <code>@tv9marathilive</code>, <code>@mumbaitak</code>, <code>@sarkarnamanews</code>, <code>@abpmajhatv</code>, <code>@zee24taas</code>, <code>@saamtvnews</code>, <code>@lokmat</code>, and <code>@sakalmedia</code>.</div>`
        : "");
    body.innerHTML = note + `<div class="ig-handle-grid">` + scoped.map(h => `
      <a class="ig-handle-card" href="${esc(safeUrl(h.url))}" target="_blank" rel="noopener noreferrer">
        <div class="ig-card-top">
          <span class="ig-handle-name">@${esc(h.username)} ↗</span>
          <span class="role-pill ${esc(h.role || "newsroom")}">${esc(h.role || "newsroom")}</span>
        </div>
        <span class="ig-handle-meta">${esc(h.region)} · ${esc(h.publisher)}</span>
        <span class="ig-handle-meta">${h.posts_tracked ? `${fmtNum(h.posts_tracked)} posts · ${h.followers ? fmtNum(h.followers) + " followers" : "tracked"}` : (isActive ? "Active — awaiting poll" : "Ready (awaiting Meta token)")}</span>
      </a>
    `).join("") + `</div>`;
  }

  function findStory(cid) {
    return (state.data.top5_kolhapur || []).find(s => s.cluster_id === cid) ||
      (state.data.top5_maharashtra || []).find(s => s.cluster_id === cid) ||
      (state.data.ready_stories || []).find(s => s.cluster_id === cid) ||
      (state.data.watching_stories || []).find(s => s.cluster_id === cid) ||
      (state.data.top5_scheduler_picks || []).find(s => s.cluster_id === cid) ||
      ((state.data.instagram_radar || {}).viral_reels_news || []).find(s => s.cluster_id === cid);
  }

  function openDrawerById(cid) {
    const s = findStory(cid);
    if (!s) return;
    const bd = s.score_breakdown || {};
    const axes = [
      { label: "Momentum & Velocity", val: bd.momentum_velocity ?? 0, max: 30, color: "var(--c-mom)" },
      { label: "Shareability & Arousal", val: bd.shareability_arousal ?? 0, max: 25, color: "var(--c-share)" },
      { label: "Convergence & Freshness", val: bd.convergence_freshness ?? 0, max: 20, color: "var(--c-conv)" },
      { label: "Hyperlocal Proximity", val: bd.hyperlocal_proximity ?? 0, max: 15, color: "var(--c-prox)" },
      { label: "Visual & Production Fit", val: bd.visual_production_fit ?? 0, max: 10, color: "var(--c-vis)" },
    ];
    const penalty = Number(bd.penalty || 0);

    el("drawerBadges").innerHTML = `
      <span class="badge ${s.status === "READY" ? "badge-ready" : "badge-watch"}">${esc(s.status)}</span>
      <span class="badge badge-mr">${esc(s.region)}</span>
      <span class="badge badge-cat">${esc(s.category)}</span>
    `;

    el("drawerBody").innerHTML = `
      <h2 class="drawer-title" id="drawerTitle">${esc(s.title)}</h2>
      <div class="drawer-score-box">
        <div>
          <div class="kpi-label">Virality Score</div>
          <div class="kpi-sub">${s.unique_publishers || 1} publishers · ${(s.platforms || []).join(" + ") || "web"} · ${fmtAge(s.age_hours)}</div>
        </div>
        <div class="drawer-score-num">${Number(s.virality_score).toFixed(1)}</div>
      </div>

      <div>
        <h3>Score Breakdown</h3>
        <div class="breakdown-grid">
          ${axes.map(a => `
            <div class="bd-row">
              <div class="bd-label"><span>${a.label}</span><span>${Number(a.val).toFixed(1)} / ${a.max}</span></div>
              <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, (a.val / a.max) * 100)}%;background:${a.color}"></div></div>
            </div>
          `).join("")}
          ${penalty !== 0 ? `<div class="bd-row"><div class="bd-label"><span>Penalties Applied</span><span style="color:var(--crimson)">${penalty.toFixed(1)}</span></div></div>` : ""}
        </div>
      </div>

      ${(s.why_viral || []).length ? `
        <div>
          <h3>Why It Scored High</h3>
          <ul class="drawer-list">${s.why_viral.map(w => `<li>${esc(w)}</li>`).join("")}</ul>
        </div>` : ""}

      ${(s.risks || []).length ? `
        <div>
          <h3>Verification &amp; Risk Notes</h3>
          <ul class="drawer-list">${s.risks.map(r => `<li>${esc(r)}</li>`).join("")}</ul>
        </div>` : ""}

      <div>
        <h3>Suggested Reel Packaging</h3>
        <div class="story-badges">
          ${s.recommended_hook ? `<span class="badge">hook: ${esc(s.recommended_hook)}</span>` : ""}
          ${s.recommended_voice ? `<span class="badge">voice: ${esc(s.recommended_voice)}</span>` : ""}
        </div>
      </div>

      ${(s.sample_urls || []).length ? `
        <div>
          <h3>Verified Source Links</h3>
          <div class="source-links">
            ${s.sample_urls.map(u => `
              <a class="source-link" href="${esc(safeUrl(u.url))}" target="_blank" rel="noopener noreferrer">
                <span>${esc(u.title || u.url)}</span>
                <strong>${esc(u.publisher)} ↗</strong>
              </a>
            `).join("")}
          </div>
        </div>` : ""}
    `;

    el("drawerBackdrop").hidden = false;
    el("detailDrawer").hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeDrawer() {
    el("drawerBackdrop").hidden = true;
    el("detailDrawer").hidden = true;
    document.body.style.overflow = "";
  }

  function updateAllFilters() {
    renderCategoryChart();
    renderRegionBars();
    renderStoryList();
  }

  async function loadSnapshot() {
    hideError();
    try {
      const resp = await fetch(`./data/radar.json?t=${Date.now()}`, { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      state.data = await resp.json();
      populateCategorySelect();
      renderHeaderAndKpis();
      renderCategoryChart();
      renderEmpiricalChart();
      renderRegionBars();
      renderTop5();
      renderInstagramRadar();
      renderStoryList();
      renderSourceFooter();
    } catch (err) {
      showError(`Could not load Trend Radar snapshot (data/radar.json): ${err.message}`);
    }
  }

  function bindEvents() {
    el("themeBtn").addEventListener("click", () => applyTheme(state.theme === "dark" ? "light" : "dark"));
    el("reloadBtn").addEventListener("click", loadSnapshot);
    el("drawerClose").addEventListener("click", closeDrawer);
    el("drawerBackdrop").addEventListener("click", closeDrawer);
    document.addEventListener("keydown", e => { if (e.key === "Escape") closeDrawer(); });

    el("statusFilter").querySelectorAll("button").forEach(btn => {
      btn.addEventListener("click", () => {
        el("statusFilter").querySelectorAll("button").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        state.status = btn.dataset.status;
        renderStoryList();
      });
    });

    el("empMetricToggle").querySelectorAll("button").forEach(btn => {
      btn.addEventListener("click", () => {
        el("empMetricToggle").querySelectorAll("button").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        state.empMetric = btn.dataset.metric;
        renderEmpiricalChart();
      });
    });

    const igToggle = el("igTabToggle");
    if (igToggle) {
      igToggle.querySelectorAll("button").forEach(btn => {
        btn.addEventListener("click", () => {
          igToggle.querySelectorAll("button").forEach(b => b.classList.remove("active"));
          btn.classList.add("active");
          state.igTab = btn.dataset.igtab;
          renderInstagramRadar();
        });
      });
    }

    const igScopeRow = el("igScopeRow");
    if (igScopeRow) {
      igScopeRow.querySelectorAll("button").forEach(btn => {
        btn.addEventListener("click", () => {
          igScopeRow.querySelectorAll("button").forEach(b => b.classList.remove("active"));
          btn.classList.add("active");
          state.igScope = btn.dataset.igscope;
          renderInstagramRadar();
        });
      });
    }

    el("regionSelect").addEventListener("change", e => { state.region = e.target.value; updateAllFilters(); });
    el("categorySelect").addEventListener("change", e => { state.category = e.target.value; updateAllFilters(); });
    el("sortSelect").addEventListener("change", e => { state.sort = e.target.value; renderStoryList(); });
    el("searchInput").addEventListener("input", e => { state.search = e.target.value; renderStoryList(); });
    el("clearFiltersBtn").addEventListener("click", () => {
      state.region = "ALL";
      state.category = "ALL";
      state.search = "";
      el("regionSelect").value = "ALL";
      el("categorySelect").value = "ALL";
      el("searchInput").value = "";
      updateAllFilters();
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    applyTheme(state.theme);
    bindEvents();
    loadSnapshot();
  });
})();
