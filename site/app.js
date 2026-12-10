/* =========================================================
   AI 行业动态 — 前端逻辑（原生 JS，无依赖）
   ========================================================= */
(function () {
  'use strict';

  var DATA_BASE = '../data';
  var EMPTY_TEXT = '暂无可靠数据，未通过来源核验的内容不会展示';

  var CATEGORIES = [
    { slug: 'all', label: '全部' },
    { slug: 'model-release', label: '大模型发布' },
    { slug: 'product-app', label: '产品与应用' },
    { slug: 'industry', label: '行业动态' },
    { slug: 'funding-ma', label: '融资并购' },
    { slug: 'policy-law', label: '监管政策与法律' },
    { slug: 'robotics', label: '机器人与具身智能' },
    { slug: 'infra-chip', label: '芯片算力与基础设施' },
    { slug: 'research-benchmark', label: '论文研究与基准' },
    { slug: 'tips-opinion', label: '技巧观点与教程' },
    { slug: 'safety-ethics', label: '安全伦理与事故' }
  ];

  var CAT_MAP = {};
  CATEGORIES.forEach(function (c) { CAT_MAP[c.slug] = c; });

  /* 常用分类留在主栏（单行），低频分类收进「更多」 */
  var CHIP_PRIMARY = ['all', 'model-release', 'product-app', 'industry', 'funding-ma', 'policy-law', 'robotics'];
  var CHIP_SECONDARY = ['infra-chip', 'research-benchmark', 'tips-opinion', 'safety-ethics'];

  var CAT_COLOR = {
    'model-release': '#2563eb',
    'product-app': '#0ea5e9',
    'industry': '#0f766e',
    'funding-ma': '#b45309',
    'policy-law': '#7c3aed',
    'robotics': '#db2777',
    'infra-chip': '#0891b2',
    'research-benchmark': '#4f46e5',
    'tips-opinion': '#059669',
    'safety-ethics': '#dc2626'
  };

  var SOURCE_TYPE_LABEL = {
    official: '官方',
    media: '媒体',
    paper: '论文',
    filing: '公告/备案',
    research: '研究报告',
    social: '社交平台',
    community: '社区'
  };

  var GRADE_A_TYPES = { official: 1, paper: 1, filing: 1, regulatory: 1, research: 1 };

  var state = {
    view: 'daily',
    category: 'all',
    query: '',
    dailyDates: [],
    dailyDate: null,
    dailyPayload: null,
    weeks: [],
    week: null,
    weeklyPayload: null,
    yearlyIndex: null,
    currentYear: null,
    yearlyData: null,
    cache: {}
  };

  var dom = {};
  var DESKTOP_MQ = window.matchMedia('(min-width: 1024px)');

  /* ---------------- 启动 ---------------- */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  function boot() {
    dom.tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));
    dom.viewTabs = document.querySelector('.view-tabs');
    dom.drawer = document.getElementById('drawer');
    dom.scrim = document.getElementById('scrim');
    dom.menuBtn = document.getElementById('menuBtn');
    dom.closeBtn = document.getElementById('closeBtn');
    dom.search = document.getElementById('searchInput');
    dom.searchClear = document.getElementById('searchClear');
    dom.chips = document.getElementById('chips');
    dom.results = document.getElementById('results');
    dom.panelTitle = document.getElementById('panelTitle');
    dom.panelMeta = document.getElementById('panelMeta');
    dom.periodSelect = document.getElementById('periodSelect');
    dom.periodLabel = document.getElementById('periodLabel');
    dom.selectWrap = document.getElementById('selectWrap');
    dom.dateWrap = document.getElementById('dateWrap');
    dom.dateInput = document.getElementById('dateInput');
    dom.refreshBtn = document.getElementById('refreshBtn');

    buildChips();
    bindEvents();
    setView('daily');
  }

  function bindEvents() {
    dom.tabs.forEach(function (tab) {
      tab.addEventListener('click', function () { setView(tab.dataset.view); });
    });

    dom.menuBtn.addEventListener('click', openDrawer);
    dom.closeBtn.addEventListener('click', function () { closeDrawer(true); });
    dom.scrim.addEventListener('click', function () { closeDrawer(true); });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeDrawer(true);
    });

    dom.search.addEventListener('input', debounce(function () {
      state.query = dom.search.value.trim();
      dom.searchClear.hidden = !state.query;
      renderCurrent();
    }, 150));

    dom.searchClear.addEventListener('click', function () {
      dom.search.value = '';
      state.query = '';
      dom.searchClear.hidden = true;
      renderCurrent();
      dom.search.focus();
    });

    dom.periodSelect.addEventListener('change', function (e) {
      var value = e.target.value;
      if (state.view === 'weekly') {
        state.week = value;
        renderWeekly();
      } else if (state.view === 'yearly') {
        loadYearly(value);
      }
    });

    /* 日期改为日历选择：整块胶囊都可点击唤出日历 */
    dom.dateWrap.addEventListener('click', function (e) {
      if (e.target === dom.dateInput) return;
      if (dom.dateInput.showPicker) {
        try { dom.dateInput.showPicker(); } catch (err) { /* 已展开或浏览器不支持 */ }
      } else {
        dom.dateInput.focus();
      }
    });

    dom.dateInput.addEventListener('change', function (e) {
      var value = e.target.value;
      if (!value) return;
      state.dailyDate = value;
      renderDaily();
    });

    dom.refreshBtn.addEventListener('click', function () {
      state.cache = {};
      /* 索引一并作废，否则新增的日期/周次/年份不会出现在选择器里 */
      state.dailyDates = [];
      state.weeks = [];
      state.yearlyIndex = null;
      if (state.view === 'daily') { state.dailyPayload = null; renderDaily(true); }
      else if (state.view === 'weekly') { state.weeklyPayload = null; renderWeekly(true); }
      else { state.yearlyData = null; renderYearlyPage(true); }
    });

    if (DESKTOP_MQ.addEventListener) {
      DESKTOP_MQ.addEventListener('change', onBreakpointChange);
    } else if (DESKTOP_MQ.addListener) {
      DESKTOP_MQ.addListener(onBreakpointChange);
    }
  }

  /* ---------------- 抽屉 ---------------- */
  function isDesktop() { return DESKTOP_MQ.matches; }

  function openDrawer() {
    if (isDesktop()) return;
    dom.drawer.classList.add('is-open');
    dom.menuBtn.setAttribute('aria-expanded', 'true');
    dom.scrim.hidden = false;
    document.body.classList.add('drawer-open');
    window.setTimeout(function () {
      try { dom.search.focus({ preventScroll: true }); } catch (err) { dom.search.focus(); }
    }, 140);
  }

  function closeDrawer(returnFocus) {
    if (!dom.drawer.classList.contains('is-open')) return;
    dom.drawer.classList.remove('is-open');
    dom.menuBtn.setAttribute('aria-expanded', 'false');
    dom.scrim.hidden = true;
    document.body.classList.remove('drawer-open');
    if (returnFocus) {
      try { dom.menuBtn.focus({ preventScroll: true }); } catch (err) { dom.menuBtn.focus(); }
    }
  }

  function onBreakpointChange() {
    if (isDesktop()) closeDrawer(false);
  }

  /* ---------------- 分类 chips ---------------- */
  function chipButton(slug) {
    var c = CAT_MAP[slug];
    if (!c) return '';
    var active = slug === state.category;
    return '<button type="button" class="chip' + (active ? ' is-active' : '') + '"' +
      ' data-slug="' + esc(slug) + '" aria-pressed="' + active + '">' +
      '<span class="chip-text">' + esc(c.label) + '</span>' +
      '<span class="chip-count" hidden></span>' +
      '</button>';
  }

  function buildChips() {
    dom.chips.innerHTML =
      CHIP_PRIMARY.map(chipButton).join('') +
      '<span class="chips-more" id="chipsMore">' +
        '<button type="button" class="chip chip-more" id="moreBtn" aria-expanded="false" aria-haspopup="true" aria-label="更多分类">' +
          '<span class="chip-text" id="moreLabel">更多</span>' +
          '<svg class="chip-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg>' +
        '</button>' +
        '<span class="more-menu" id="moreMenu" role="group" aria-label="更多分类">' +
          CHIP_SECONDARY.map(chipButton).join('') +
        '</span>' +
      '</span>';

    dom.chipsMore = document.getElementById('chipsMore');
    dom.moreBtn = document.getElementById('moreBtn');
    dom.moreLabel = document.getElementById('moreLabel');

    dom.chips.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.chip-more')) {
        toggleMore();
        return;
      }
      var btn = e.target.closest ? e.target.closest('.chip') : null;
      if (!btn) return;
      selectCategory(btn.dataset.slug || 'all');
    });

    document.addEventListener('click', function (e) {
      if (!dom.chips.contains(e.target)) closeMore();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMore();
    });

    syncChips();
  }

  function selectCategory(slug) {
    state.category = slug;
    closeMore();
    syncChips();
    renderCurrent();
    if (!isDesktop()) closeDrawer(false);
  }

  function toggleMore() {
    if (!dom.chipsMore) return;
    var open = dom.chipsMore.classList.toggle('is-open');
    dom.moreBtn.setAttribute('aria-expanded', String(open));
  }

  function closeMore() {
    if (!dom.chipsMore) return;
    dom.chipsMore.classList.remove('is-open');
    if (dom.moreBtn) dom.moreBtn.setAttribute('aria-expanded', 'false');
  }

  /* 角标数量：当前视图的数据池里，各分类实际条数 */
  function currentPool() {
    if (state.view === 'daily') return (state.dailyPayload && state.dailyPayload.items) || [];
    if (state.view === 'weekly') return (state.weeklyPayload && state.weeklyPayload.top_events) || [];
    if (state.view === 'yearly') return (state.yearlyData && state.yearlyData.top_events) || [];
    return [];
  }

  function chipCounts() {
    var pool = currentPool();
    var map = { all: 0 };
    pool.forEach(function (item) {
      map.all++;
      var key = item && item.category;
      if (key) map[key] = (map[key] || 0) + 1;
    });
    return map;
  }

  function syncChips() {
    if (!dom.chips) return;
    var counts = chipCounts();
    var activeIsSub = CHIP_SECONDARY.indexOf(state.category) !== -1;

    Array.prototype.forEach.call(dom.chips.querySelectorAll('.chip[data-slug]'), function (btn) {
      var slug = btn.dataset.slug;
      var on = slug === state.category;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));

      var badge = btn.querySelector('.chip-count');
      if (!badge) return;
      var n = counts[slug];
      if (on && typeof n === 'number') {
        badge.textContent = String(n);
        badge.hidden = false;
      } else {
        badge.textContent = '';
        badge.hidden = true;
      }
    });

    if (dom.moreBtn) {
      dom.moreBtn.classList.toggle('is-active', activeIsSub);
      dom.moreLabel.textContent = activeIsSub && CAT_MAP[state.category] ? CAT_MAP[state.category].label : '更多';
      dom.moreBtn.setAttribute('aria-label', activeIsSub ? '更多分类，当前：' + CAT_MAP[state.category].label : '更多分类');
    }
  }

  /* ---------------- 数据读取 ---------------- */
  function getJSON(path, fresh) {
    if (!fresh && Object.prototype.hasOwnProperty.call(state.cache, path)) {
      return Promise.resolve(state.cache[path]);
    }
    /* 加时间戳绕开浏览器/CDN 对 .json 的强缓存（Pages 默认 max-age=600），
       否则数据更新后页面仍会拿到旧文件，表现为「数据更新了但网页没变」 */
    var url = path + (path.indexOf('?') < 0 ? '?' : '&') + '_t=' + Date.now();
    return fetch(url, { cache: fresh ? 'reload' : 'no-cache' }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status + ' · ' + path);
      return res.json().then(function (json) {
        state.cache[path] = json;
        return json;
      });
    });
  }

  function normalizeKeys(payload, keys) {
    var list = [];
    if (Array.isArray(payload)) {
      list = payload;
    } else if (payload && typeof payload === 'object') {
      for (var i = 0; i < keys.length; i++) {
        if (Array.isArray(payload[keys[i]])) { list = payload[keys[i]]; break; }
      }
    }
    return list.map(function (v) {
      if (typeof v === 'string') return v;
      if (v && typeof v === 'object') return v.date || v.week || v.key || v.id || '';
      return '';
    }).filter(Boolean);
  }

  function ensureDailyIndex(fresh) {
    if (state.dailyDates.length && !fresh) return Promise.resolve();
    return getJSON(DATA_BASE + '/daily/index.json', fresh).then(function (payload) {
      state.dailyDates = normalizeKeys(payload, ['dates', 'items', 'days', 'data']).sort().reverse();
    });
  }

  function ensureWeeklyIndex(fresh) {
    if (state.weeks.length && !fresh) return Promise.resolve();
    return getJSON(DATA_BASE + '/weekly/index.json', fresh).then(function (payload) {
      state.weeks = normalizeKeys(payload, ['weeks', 'items', 'data']).sort().reverse();
    });
  }

  /* ---------------- 视图切换 ---------------- */
  function setView(view) {
    state.view = view === 'weekly' ? 'weekly' : (view === 'yearly' ? 'yearly' : 'daily');
    dom.tabs.forEach(function (t) {
      var on = t.dataset.view === state.view;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
    if (dom.viewTabs) dom.viewTabs.setAttribute('data-active', state.view);
    if (!isDesktop()) closeDrawer(false);

    var run = state.view === 'daily' ? renderDaily
      : (state.view === 'weekly' ? renderWeekly : renderYearlyPage);
    Promise.resolve(run()).catch(function (err) {
      renderFailure(err);
    });
  }

  function renderCurrent() {
    if (state.view === 'daily') {
      if (!state.dailyPayload) { setView('daily'); return; }
      renderDailyCards();
    } else if (state.view === 'weekly') {
      if (!state.weeklyPayload) { setView('weekly'); return; }
      renderWeeklyReport();
    } else {
      renderYearly();
    }
  }

  /* ---------------- 每日动态 ---------------- */
  function renderDaily(fresh) {
    setLoading();
    return ensureDailyIndex(fresh)
      .then(function () {
        if (!state.dailyDates.length) throw new Error('日报索引为空');
        /* 手动刷新时，索引里出现更晚的日期就自动跳到最新一天 */
        var stale = !state.dailyDate || state.dailyDates.indexOf(state.dailyDate) === -1;
        if (stale || (fresh && state.dailyDates[0] > state.dailyDate)) {
          state.dailyDate = state.dailyDates[0];
        }
        return getJSON(DATA_BASE + '/daily/' + state.dailyDate + '.json')
          .catch(function () { return { status: 'missing', items: [] }; });
      })
      .then(function (payload) {
        state.dailyPayload = payload || {};
        renderPeriodSelect(state.dailyDates, state.dailyDate, '日期', 'date');
        renderDailyCards();
      })
      .catch(renderFailure);
  }

  /* 口径兜底：数据文件的 date 是「日报归档日」，条目里的 event_date 才是「事件发生日」。
     两者不一致时（生成任务把文件名写成生成当天），在标题栏明确提示，避免看起来像数据错乱。 */
  function contentDateMismatch(payload, date) {
    var items = Array.isArray(payload && payload.items) ? payload.items : [];
    if (!date || items.length < 2) return '';
    var tally = {};
    items.forEach(function (it) {
      var d = String((it && it.event_date) || '').slice(0, 10);
      if (d) tally[d] = (tally[d] || 0) + 1;
    });
    var top = '';
    var best = 0;
    Object.keys(tally).forEach(function (k) {
      if (tally[k] > best) { best = tally[k]; top = k; }
    });
    if (!top || top === date) return '';
    if (best * 2 <= items.length) return '';
    return '内容事件日期为 ' + top;
  }

  function renderDailyCards() {
    dom.panelTitle.textContent = '每日动态';

    var payload = state.dailyPayload || {};
    var items = Array.isArray(payload.items) ? payload.items : [];
    var missing = payload.status === 'missing';
    var failed = !state.dailyPayload || (payload.status && payload.status !== 'ok' && !missing);
    var list = (failed || missing) ? [] : items.filter(matches).sort(byImportance);

    updateDailyMeta(items.length, list.length, failed, missing, contentDateMismatch(payload, state.dailyDate));
    syncChips();

    if (missing) {
      dom.results.innerHTML = emptyState('该日期没有日报数据（未生成 data/daily/' + state.dailyDate + '.json）。可查看的日期：' + availableDateHint());
      return;
    }
    if (!list.length) {
      dom.results.innerHTML = emptyState(failed ? '该日期的数据未通过核验或暂时不可用。' : '');
      return;
    }
    dom.results.innerHTML = '<div class="cards">' + list.map(cardHTML).join('') + '</div>';
  }

  function availableDateHint() {
    var dates = state.dailyDates || [];
    if (!dates.length) return '暂无';
    var head = dates.slice(0, 5).join('、');
    return dates.length > 5 ? head + ' 等 ' + dates.length + ' 天' : head;
  }

  function updateDailyMeta(total, shown, failed, missing, notice) {
    var parts = [];
    if (state.dailyDate) parts.push(state.dailyDate);
    if (failed) {
      parts.push('状态：未通过核验');
    } else if (missing) {
      parts.push('该日期暂无数据');
    } else {
      parts.push('共 ' + total + ' 条' + (shown !== total ? ' · 命中 ' + shown + ' 条' : ''));
    }
    if (state.category !== 'all' && CAT_MAP[state.category]) {
      parts.push('分类：' + CAT_MAP[state.category].label);
    }
    if (state.query) parts.push('搜索：“' + state.query + '”');
    if (notice) parts.push(notice);
    dom.panelMeta.textContent = parts.join(' · ');
  }

  function byImportance(a, b) {
    var sa = toScore(a && a.importance_score);
    var sb = toScore(b && b.importance_score);
    if (sb !== sa) return sb - sa;
    var da = String((a && a.event_date) || '');
    var db = String((b && b.event_date) || '');
    return db.localeCompare(da);
  }

  function isFiltering() {
    return state.category !== 'all' || !!state.query;
  }

  function matches(item) {
    if (!item) return false;
    if (state.category !== 'all' && item.category !== state.category) return false;
    if (!state.query) return true;
    var q = state.query.toLowerCase();
    var hay = [
      item.title_zh,
      item.summary_zh,
      item.why_important_zh,
      (Array.isArray(item.tags) ? item.tags.join(' ') : ''),
      (Array.isArray(item.sources) ? item.sources.map(function (s) { return s && s.name; }).join(' ') : '')
    ].filter(Boolean).join(' ').toLowerCase();
    return hay.indexOf(q) !== -1;
  }

  /* ---------------- 卡片 ---------------- */
  function cardHTML(item) {
    var cat = CAT_MAP[item.category];
    var catLabel = cat ? cat.label : '未分类';
    var color = CAT_COLOR[item.category] || 'var(--accent)';
    var score = toScore(item.importance_score);
    var scoreText = score === null ? '—' : score.toFixed(1);
    var barWidth = score === null ? 0 : Math.round((score / 10) * 100);
    var confText = toConfidence(item.confidence);
    var tags = Array.isArray(item.tags) ? item.tags.filter(Boolean) : [];
    var sources = Array.isArray(item.sources) ? item.sources.filter(function (s) { return s && s.name; }) : [];
    var eventDate = item.event_date || '';

    var tagsHTML = tags.length
      ? '<ul class="tags">' + tags.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>'
      : '';

    var whyHTML = item.why_important_zh
      ? '<div class="why">' +
          '<span class="why-label">为什么重要</span>' +
          '<p class="why-text">' + esc(item.why_important_zh) + '</p>' +
        '</div>'
      : '';

    var verifyHTML = item.verification_notes
      ? '<p class="verify"><span class="verify-label">核验说明</span>' + esc(item.verification_notes) + '</p>'
      : '';

    return '' +
      '<article class="card" style="--cat:' + color + '">' +
        '<div class="card-head">' +
          '<span class="badge">' + esc(catLabel) + '</span>' +
          (eventDate ? '<time class="card-date" datetime="' + esc(eventDate) + '">' + esc(eventDate) + '</time>' : '') +
        '</div>' +
        '<h2 class="card-title">' + esc(item.title_zh || '未命名新闻') + '</h2>' +
        '<p class="card-summary">' + esc(item.summary_zh || '') + '</p>' +
        whyHTML +
        tagsHTML +
        '<div class="metrics">' +
          '<span class="metric">' +
            '<span>重要性</span>' +
            '<span class="bar"><i style="width:' + barWidth + '%"></i></span>' +
            '<b class="metric-val">' + scoreText + '</b>' +
          '</span>' +
          '<span class="metric"><span>置信度</span><b class="metric-val">' + esc(confText) + '</b></span>' +
        '</div>' +
        (sources.length
          ? '<div class="sources">' +
              '<h3 class="sources-title">来源 · ' + sources.length + '</h3>' +
              sourcesHTML(sources) +
            '</div>'
          : '') +
        verifyHTML +
      '</article>';
  }

  function sourcesHTML(sources) {
    var lis = sources.map(function (s) {
      var url = safeUrl(s.url);
      var grade = sourceGrade(s);
      var typeLabel = SOURCE_TYPE_LABEL[String(s.source_type || '').toLowerCase()] || s.source_type || '';
      var nameHTML = url
        ? '<a class="src-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.name) + '</a>'
        : '<span class="src-link is-static">' + esc(s.name) + '</span>';

      return '<li>' +
        nameHTML +
        '<span class="grade grade-' + grade.toLowerCase() + '" title="来源等级 ' + grade + '">' + grade + '</span>' +
        (typeLabel ? '<span class="src-type">' + esc(typeLabel) + '</span>' : '') +
        (s.published_at ? '<time class="src-time" datetime="' + esc(s.published_at) + '">' + esc(s.published_at) + '</time>' : '') +
        '</li>';
    }).join('');
    return '<ul class="src-list">' + lis + '</ul>';
  }

  function sourceGrade(s) {
    var explicit = String(s.grade || s.source_grade || '').toUpperCase();
    if (explicit === 'A' || explicit === 'B') return explicit;
    var type = String(s.source_type || '').toLowerCase();
    return (s.is_primary || GRADE_A_TYPES[type]) ? 'A' : 'B';
  }

  /* ---------------- 周报 ---------------- */
  function renderWeekly(fresh) {
    setLoading();
    return ensureWeeklyIndex(fresh)
      .then(function () {
        if (!state.weeks.length) throw new Error('周报索引为空');
        if (!state.week || state.weeks.indexOf(state.week) === -1) {
          state.week = state.weeks[0];
        }
        return getJSON(DATA_BASE + '/weekly/' + state.week + '.json');
      })
      .then(function (payload) {
        state.weeklyPayload = payload || {};
        renderPeriodSelect(state.weeks, state.week, '周次');
        renderWeeklyReport();
      })
      .catch(renderFailure);
  }

  function renderWeeklyReport() {
    dom.panelTitle.textContent = '周报';

    var p = state.weeklyPayload || {};
    var failed = !state.weeklyPayload || (p.status && p.status !== 'ok');
    var headline = (!failed && p.headline && typeof p.headline === 'object') ? p.headline : null;
    var topEvents = (!failed && Array.isArray(p.top_events)) ? p.top_events.filter(matches) : [];
    var trends = (!failed && pickPoints(p, ['trends'])) || [];
    var risks = (!failed && pickPoints(p, ['risks'])) || [];
    var opportunities = (!failed && pickPoints(p, ['opportunities'])) || [];
    var watchlist = (!failed && pickPoints(p, ['watchlist', 'watch'])) || [];

    var period = p.period && p.period.start && p.period.end
      ? p.period.start + ' → ' + p.period.end
      : '';

    var metaParts = [];
    if (state.week) metaParts.push(state.week);
    if (period) metaParts.push(period);
    if (!failed) metaParts.push('Top 事件 ' + topEvents.length + ' 条');
    dom.panelMeta.textContent = metaParts.join(' · ') || EMPTY_TEXT;
    syncChips();

    if (failed || (!headline && !topEvents.length)) {
      dom.results.innerHTML = emptyState(failed
        ? '该周报未通过核验或暂时不可用。'
        : (isFiltering() ? '该筛选条件下本周暂无事件。' : ''));
      return;
    }

    var html = '<div class="weekly">';

    if (headline) {
      var hColor = CAT_COLOR[headline.category] || 'var(--accent)';
      var hSources = Array.isArray(headline.sources)
        ? headline.sources.filter(function (s) { return s && s.name; })
        : [];
      html +=
        '<article class="hero" style="--cat:' + hColor + '">' +
          '<div class="hero-top">' +
            '<span class="badge">头条</span>' +
            (period ? '<span class="hero-week">' + esc(period) + '</span>' : '') +
          '</div>' +
          '<h2 class="hero-title">' + esc(headline.title_zh || headline.title || '本周头条') + '</h2>' +
          (headline.summary_zh ? '<p class="hero-summary">' + esc(headline.summary_zh) + '</p>' : '') +
          (headline.why_important_zh
            ? '<div class="why"><span class="why-label">为什么重要</span>' +
              '<p class="why-text">' + esc(headline.why_important_zh) + '</p></div>'
            : '') +
          (hSources.length
            ? '<div class="hero-sources"><h3 class="sources-title">来源 · ' + hSources.length + '</h3>' +
              sourcesHTML(hSources) + '</div>'
            : '') +
        '</article>';
    }

    if (topEvents.length) {
      html +=
        '<section class="block block-events">' +
          '<h2 class="block-title">Top 事件</h2>' +
          '<ol class="events">' + topEvents.map(eventHTML).join('') + '</ol>' +
        '</section>';
    }

    var grid = '';
    grid += blockHTML('趋势', 'block-trend', trends);
    grid += blockHTML('风险', 'block-risk', risks);
    grid += blockHTML('机会', 'block-opp', opportunities);
    grid += blockHTML('待观察', 'block-watch', watchlist);
    if (grid) html += '<div class="block-grid">' + grid + '</div>';

    html += '</div>';
    dom.results.innerHTML = html;
  }

  function eventHTML(item, index) {
    var it = item || {};
    var cat = CAT_MAP[it.category];
    var color = CAT_COLOR[it.category] || 'var(--accent)';
    var score = toScore(it.importance_score);

    return '<li class="event">' +
      '<span class="event-rank">' + (index + 1) + '</span>' +
      '<div class="event-body" style="--cat:' + color + '">' +
        '<div class="event-head">' +
          '<h3 class="event-title">' + esc(it.title_zh || it.title || '（无标题）') + '</h3>' +
          (cat ? '<span class="badge">' + esc(cat.label) + '</span>' : '') +
        '</div>' +
        (it.summary_zh ? '<p class="event-summary">' + esc(it.summary_zh) + '</p>' : '') +
        '<div class="event-meta">' +
          (score !== null ? '<span>重要性 ' + score.toFixed(1) + '</span>' : '') +
          (it.event_date ? '<time datetime="' + esc(it.event_date) + '">' + esc(it.event_date) + '</time>' : '') +
        '</div>' +
      '</div>' +
    '</li>';
  }

  function blockHTML(title, cls, points) {
    if (!points.length) return '';
    return '<section class="block ' + cls + '">' +
      '<h2 class="block-title">' + esc(title) + '</h2>' +
      '<ul class="points">' + points.map(pointHTML).join('') + '</ul>' +
    '</section>';
  }

  function pointHTML(item) {
    if (typeof item === 'string') {
      return '<li><p class="point-text">' + esc(item) + '</p></li>';
    }
    var it = item || {};
    var title = it.title_zh || it.title || it.name || '';
    var detail = it.detail_zh || it.summary_zh || it.detail || it.text || '';
    return '<li>' +
      (title ? '<h3 class="point-title">' + esc(title) + '</h3>' : '') +
      (detail ? '<p class="point-text">' + esc(detail) + '</p>' : '') +
    '</li>';
  }

  function pickPoints(payload, keys) {
    for (var i = 0; i < keys.length; i++) {
      if (Array.isArray(payload[keys[i]])) return payload[keys[i]];
    }
    return [];
  }

  /* ---------------- 年报 ---------------- */
  function yearlyYears() {
    var list = (state.yearlyIndex && Array.isArray(state.yearlyIndex.years)) ? state.yearlyIndex.years : [];
    return list.map(String).filter(Boolean).sort().reverse();
  }

  function ensureYearlyIndex(fresh) {
    if (state.yearlyIndex && !fresh) return Promise.resolve();
    return getJSON(DATA_BASE + '/yearly/index.json', fresh).then(function (payload) {
      var years = normalizeKeys(payload, ['years', 'items', 'data']);
      state.yearlyIndex = { years: years.map(String).sort().reverse() };
    });
  }

  function loadYearlyLatest() {
    return ensureYearlyIndex().then(function () {
      var years = yearlyYears();
      if (!years.length) {
        state.currentYear = null;
        state.yearlyData = null;
        renderPeriodSelect([], '', '年份');
        renderYearly();
        return;
      }
      return loadYearly(years[0]);
    });
  }

  function loadYearly(year) {
    var y = String(year || '');
    return getJSON(DATA_BASE + '/yearly/' + y + '.json')
      .then(function (payload) {
        state.currentYear = y;
        state.yearlyData = payload || null;
        renderPeriodSelect(yearlyYears(), y, '年份');
        renderYearly();
      })
      .catch(function (err) {
        if (window.console && console.warn) {
          console.warn('[AI 行业动态] 年报加载失败：', err && err.message ? err.message : err);
        }
        state.currentYear = y;
        state.yearlyData = null;
        renderPeriodSelect(yearlyYears(), y, '年份');
        renderYearly();
      });
  }

  function renderYearlyPage(fresh) {
    setLoading();
    return ensureYearlyIndex(fresh)
      .then(function () {
        var years = yearlyYears();
        var keep = state.currentYear && years.indexOf(state.currentYear) !== -1;
        if (keep && state.yearlyData) {
          renderPeriodSelect(years, state.currentYear, '年份');
          renderYearly();
          return;
        }
        if (keep) return loadYearly(state.currentYear);
        return loadYearlyLatest();
      })
      .catch(renderFailure);
  }

  function renderYearly() {
    dom.panelTitle.textContent = '年报';

    var p = state.yearlyData || {};
    var failed = !!state.yearlyData && p.status && p.status !== 'ok';
    var events = (!failed && Array.isArray(p.top_events)) ? p.top_events.filter(matches) : [];
    events.sort(byRank);

    var metaParts = [];
    if (state.currentYear) metaParts.push(state.currentYear + ' 年');
    if (p.generated_at) metaParts.push('生成于 ' + String(p.generated_at).slice(0, 10));
    if (!failed && events.length) metaParts.push('年度事件 ' + events.length + ' 条');
    dom.panelMeta.textContent = metaParts.join(' · ') || EMPTY_TEXT;
    syncChips();

    if (failed || !events.length) {
      dom.results.innerHTML = yearlyEmpty(failed
        ? '本年度暂无通过来源核验的数据（原因见数据文件）。'
        : (isFiltering() ? '该筛选条件下暂无年度事件。' : '暂无年报数据，请等待年度汇总任务运行。'));
      return;
    }

    var trends = Array.isArray(p.yearly_trends_zh) ? p.yearly_trends_zh : [];
    var keywords = Array.isArray(p.keywords) ? p.keywords.map(keywordLine).filter(Boolean) : [];
    var risks = Array.isArray(p.risks_zh) ? p.risks_zh : [];
    var opportunities = Array.isArray(p.opportunities_zh) ? p.opportunities_zh : [];

    var html = '<div class="weekly">';

    if (p.headline_zh) {
      html +=
        '<article class="hero">' +
          '<div class="hero-top">' +
            '<span class="badge">年度主线</span>' +
            (state.currentYear ? '<span class="hero-week">' + esc(state.currentYear) + ' 年</span>' : '') +
          '</div>' +
          '<h2 class="hero-title">' + esc(p.headline_zh) + '</h2>' +
        '</article>';
    }

    html +=
      '<section class="block block-events">' +
        '<h2 class="block-title">年度 Top 事件</h2>' +
        '<ol class="events">' + events.map(yearlyEventHTML).join('') + '</ol>' +
      '</section>';

    var grid = '';
    grid += blockHTML('年度趋势', 'block-trend', trends);
    grid += blockHTML('年度关键词', 'block-watch', keywords);
    grid += blockHTML('风险', 'block-risk', risks);
    grid += blockHTML('机会', 'block-opp', opportunities);
    if (grid) html += '<div class="block-grid">' + grid + '</div>';

    html += '</div>';
    dom.results.innerHTML = html;
  }

  function yearlyEventHTML(item, index) {
    var it = item || {};
    var cat = CAT_MAP[it.category];
    var color = CAT_COLOR[it.category] || 'var(--accent)';
    var score = toScore(it.importance_score);
    var month = it.month || (it.event_date ? String(it.event_date).slice(0, 7) : '');
    var sources = yearlySources(it.sources);
    var rank = Number(it.rank) > 0 ? Number(it.rank) : index + 1;

    return '<li class="event">' +
      '<span class="event-rank">' + rank + '</span>' +
      '<div class="event-body" style="--cat:' + color + ';flex:1 1 auto">' +
        '<div class="event-head">' +
          (cat ? '<span class="badge">' + esc(cat.label) + '</span>' : '') +
          (month ? '<span class="src-time">' + esc(month) + '</span>' : '') +
        '</div>' +
        '<h3 class="event-title">' + esc(it.title_zh || '（无标题）') + '</h3>' +
        (it.summary_zh ? '<p class="event-summary">' + esc(it.summary_zh) + '</p>' : '') +
        (it.why_important_zh ? whyBlockHTML('为什么重要', it.why_important_zh) : '') +
        (it.impact_zh ? whyBlockHTML('中长期影响', it.impact_zh) : '') +
        '<div class="event-meta">' +
          (score !== null ? '<span>重要性 ' + score.toFixed(1) + '</span>' : '') +
          (it.confidence != null && it.confidence !== ''
            ? '<span>置信度 ' + esc(toConfidence(it.confidence)) + '</span>' : '') +
          (it.event_date ? '<time datetime="' + esc(it.event_date) + '">' + esc(it.event_date) + '</time>' : '') +
        '</div>' +
        (sources.length
          ? '<div class="sources">' +
              '<h3 class="sources-title">来源 · ' + sources.length + '</h3>' +
              sourcesHTML(sources) +
            '</div>'
          : '') +
        (it.verification_notes
          ? '<p class="verify"><span class="verify-label">核验说明</span>' + esc(it.verification_notes) + '</p>'
          : '') +
      '</div>' +
    '</li>';
  }

  /* 年报的 source_type 直接用 A/B 标注等级，先剔除避免与等级徽章重复显示 */
  function yearlySources(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (s) { return s && s.name; }).map(function (s) {
      var copy = {};
      for (var k in s) {
        if (Object.prototype.hasOwnProperty.call(s, k)) copy[k] = s[k];
      }
      if (/^[ab]$/i.test(String(copy.source_type || ''))) delete copy.source_type;
      return copy;
    });
  }

  function whyBlockHTML(label, text) {
    return '<div class="why">' +
      '<span class="why-label">' + esc(label) + '</span>' +
      '<p class="why-text">' + esc(text) + '</p>' +
    '</div>';
  }

  function keywordLine(item) {
    if (typeof item === 'string') return item;
    if (!item || typeof item !== 'object') return '';
    var word = item.word || item.name || item.keyword || '';
    if (!word) return '';
    var note = item.note || item.note_zh || item.explain_zh || '';
    return note ? word + '：' + note : word;
  }

  function byRank(a, b) {
    var ra = Number(a && a.rank);
    var rb = Number(b && b.rank);
    if (isFinite(ra) && isFinite(rb) && ra !== rb) return ra - rb;
    var da = String((a && a.event_date) || '');
    var db = String((b && b.event_date) || '');
    return da.localeCompare(db);
  }

  function yearlyEmpty(text) {
    return '<div class="empty"><p class="empty-title">' + esc(text) + '</p></div>';
  }

  /* ---------------- 周期选择 ---------------- */
  function renderPeriodSelect(list, current, label, mode) {
    var useDatePicker = mode === 'date';

    dom.dateWrap.hidden = !useDatePicker;
    dom.selectWrap.hidden = useDatePicker;

    if (useDatePicker) {
      if (current) dom.dateInput.value = current;
      dom.dateInput.disabled = !(list && list.length);
      return;
    }

    dom.periodLabel.textContent = label;
    if (!list || !list.length) {
      dom.periodSelect.innerHTML = '<option value="">—</option>';
      dom.periodSelect.disabled = true;
      return;
    }
    dom.periodSelect.disabled = false;
    dom.periodSelect.innerHTML = list.map(function (v) {
      return '<option value="' + esc(v) + '"' + (v === current ? ' selected' : '') + '>' + esc(v) + '</option>';
    }).join('');
  }

  /* ---------------- 状态渲染 ---------------- */
  function setLoading() {
    dom.panelMeta.textContent = '正在加载…';
    dom.results.innerHTML = '<div class="skeleton">' +
      '<div class="sk-card"></div><div class="sk-card"></div><div class="sk-card"></div>' +
      '</div>';
  }

  function renderFailure(err) {
    if (window.console && console.warn) {
      console.warn('[AI 行业动态] 数据加载失败：', err && err.message ? err.message : err);
    }
    dom.panelMeta.textContent = '数据不可用';
    dom.results.innerHTML = emptyState('无法加载数据文件：请通过本地服务器访问本站，而不是直接双击打开 HTML。');
  }

  function emptyState(hint) {
    return '<div class="empty">' +
      '<svg class="empty-icon" viewBox="0 0 24 24" aria-hidden="true">' +
        '<path d="M12 3 3.5 7.5v9L12 21l8.5-4.5v-9L12 3Z"/>' +
        '<path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/>' +
      '</svg>' +
      '<p class="empty-title">' + EMPTY_TEXT + '</p>' +
      (hint ? '<p class="empty-hint">' + esc(hint) + '</p>' : '') +
      '<p class="empty-hint">本地预览：在项目根目录执行 <code>python -m http.server 8000</code>，然后访问 <code>/site/</code>。</p>' +
    '</div>';
  }

  /* ---------------- 工具 ---------------- */
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  function safeUrl(url) {
    var s = String(url || '').trim();
    return /^https?:\/\//i.test(s) ? s : '';
  }

  function toScore(value) {
    var n = Number(value);
    if (!isFinite(n)) return null;
    return Math.max(0, Math.min(10, n));
  }

  var CONFIDENCE_LABEL = {
    'very high': '很高', 'high': '高', 'medium-high': '偏高', 'medium': '中',
    'medium-low': '偏低', 'low': '低', 'very low': '很低',
    'verified': '已核验', 'unverified': '未核验'
  };

  function toConfidence(value) {
    if (typeof value === 'string' && value.trim()) {
      var text = value.trim();
      if (!/^\d+(\.\d+)?$/.test(text)) {
        return CONFIDENCE_LABEL[text.toLowerCase()] || text;
      }
      value = Number(text);
    }
    var n = Number(value);
    if (!isFinite(n)) return '—';
    var pct = n <= 1 ? n * 100 : n;
    return Math.round(pct) + '%';
  }

  function debounce(fn, wait) {
    var timer = null;
    return function () {
      var args = arguments;
      window.clearTimeout(timer);
      timer = window.setTimeout(function () { fn.apply(null, args); }, wait);
    };
  }
})();
