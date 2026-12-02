/* ==========================================================================
   YourJournal — script.js
   Navigation, scroll effects, and a fully working localStorage trade journal.
   ========================================================================== */
(() => {
  'use strict';

  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  initCandleBackground();

  /* ---------------------------------------------------------- Sticky header */
  const header = document.getElementById('siteHeader');

  function onScroll() {
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 8);
  }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* -------------------------------------------------------- FAQ accordion */
  const faqItems = [...document.querySelectorAll('.faq-item')];

  function setFaqOpen(item, open) {
    item.classList.toggle('is-open', open);
    const button = item.querySelector('.faq-question');
    const answer = item.querySelector('.faq-answer');
    if (button) button.setAttribute('aria-expanded', String(open));
    if (answer) answer.setAttribute('aria-hidden', String(!open));
  }

  faqItems.forEach((item) => {
    const button = item.querySelector('.faq-question');
    if (!button) return;
    setFaqOpen(item, item.classList.contains('is-open'));

    button.addEventListener('click', () => {
      const willOpen = !item.classList.contains('is-open');
      faqItems.forEach((other) => setFaqOpen(other, false));
      if (willOpen) setFaqOpen(item, true);
    });
  });

  /* -------------------------------------------------------------- Mobile nav */
  const nav = document.getElementById('primaryNav');
  const navToggle = document.getElementById('navToggle');

  function setMenu(open) {
    if (!nav || !navToggle) return;
    nav.classList.toggle('is-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  }

  if (nav && navToggle) {
    navToggle.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));

    nav.addEventListener('click', (event) => {
      if (event.target.closest('a')) setMenu(false);
    });

    document.addEventListener('click', (event) => {
      if (!nav.classList.contains('is-open')) return;
      if (!nav.contains(event.target) && !navToggle.contains(event.target)) setMenu(false);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) {
        setMenu(false);
        navToggle.focus();
      }
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 900) setMenu(false);
    });
  }

  /* --------------------------------------------------------- Active nav link */
  const navLinks = [...document.querySelectorAll('.nav-link')];
  const sections = ['products', 'ai', 'platform', 'journal']
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  if (sections.length && 'IntersectionObserver' in window) {
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          navLinks.forEach((link) => {
            link.classList.toggle('is-active', link.getAttribute('href') === `#${entry.target.id}`);
          });
        });
      },
      { rootMargin: '-45% 0px -50% 0px' }
    );
    sections.forEach((section) => spy.observe(section));
  }

  /* ----------------------------------------------------------- Reveal on scroll */
  const revealItems = document.querySelectorAll('.reveal');

  if (!('IntersectionObserver' in window) || reduceMotion) {
    revealItems.forEach((item) => item.classList.add('is-visible'));
  } else {
    const revealer = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -40px 0px' }
    );

    revealItems.forEach((item) => revealer.observe(item));

    window.setTimeout(() => {
      revealItems.forEach((item) => {
        if (item.getBoundingClientRect().top < window.innerHeight) {
          item.classList.add('is-visible');
        }
      });
    }, 500);
  }

  /* ------------------------------------------------------- Product tabs */
  const productTabs = [...document.querySelectorAll('.product-tab')];
  const productPanels = [...document.querySelectorAll('.product-panel')];

  function activateProduct(tab, moveFocus = false) {
    if (!tab) return;

    productTabs.forEach((item) => {
      const active = item === tab;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-selected', String(active));
      item.tabIndex = active ? 0 : -1;
    });

    productPanels.forEach((panel) => {
      const active = panel.dataset.panel === tab.dataset.tab;
      panel.classList.toggle('is-active', active);
      if (active) panel.removeAttribute('hidden');
      else panel.setAttribute('hidden', '');
    });

    if (moveFocus) tab.focus();
  }

  productTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activateProduct(tab));

    tab.addEventListener('keydown', (event) => {
      let target = null;
      if (event.key === 'ArrowRight') target = productTabs[(index + 1) % productTabs.length];
      else if (event.key === 'ArrowLeft') target = productTabs[(index - 1 + productTabs.length) % productTabs.length];
      else if (event.key === 'Home') target = productTabs[0];
      else if (event.key === 'End') target = productTabs[productTabs.length - 1];
      if (!target) return;
      event.preventDefault();
      activateProduct(target, true);
    });
  });

  /* -------------------------------------------------------- ZELLA AI modes */
  const aiModeButtons = [...document.querySelectorAll('.ai-mode-btn')];
  const aiModePanels = [...document.querySelectorAll('.ai-mode-panel')];

  function setAiMode(button) {
    if (!button) return;
    aiModeButtons.forEach((item) => {
      const active = item === button;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-pressed', String(active));
    });
    aiModePanels.forEach((panel) => {
      const active = panel.dataset.aiPanel === button.dataset.aiMode;
      if (active) panel.removeAttribute('hidden');
      else panel.setAttribute('hidden', '');
    });
  }

  aiModeButtons.forEach((button) => {
    button.addEventListener('click', () => setAiMode(button));
  });

  /* -------------------------------------------------------------- Trade journal */
  const STORAGE_KEY = 'yourjournal.trades.v1';

  let trades = loadTrades() || [];

  /* ---------- Account equity state ---------- */
  const ACCOUNT_KEY = 'yourjournal.account.v1';
  const OPEN_KEY = 'yourjournal.open-positions.v1';
  const SNAPSHOT_KEY = 'yourjournal.journal-data';
  const HAS_API = location.protocol === 'http:' || location.protocol === 'https:';

  let account = loadAccount();
  let openPositions = loadOpenPositions();
  const BROKER_KEY = 'yourjournal.brokerConnections';
  let brokerConnections = loadBrokerConnections();
  let connectedBroker = null;

  let currentFilter = 'all';
  let clearArmed = false;
  let clearTimer = null;

  function loadTrades() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return null;
      return parsed.filter((trade) => trade && Number.isFinite(Number(trade.entry)) && Number.isFinite(Number(trade.exit)));
    } catch (error) {
      return null;
    }
  }

  function saveTrades() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trades));
    } catch (error) {
      /* private browsing or storage disabled — the journal still works in memory */
    }
  }

  function loadAccount() {
    const fallback = { id: 'main', name: 'Main Account', broker: 'Demo Broker', startingBalance: 10000, currency: 'USD', defaultRiskPct: 1 };
    try {
      const raw = localStorage.getItem(ACCOUNT_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return { ...fallback, ...(parsed || {}) };
    } catch (error) {
      return fallback;
    }
  }

  function saveAccountLocal() {
    try {
      localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
    } catch (error) { /* ignore storage restrictions */ }
  }

  function loadOpenPositions() {
    try {
      const raw = localStorage.getItem(OPEN_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function saveOpenLocal() {
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify(openPositions));
    } catch (error) { /* ignore storage restrictions */ }
  }

  function loadBrokerConnections() {
    try {
      const raw = localStorage.getItem(BROKER_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (error) {
      return {};
    }
  }

  function saveBrokerConnections() {
    try {
      localStorage.setItem(BROKER_KEY, JSON.stringify(brokerConnections));
    } catch (error) { /* ignore storage restrictions */ }
  }

  function deriveConnectedBroker() {
    if (!currentUser) return null;
    const saved = brokerConnections[currentUser.email];
    return saved && saved.active !== false ? saved : null;
  }

  function applyBrokerGate() {
    const allowed = Boolean(currentUser && connectedBroker && connectedBroker.active !== false);
    document.querySelectorAll('[data-broker-only]').forEach((element) => {
      element.hidden = !allowed;
    });

    ['dashLocked', 'journalLocked'].forEach((id) => {
      const element = document.getElementById(id);
      if (element) element.hidden = allowed;
    });

    const badge = document.getElementById('dashBrokerBadge');
    if (badge) {
      badge.textContent = allowed
        ? `Connected: ${connectedBroker.broker} • Account #${connectedBroker.accountId} • Live Synced`
        : 'Not connected';
    }

    const connectForm = document.getElementById('brokerConnectForm');
    if (connectForm) connectForm.hidden = !(currentUser && !allowed);
    document.querySelectorAll('[data-connect-broker]').forEach((button) => {
      button.textContent = currentUser ? 'Connect Broker →' : 'Log In / Connect Broker →';
    });

    if (!allowed) {
      trades = [];
      openPositions = [];
      saveTrades();
      saveOpenLocal();
      saveSnapshot();
      renderAll();
    }
  }

  function realizedPnl() {
    return trades.reduce((total, trade) => total + tradePnl(trade), 0);
  }

  function unrealizedPnl() {
    return openPositions.reduce((total, position) => total + num(position.unrealizedPnl), 0);
  }

  function currentEquity() {
    return num(account.startingBalance) + realizedPnl();
  }

  function saveSnapshot() {
    try {
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify({
        account,
        activeAccountId: account.id,
        closedTradesHistory: trades,
        openPositions,
        currentAccountEquity: currentEquity(),
      }));
    } catch (error) { /* ignore storage restrictions */ }
  }

  async function api(path, options = {}) {
    if (!HAS_API) return null;
    try {
      const response = await fetch(path, {
        method: options.method || 'GET',
        headers: { 'Content-Type': 'application/json' },
        body: options.body ? JSON.stringify(options.body) : undefined,
      });
      if (!response.ok) return null;
      return await response.json();
    } catch (error) {
      return null;
    }
  }

  function recordClosedTrade(trade) {
    trades.push(trade);
    saveTrades();
    saveSnapshot();
    if (currentUser && connectedBroker) {
      api('/api/broker/live-sync', {
        method: 'POST',
        body: { email: currentUser.email, broker: connectedBroker.broker, accountId: connectedBroker.accountId, closedTrade: trade },
      }).then(syncBroker);
    }
    renderAll();
  }

  function syncTradesToServer() {
    if (!currentUser || !connectedBroker) return;
    api('/api/broker/live-sync', {
      method: 'POST',
      body: {
        email: currentUser.email,
        broker: connectedBroker.broker,
        accountId: connectedBroker.accountId,
        closedTrades: trades,
      },
    }).then(syncBroker);
  }

  function applyServerData(data) {
    if (!data) return;
    if (data.account) {
      account = { ...account, ...data.account };
      saveAccountLocal();
    }
    if (Array.isArray(data.closedTradesHistory)) {
      trades = data.closedTradesHistory;
      saveTrades();
    }
    if (Array.isArray(data.openPositions)) {
      openPositions = data.openPositions;
      saveOpenLocal();
    }
    saveSnapshot();
    renderAll();
  }

  function num(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function tradePnl(trade) {
    const move = num(trade.exit) - num(trade.entry);
    return (trade.side === 'short' ? -move : move) * num(trade.size);
  }

  function initialRiskOf(trade) {
    const stopLoss = num(trade.stopLoss);
    if (stopLoss > 0) {
      const stopRisk = Math.abs(num(trade.entry) - stopLoss) * num(trade.size);
      if (stopRisk > 0) return stopRisk;
    }
    const manual = num(trade.manualRisk);
    if (manual > 0) return manual;
    const pct = Math.max(0.1, num(account.defaultRiskPct, 1));
    return Math.max(0.01, (num(account.startingBalance) * pct) / 100);
  }

  function tradeR(trade) {
    const risk = initialRiskOf(trade);
    return risk > 0 ? tradePnl(trade) / risk : 0;
  }

  const money = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });

  function signedMoney(value) {
    return `${value >= 0 ? '+' : '-'}${money.format(Math.abs(value))}`;
  }

  function signedR(value) {
    return `${value >= 0 ? '+' : ''}${value.toFixed(2)}R`;
  }

  function formatDate(iso) {
    const parts = String(iso || '').split('-');
    if (parts.length !== 3) return String(iso || '—');
    const date = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
    if (Number.isNaN(date.getTime())) return String(iso);
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(date);
  }

  function todayLocal() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function getStats() {
    let net = 0;
    let wins = 0;
    let losses = 0;
    let grossProfit = 0;
    let grossLoss = 0;
    let rTotal = 0;
    let largestWin = 0;
    let largestLoss = 0;

    trades.forEach((trade) => {
      const pnl = tradePnl(trade);
      net += pnl;
      rTotal += tradeR(trade);
      if (pnl > 0) {
        wins += 1;
        grossProfit += pnl;
        largestWin = Math.max(largestWin, pnl);
      } else if (pnl < 0) {
        losses += 1;
        grossLoss += Math.abs(pnl);
        largestLoss = Math.min(largestLoss, pnl);
      }
    });

    const total = trades.length;
    return {
      net,
      wins,
      losses,
      total,
      count: total,
      winRate: total ? (wins / total) * 100 : 0,
      profitFactor: total === 0 ? 0 : grossLoss > 0 ? grossProfit / grossLoss : Infinity,
      avgR: total ? rTotal / total : 0,
      avgWin: wins ? grossProfit / wins : 0,
      avgLoss: losses ? grossLoss / losses : 0,
      largestWin,
      largestLoss,
      expectancy: total ? net / total : 0,
    };
  }

  function renderStats() {
    const stats = getStats();
    const values = {
      net: signedMoney(stats.net),
      win: `${stats.winRate.toFixed(1)}%`,
      pf: stats.profitFactor === Infinity ? '∞' : stats.profitFactor.toFixed(2),
      r: signedR(stats.avgR),
      count: String(stats.count),
    };

    document.querySelectorAll('[data-stat]').forEach((element) => {
      const key = element.dataset.stat;
      if (!(key in values)) return;
      element.textContent = values[key];
      if (key === 'net' || key === 'r') {
        element.classList.toggle('up', (key === 'net' ? stats.net : stats.avgR) >= 0);
        element.classList.toggle('down', (key === 'net' ? stats.net : stats.avgR) < 0);
      }
    });
  }

  function equityPath(points, width, height, padX, padY) {
    const min = Math.min(0, ...points);
    const max = Math.max(0, ...points);
    const range = max - min || 1;
    const x = (index) =>
      points.length === 1
        ? width / 2
        : padX + (index * (width - padX * 2)) / (points.length - 1);
    const y = (value) => height - padY - ((value - min) / range) * (height - padY * 2);

    const line = points
      .map((value, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)} ${y(value).toFixed(1)}`)
      .join(' ');
    const area = `${line} L${x(points.length - 1).toFixed(1)} ${height} L${x(0).toFixed(1)} ${height} Z`;

    return { line, area, x: x(points.length - 1), y: y(points[points.length - 1]) };
  }

  function renderEquity() {
    const ordered = [...trades].sort((a, b) => {
      const byDate = String(a.date).localeCompare(String(b.date));
      return byDate || num(a.created) - num(b.created);
    });

    let running = 0;
    const points = ordered.map((trade) => {
      running += tradePnl(trade);
      return running;
    });
    if (!points.length) points.push(0);

    const main = equityPath(points, 600, 180, 8, 16);
    const hero = equityPath(points, 420, 140, 6, 12);

    const setPath = (id, value) => {
      const element = document.getElementById(id);
      if (element) element.setAttribute('d', value);
    };
    setPath('equityLine', main.line);
    setPath('equityArea', main.area);
    setPath('heroEquityLine', hero.line);
    setPath('heroEquityArea', hero.area);

    const dot = document.getElementById('equityDot');
    if (dot) {
      dot.setAttribute('cx', main.x.toFixed(1));
      dot.setAttribute('cy', main.y.toFixed(1));
      dot.setAttribute('opacity', trades.length ? '1' : '0');
    }

    const final = document.getElementById('equityFinal');
    if (final) {
      final.textContent = signedMoney(running);
      final.classList.toggle('up', running >= 0);
      final.classList.toggle('down', running < 0);
    }
  }

  function sidePill(side) {
    const span = document.createElement('span');
    const isLong = side !== 'short';
    span.className = `side-pill ${isLong ? 'side-long' : 'side-short'}`;
    span.textContent = isLong ? 'Long' : 'Short';
    return span;
  }

  function renderTable() {
    const tbody = document.getElementById('tradeRows');
    if (!tbody) return;
    tbody.replaceChildren();

    const visible = trades
      .filter((trade) => {
        const pnl = tradePnl(trade);
        return currentFilter === 'all' || (currentFilter === 'wins' ? pnl > 0 : pnl < 0);
      })
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || num(b.created) - num(a.created));

    if (!visible.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 5;
      cell.className = 'empty-row';
      cell.textContent = trades.length
        ? 'No trades match this filter.'
        : 'No trades yet — add your first one with the form.';
      row.appendChild(cell);
      tbody.appendChild(row);
      return;
    }

    visible.forEach((trade) => {
      const pnl = tradePnl(trade);
      const r = tradeR(trade);
      const row = document.createElement('tr');

      const tradeCell = document.createElement('td');
      const wrapper = document.createElement('div');
      wrapper.className = 'trade-cell';
      const ticker = document.createElement('span');
      ticker.className = 'ticker';
      ticker.textContent = String(trade.symbol || '—').toUpperCase();
      wrapper.append(ticker, sidePill(trade.side));
      tradeCell.appendChild(wrapper);

      const dateCell = document.createElement('td');
      dateCell.className = 'date-cell';
      dateCell.textContent = formatDate(trade.date);

      const pnlCell = document.createElement('td');
      pnlCell.className = `num ${pnl >= 0 ? 'up' : 'down'}`;
      pnlCell.textContent = signedMoney(pnl);

      const rCell = document.createElement('td');
      rCell.className = `num ${r >= 0 ? 'up' : 'down'}`;
      rCell.textContent = signedR(r);

      const actionCell = document.createElement('td');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'delete-btn';
      remove.dataset.id = String(trade.id);
      remove.title = `Delete ${ticker.textContent} trade`;
      remove.setAttribute('aria-label', remove.title);
      remove.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 7h12M9 7V5h6v2m-8 0 1 12h8l1-12M10 11v5m4-5v5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      actionCell.appendChild(remove);

      row.append(tradeCell, dateCell, pnlCell, rCell, actionCell);
      tbody.appendChild(row);
    });
  }

  function renderHeroTrades() {
    const container = document.getElementById('heroTrades');
    if (!container) return;
    container.replaceChildren();

    const recent = [...trades]
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || num(b.created) - num(a.created))
      .slice(0, 3);

    if (!recent.length) {
      const empty = document.createElement('p');
      empty.className = 'dash-trade';
      empty.textContent = 'No trades logged yet.';
      container.appendChild(empty);
      return;
    }

    recent.forEach((trade) => {
      const pnl = tradePnl(trade);
      const row = document.createElement('div');
      row.className = 'dash-trade';

      const ticker = document.createElement('span');
      ticker.className = 'ticker';
      ticker.textContent = String(trade.symbol || '—').toUpperCase();

      const side = document.createElement('span');
      side.className = 'side-tag';
      side.textContent = trade.side === 'short' ? 'Short' : 'Long';

      const result = document.createElement('span');
      result.className = `pnl ${pnl >= 0 ? 'up' : 'down'}`;
      result.textContent = signedMoney(pnl);

      row.append(ticker, side, result);
      container.appendChild(row);
    });
  }

  function renderAll() {
    renderStats();
    renderEquity();
    renderTable();
    renderHeroTrades();
    renderOpenPositions();
    renderEquityDashboard();
    renderDashboard();
    saveSnapshot();
  }

  /* ---------- Add / delete / filter / clear ---------- */
  const form = document.getElementById('tradeForm');
  const formNote = document.getElementById('formNote');

  const fields = {
    date: document.getElementById('tradeDate'),
    symbol: document.getElementById('symbol'),
    entry: document.getElementById('entry'),
    exit: document.getElementById('exit'),
    size: document.getElementById('size'),
    risk: document.getElementById('risk'),
  };

  const rules = {
    date: (value) => (value ? '' : 'Pick a trade date.'),
    symbol: (value) => {
      const cleaned = value.trim().toUpperCase();
      if (!cleaned) return 'Add a symbol.';
      if (!/^[A-Z0-9.\-]{1,10}$/.test(cleaned)) return 'Use 1–10 letters or numbers.';
      return '';
    },
    entry: (value) => (Number(value) > 0 ? '' : 'Entry must be above 0.'),
    exit: (value) => (Number(value) > 0 ? '' : 'Exit must be above 0.'),
    size: (value) => (Number(value) > 0 ? '' : 'Size must be above 0.'),
    risk: (value) => (Number(value) > 0 ? '' : 'Risk must be above 0.'),
  };

  function setFieldState(field, name, message) {
    const wrapper = field.closest('.field');
    const errorId = field.getAttribute('aria-describedby');
    const error = errorId ? document.getElementById(errorId) : null;
    const invalid = Boolean(message);

    field.setAttribute('aria-invalid', String(invalid));
    if (wrapper) wrapper.classList.toggle('has-error', invalid);
    if (error) error.textContent = message;
    return !invalid;
  }

  function validateField(name) {
    const field = fields[name];
    if (!field) return true;
    return setFieldState(field, name, rules[name](field.value));
  }

  function clearNote() {
    if (!formNote) return;
    formNote.textContent = '';
    formNote.classList.remove('is-error', 'is-success');
  }

  function note(message, type) {
    if (!formNote) return;
    formNote.textContent = message;
    formNote.classList.add(type);
  }

  Object.entries(fields).forEach(([name, field]) => {
    if (!field) return;

    if (name === 'date') field.value = todayLocal();

    field.addEventListener('blur', () => {
      if (field.value.trim()) validateField(name);
    });

    field.addEventListener('input', () => {
      if (name === 'symbol') field.value = field.value.toUpperCase();
      if (field.getAttribute('aria-invalid') === 'true') validateField(name);
    });
  });

  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      clearNote();

      let firstInvalid = null;
      const valid = Object.keys(fields).every((name) => {
        const ok = validateField(name);
        if (!ok && !firstInvalid) firstInvalid = fields[name];
        return ok;
      });

      if (!valid) {
        note('Check the highlighted fields.', 'is-error');
        firstInvalid?.focus();
        return;
      }

      const trade = {
        id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        created: Date.now(),
        date: fields.date.value,
        symbol: fields.symbol.value.trim().toUpperCase(),
        side: document.getElementById('side').value,
        entry: Number(fields.entry.value),
        exit: Number(fields.exit.value),
        size: Number(fields.size.value),
        risk: Number(fields.risk.value),
      };

      recordClosedTrade(trade);
      saveSnapshot();

      form.reset();
      fields.date.value = todayLocal();
      Object.entries(fields).forEach(([name, field]) => setFieldState(field, name, ''));
      note('Trade logged. Your numbers are up to date.', 'is-success');
    });
  }

  const tbody = document.getElementById('tradeRows');
  tbody?.addEventListener('click', (event) => {
    const button = event.target.closest('.delete-btn');
    if (!button) return;
    trades = trades.filter((trade) => String(trade.id) !== button.dataset.id);
    saveTrades();
    renderAll();
    syncTradesToServer();
    clearNote();
    note('Trade removed.', 'is-success');
  });

  document.querySelectorAll('.filter-btn').forEach((button) => {
    button.addEventListener('click', () => {
      currentFilter = button.dataset.filter;
      document.querySelectorAll('.filter-btn').forEach((item) => {
        item.classList.toggle('is-active', item === button);
      });
      renderTable();
    });
  });

  const clearBtn = document.getElementById('clearAll');

  function disarmClear() {
    clearArmed = false;
    window.clearTimeout(clearTimer);
    if (clearBtn) {
      clearBtn.textContent = 'Clear all';
      clearBtn.classList.remove('is-confirming');
    }
  }

  clearBtn?.addEventListener('click', () => {
    if (!clearArmed) {
      clearArmed = true;
      clearBtn.textContent = 'Click again to clear';
      clearBtn.classList.add('is-confirming');
      clearTimer = window.setTimeout(disarmClear, 3500);
      return;
    }

    trades = [];
    saveTrades();
    currentFilter = 'all';
    document.querySelectorAll('.filter-btn').forEach((item) => {
      item.classList.toggle('is-active', item.dataset.filter === 'all');
    });
    disarmClear();
    renderAll();
    syncTradesToServer();
    clearNote();
    note('Journal cleared — ready for a fresh start.', 'is-success');
  });

  renderAll();

  /* ------------------------------------------- Auth & member dashboard */
  const USER_KEY = 'yourjournal.user';
  const ACCOUNTS_KEY = 'yourjournal.accounts';
  const AUTH_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const authOverlay = document.getElementById('authOverlay');
  const dashboardOverlay = document.getElementById('dashboardOverlay');
  const guestActions = document.getElementById('guestActions');
  const userActions = document.getElementById('userActions');
  const authNote = document.getElementById('authNote');
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');
  const authTabs = [...document.querySelectorAll('.auth-tab')];
  const authForms = [...document.querySelectorAll('.auth-form')];

  let currentUser = null;
  let authCloseTimer = null;
  let dashCloseTimer = null;
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.email) currentUser = parsed;
    }
  } catch (error) { /* ignore storage restrictions */ }

  function authMessage(message, type) {
    if (!authNote) return;
    authNote.textContent = message;
    authNote.classList.remove('is-success', 'is-error');
    if (type) authNote.classList.add(type);
  }

  function setAuthFieldState(id, message) {
    const field = document.getElementById(id);
    if (!field) return !message;
    const wrapper = field.closest('.field');
    const error = document.getElementById(`${id}Error`);
    const invalid = Boolean(message);
    field.setAttribute('aria-invalid', String(invalid));
    if (wrapper) wrapper.classList.toggle('has-error', invalid);
    if (error) error.textContent = message;
    return !invalid;
  }

  function clearAuthForm(form) {
    form.querySelectorAll('.field').forEach((wrapper) => {
      wrapper.classList.remove('has-error');
      const input = wrapper.querySelector('input, select');
      const error = wrapper.querySelector('.field-error');
      if (input) input.removeAttribute('aria-invalid');
      if (error) error.textContent = '';
    });
  }

  function updateAuthUi() {
    if (!guestActions || !userActions) return;
    guestActions.hidden = Boolean(currentUser);
    userActions.hidden = !currentUser;
    if (!currentUser) {
      connectedBroker = null;
      applyBrokerGate();
      return;
    }

    const initial = (currentUser.name || 'U').trim().charAt(0).toUpperCase() || 'U';
    const setText = (id, value) => {
      const element = document.getElementById(id);
      if (element) element.textContent = value;
    };
    setText('userName', currentUser.name);
    setText('userAvatar', initial);
    setText('dashUserName', currentUser.name);
    setText('dashAvatar', initial);

    connectedBroker = deriveConnectedBroker();
    applyBrokerGate();
    if (connectedBroker) syncBroker();
  }

  function saveCurrentUser(user) {
    currentUser = user;
    try {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch (error) { /* ignore storage restrictions */ }
    updateAuthUi();
  }

  function loadAccounts() {
    try {
      const raw = localStorage.getItem(ACCOUNTS_KEY);
      const data = raw ? JSON.parse(raw) : null;
      return data && typeof data === 'object' ? data : {};
    } catch (error) {
      return {};
    }
  }

  function rememberAccount(profile) {
    const accounts = loadAccounts();
    accounts[profile.email.toLowerCase()] = profile;
    try {
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    } catch (error) { /* ignore storage restrictions */ }
  }

  function setAuthTab(mode, focus) {
    authTabs.forEach((tab) => {
      const active = tab.dataset.authTab === mode;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    authForms.forEach((form) => {
      form.hidden = form.dataset.authForm !== mode;
      clearAuthForm(form);
    });
    authMessage('');
    if (focus) {
      const form = mode === 'login' ? loginForm : registerForm;
      form?.querySelector('input')?.focus();
    }
  }

  function openAuth(mode) {
    if (!authOverlay) return;
    window.clearTimeout(authCloseTimer);
    setAuthTab(mode, false);
    authOverlay.hidden = false;
    window.requestAnimationFrame(() => authOverlay.classList.add('is-open'));
    window.setTimeout(() => {
      const form = mode === 'login' ? loginForm : registerForm;
      form?.querySelector('input')?.focus();
    }, 80);
  }

  function closeAuth() {
    if (!authOverlay || authOverlay.hidden) return;
    authOverlay.classList.remove('is-open');
    authCloseTimer = window.setTimeout(() => { authOverlay.hidden = true; }, 180);
  }

  function openDashboard() {
    if (!currentUser || !dashboardOverlay) return;
    window.clearTimeout(dashCloseTimer);
    renderDashboard();
    dashboardOverlay.hidden = false;
    window.requestAnimationFrame(() => dashboardOverlay.classList.add('is-open'));
  }

  function closeDashboard() {
    if (!dashboardOverlay || dashboardOverlay.hidden) return;
    dashboardOverlay.classList.remove('is-open');
    dashCloseTimer = window.setTimeout(() => { dashboardOverlay.hidden = true; }, 180);
  }

  document.querySelectorAll('[data-auth]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      openAuth(button.dataset.auth === 'login' ? 'login' : 'register');
    });
  });

  authTabs.forEach((tab) => {
    tab.addEventListener('click', () => setAuthTab(tab.dataset.authTab, true));
  });

  document.getElementById('authClose')?.addEventListener('click', closeAuth);
  document.getElementById('forgotPassword')?.addEventListener('click', () => {
    authMessage('Demo mode: use any 6+ character password to log in.', 'is-success');
  });

  loginForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    clearAuthForm(loginForm);
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;

    let valid = true;
    if (!AUTH_EMAIL_RE.test(email)) valid = setAuthFieldState('loginEmail', 'Enter a valid email address.') && valid;
    if (password.length < 6) valid = setAuthFieldState('loginPassword', 'Password must be at least 6 characters.') && valid;
    if (!valid) {
      authMessage('Check the highlighted fields.', 'is-error');
      return;
    }

    const account = loadAccounts()[email.toLowerCase()];
    saveCurrentUser({
      name: account?.name || currentUser?.name || email.split('@')[0],
      email,
      market: account?.market || currentUser?.market || 'Stocks',
    });
    closeAuth();
    openDashboard();
  });

  registerForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    clearAuthForm(registerForm);
    const name = document.getElementById('registerName').value.trim();
    const email = document.getElementById('registerEmail').value.trim();
    const market = document.getElementById('registerMarket').value;
    const password = document.getElementById('registerPassword').value;

    let valid = true;
    if (name.length < 2) valid = setAuthFieldState('registerName', 'Enter your full name.') && valid;
    if (!AUTH_EMAIL_RE.test(email)) valid = setAuthFieldState('registerEmail', 'Enter a valid email address.') && valid;
    if (!market) valid = setAuthFieldState('registerMarket', 'Choose your primary market.') && valid;
    if (password.length < 6) valid = setAuthFieldState('registerPassword', 'Use at least 6 characters.') && valid;
    if (!valid) {
      authMessage('Check the highlighted fields.', 'is-error');
      return;
    }

    rememberAccount({ name, email, market });
    saveCurrentUser({ name, email, market });
    closeAuth();
    authMessage(`Account created for ${name}.`, 'is-success');
    openDashboard();
  });

  document.getElementById('googleBtn')?.addEventListener('click', () => {
    const googleUser = { name: 'Google User', email: 'google.user@yourjournal.app', market: 'Stocks' };
    rememberAccount(googleUser);
    saveCurrentUser(googleUser);
    closeAuth();
    authMessage('Signed in with Google.', 'is-success');
    openDashboard();
  });

  document.getElementById('openAppBtn')?.addEventListener('click', openDashboard);
  document.getElementById('dashboardClose')?.addEventListener('click', closeDashboard);
  document.getElementById('logoutBtn')?.addEventListener('click', () => {
    currentUser = null;
    try {
      localStorage.removeItem(USER_KEY);
    } catch (error) { /* ignore storage restrictions */ }
    updateAuthUi();
    closeDashboard();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (dashboardOverlay && !dashboardOverlay.hidden) closeDashboard();
    else if (authOverlay && !authOverlay.hidden) closeAuth();
  });

  /* ------------------------------------------------ Dashboard trade entry */
  const dashForm = document.getElementById('dashTradeForm');
  const dashNote = document.getElementById('dashNote');

  function setDashFieldState(id, message) {
    const field = document.getElementById(id);
    if (!field) return !message;
    const wrapper = field.closest('.field');
    const error = document.getElementById(`${id}Error`);
    const invalid = Boolean(message);
    field.setAttribute('aria-invalid', String(invalid));
    if (wrapper) wrapper.classList.toggle('has-error', invalid);
    if (error) error.textContent = message;
    return !invalid;
  }

  function clearDashErrors() {
    ['dashSymbol', 'dashEntry', 'dashExit', 'dashSize'].forEach((id) => setDashFieldState(id, ''));
    if (dashNote) {
      dashNote.textContent = '';
      dashNote.classList.remove('is-success', 'is-error');
    }
  }

  function renderDashboard() {
    if (!document.getElementById('dashRows')) return;

    const stats = getStats();
    const setStat = (id, value, trend) => {
      const element = document.getElementById(id);
      if (!element) return;
      element.textContent = value;
      if (trend !== undefined) {
        element.classList.toggle('up', trend);
        element.classList.toggle('down', !trend);
      }
    };
    setStat('dashNet', signedMoney(stats.net), stats.net >= 0);
    setStat('dashWin', `${stats.winRate.toFixed(1)}%`);
    setStat('dashAvgR', `${stats.avgR >= 0 ? '+' : ''}${stats.avgR.toFixed(2)}R`, stats.avgR >= 0);
    setStat('dashPf', stats.total === 0 ? '0.00' : stats.profitFactor === Infinity ? '∞' : stats.profitFactor.toFixed(2));
    setStat('dashCount', String(stats.total));

    const setMetric = (id, value, trend) => {
      const element = document.getElementById(id);
      if (!element) return;
      element.textContent = value;
      if (trend !== undefined) {
        element.classList.toggle('up', trend);
        element.classList.toggle('down', !trend);
      }
    };
    setMetric('dashAvgWin', stats.wins ? money.format(stats.avgWin) : '—', true);
    setMetric('dashAvgLoss', stats.losses ? `-${money.format(stats.avgLoss)}` : '—', false);
    setMetric('dashLargestWin', stats.largestWin ? signedMoney(stats.largestWin) : '—', true);
    setMetric('dashLargestLoss', stats.largestLoss ? signedMoney(stats.largestLoss) : '—', false);
    setMetric('dashExpectancy', stats.total ? signedMoney(stats.expectancy) : '—', stats.expectancy >= 0);

    const logCount = document.getElementById('dashLogCount');
    if (logCount) logCount.textContent = `${stats.total} ${stats.total === 1 ? 'trade' : 'trades'}`;

    const tbody = document.getElementById('dashRows');
    tbody.replaceChildren();

    const ordered = [...trades].sort((a, b) => String(b.date).localeCompare(String(a.date)) || num(b.created) - num(a.created));
    if (!ordered.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 7;
      cell.className = 'empty-row';
      cell.textContent = 'No trades yet — log your first one in the form.';
      row.appendChild(cell);
      tbody.appendChild(row);
      return;
    }

    ordered.forEach((trade) => {
      const pnl = tradePnl(trade);
      const r = tradeR(trade);
      const row = document.createElement('tr');

      const tradeCell = document.createElement('td');
      const wrapper = document.createElement('div');
      wrapper.className = 'trade-cell';
      const ticker = document.createElement('span');
      ticker.className = 'ticker';
      ticker.textContent = String(trade.symbol || '—').toUpperCase();
      wrapper.append(ticker, sidePill(trade.side));
      tradeCell.appendChild(wrapper);

      const setupCell = document.createElement('td');
      setupCell.className = 'date-cell';
      setupCell.textContent = trade.setup || '—';

      const dateCell = document.createElement('td');
      dateCell.className = 'date-cell';
      dateCell.textContent = formatDate(trade.date);

      const riskCell = document.createElement('td');
      const riskButton = document.createElement('button');
      riskButton.type = 'button';
      riskButton.className = 'risk-cell';
      riskButton.dataset.riskFor = String(trade.id);
      riskButton.title = 'Click to override stop loss or risk';
      const stopLoss = num(trade.stopLoss);
      const manualRisk = num(trade.manualRisk);
      riskButton.textContent = stopLoss > 0
        ? `SL ${stopLoss.toFixed(2)} · ${money.format(initialRiskOf(trade))}`
        : manualRisk > 0
          ? `Risk ${money.format(manualRisk)}`
          : `Default ${Math.max(0.1, num(account.defaultRiskPct, 1))}% · ${money.format(initialRiskOf(trade))}`;
      riskCell.appendChild(riskButton);

      const pnlCell = document.createElement('td');
      pnlCell.className = `num ${pnl >= 0 ? 'up' : 'down'}`;
      pnlCell.textContent = signedMoney(pnl);

      const rCell = document.createElement('td');
      rCell.className = `num ${r >= 0 ? 'up' : 'down'}`;
      rCell.textContent = signedR(r);

      const actionCell = document.createElement('td');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'delete-btn';
      remove.dataset.dashId = String(trade.id);
      remove.title = `Delete ${ticker.textContent} trade`;
      remove.setAttribute('aria-label', remove.title);
      remove.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 7h12M9 7V5h6v2m-8 0 1 12h8l1-12M10 11v5m4-5v5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      actionCell.appendChild(remove);

      row.append(tradeCell, setupCell, dateCell, riskCell, pnlCell, rCell, actionCell);
      tbody.appendChild(row);
    });
  }

  /* ------------------------------------------------ Account equity & curve */
  function equityPoints(list, start) {
    const ordered = [...list].sort((a, b) => String(a.date).localeCompare(String(b.date)) || num(a.created) - num(b.created));
    const points = [start];
    let running = start;
    ordered.forEach((trade) => {
      running += tradePnl(trade);
      points.push(running);
    });
    return points;
  }

  function renderOpenPositions() {
    const tbody = document.getElementById('openPositionsRows');
    if (!tbody) return;
    tbody.replaceChildren();
    const count = document.getElementById('openPositionsCount');
    if (count) count.textContent = `${openPositions.length} open`;

    if (!openPositions.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 6;
      cell.className = 'empty-row';
      cell.textContent = 'No running positions right now.';
      row.appendChild(cell);
      tbody.appendChild(row);
      return;
    }

    openPositions.forEach((position) => {
      const row = document.createElement('tr');
      const values = [
        String(position.symbol || '—').toUpperCase(),
        position.side === 'short' ? 'Short' : 'Long',
        String(num(position.size)),
        num(position.entry).toFixed(2),
        num(position.currentPrice).toFixed(2),
      ];
      values.forEach((text) => {
        const cell = document.createElement('td');
        cell.textContent = text;
        row.appendChild(cell);
      });
      const pnlCell = document.createElement('td');
      pnlCell.className = `num ${num(position.unrealizedPnl) >= 0 ? 'up' : 'down'}`;
      pnlCell.textContent = signedMoney(num(position.unrealizedPnl));
      row.appendChild(pnlCell);
      tbody.appendChild(row);
    });
  }

  function renderEquityDashboard() {
    const balance = num(account.startingBalance);
    const realized = realizedPnl();
    const unrealized = unrealizedPnl();
    const equity = balance + realized;
    const growth = balance > 0 ? ((equity - balance) / balance) * 100 : 0;

    const setText = (id, value) => {
      const element = document.getElementById(id);
      if (element) element.textContent = value;
    };
    setText('dashStartingBalance', money.format(balance));
    setText('dashBrokerName', `${account.name} · ${account.broker}`);
    setText('dashEquity', money.format(equity));
    setText('dashEquityBreakdown', `Realized ${signedMoney(realized)} · Open unrealized ${signedMoney(unrealized)}`);
    setText('dashCurveValue', money.format(equity));
    const riskInput = document.getElementById('dashDefaultRisk');
    if (riskInput && document.activeElement !== riskInput) {
      riskInput.value = String(Math.max(0.1, num(account.defaultRiskPct, 1)));
    }

    const points = equityPoints(trades, balance);
    const badge = document.getElementById('dashEquityBadge');
    if (badge) {
      const peak = Math.max(...points);
      const drawdown = peak > 0 ? ((equity - peak) / peak) * 100 : 0;
      const isDown = drawdown < -0.05;
      badge.textContent = isDown
        ? `${drawdown.toFixed(1)}% drawdown`
        : `${growth >= 0 ? '+' : ''}${growth.toFixed(1)}% growth`;
      badge.classList.toggle('is-down', isDown || growth < 0);
    }

    const width = 600;
    const height = 200;
    const padX = 8;
    const padY = 16;
    const min = Math.min(...points) - Math.max(1, Math.abs(equity) * 0.02);
    const max = Math.max(...points) + Math.max(1, Math.abs(equity) * 0.02);
    const range = max - min || 1;
    const x = (index) => (points.length === 1 ? width / 2 : padX + (index * (width - padX * 2)) / (points.length - 1));
    const y = (value) => height - padY - ((value - min) / range) * (height - padY * 2);

    let line = `M${x(0).toFixed(1)} ${y(points[0]).toFixed(1)}`;
    for (let index = 1; index < points.length; index += 1) {
      line += ` H${x(index).toFixed(1)} V${y(points[index]).toFixed(1)}`;
    }
    line += ` H${x(points.length - 1).toFixed(1)}`;
    const area = `${line} L${x(points.length - 1).toFixed(1)} ${height} L${x(0).toFixed(1)} ${height} Z`;

    const lineEl = document.getElementById('dashCurveLine');
    const areaEl = document.getElementById('dashCurveArea');
    const dot = document.getElementById('dashCurveDot');
    if (lineEl) lineEl.setAttribute('d', line);
    if (areaEl) areaEl.setAttribute('d', area);
    if (dot) {
      dot.setAttribute('cx', x(points.length - 1).toFixed(1));
      dot.setAttribute('cy', y(points[points.length - 1]).toFixed(1));
    }
    setText('dashCurveTrades', `${trades.length} closed trade${trades.length === 1 ? '' : 's'}`);
  }

  function saveEditedBalance() {
    const editor = document.getElementById('balanceEdit');
    const input = document.getElementById('balanceInput');
    if (!editor || !input) return;
    const value = num(input.value);
    if (value <= 0) {
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    account.startingBalance = value;
    saveAccountLocal();
    saveSnapshot();
    api('/api/account', { method: 'POST', body: { startingBalance: value, name: account.name, broker: account.broker } }).then(applyServerData);
    editor.hidden = true;
    input.removeAttribute('aria-invalid');
    renderEquityDashboard();
  }

  document.getElementById('editBalance')?.addEventListener('click', () => {
    const editor = document.getElementById('balanceEdit');
    const input = document.getElementById('balanceInput');
    if (!editor || !input) return;
    editor.hidden = false;
    input.value = String(account.startingBalance);
    input.focus();
    input.select();
  });
  document.getElementById('saveBalance')?.addEventListener('click', saveEditedBalance);
  document.getElementById('balanceInput')?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') saveEditedBalance();
    if (event.key === 'Escape') {
      const editor = document.getElementById('balanceEdit');
      if (editor) editor.hidden = true;
    }
  });

  document.getElementById('dashDefaultRisk')?.addEventListener('change', (event) => {
    const value = num(event.target.value);
    account.defaultRiskPct = Math.min(100, Math.max(0.1, value > 0 ? value : 1));
    event.target.value = String(account.defaultRiskPct);
    saveAccountLocal();
    saveSnapshot();
    api('/api/account', {
      method: 'POST',
      body: { startingBalance: account.startingBalance, name: account.name, broker: account.broker, defaultRiskPct: account.defaultRiskPct },
    }).then(applyServerData);
    renderAll();
  });

  async function syncBroker() {
    if (!currentUser || !connectedBroker) {
      applyBrokerGate();
      return;
    }
    const data = await api(`/api/broker/live-sync?email=${encodeURIComponent(currentUser.email)}`);
    if (!data) return;

    if (data.connected && data.connection) {
      connectedBroker = data.connection;
      brokerConnections[currentUser.email] = data.connection;
      saveBrokerConnections();
      trades = Array.isArray(data.closedTradesHistory) ? data.closedTradesHistory : [];
      openPositions = Array.isArray(data.openPositions) ? data.openPositions : [];
    } else {
      connectedBroker = null;
      delete brokerConnections[currentUser.email];
      saveBrokerConnections();
      trades = [];
      openPositions = [];
    }
    saveTrades();
    saveOpenLocal();
    saveSnapshot();
    applyBrokerGate();
    renderAll();
  }

  function connectBroker(broker, accountId) {
    if (!currentUser) return;
    const connection = { broker: String(broker), accountId: String(accountId), active: true };
    connectedBroker = connection;
    brokerConnections[currentUser.email] = connection;
    saveBrokerConnections();
    applyBrokerGate();
    api('/api/broker/live-sync', {
      method: 'POST',
      body: { email: currentUser.email, ...connection },
    }).then(syncBroker);
  }

  function disconnectBroker() {
    if (!currentUser) return;
    const connection = { ...connectedBroker, active: false };
    api('/api/broker/live-sync', {
      method: 'POST',
      body: { email: currentUser.email, broker: connection.broker, accountId: connection.accountId, active: false },
    });
    connectedBroker = null;
    delete brokerConnections[currentUser.email];
    saveBrokerConnections();
    trades = [];
    openPositions = [];
    saveTrades();
    saveOpenLocal();
    applyBrokerGate();
    renderAll();
  }

  document.querySelectorAll('[data-connect-broker]').forEach((button) => {
    button.addEventListener('click', () => {
      if (!currentUser) {
        openAuth('login');
        return;
      }
      const form = document.getElementById('brokerConnectForm');
      if (form) {
        form.hidden = false;
        document.getElementById('brokerName')?.focus();
      }
    });
  });

  document.getElementById('brokerConnectForm')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const broker = document.getElementById('brokerName').value.trim();
    const accountId = document.getElementById('brokerAccountId').value.trim();
    const note = document.getElementById('connectNote');
    if (!broker || !accountId) {
      if (note) {
        note.textContent = 'Enter both a broker name and account ID.';
        note.classList.add('is-error');
      }
      return;
    }
    connectBroker(broker, accountId);
    if (note) {
      note.textContent = `Connecting to ${broker} · Account #${accountId}…`;
      note.classList.remove('is-error');
      note.classList.add('is-success');
    }
  });

  document.getElementById('disconnectBroker')?.addEventListener('click', disconnectBroker);

  async function hydrateFromServer() {
    if (!HAS_API) return;
    const data = await api('/api/journal');
    if (data?.account) {
      account = { ...account, ...data.account };
      saveAccountLocal();
    }
    if (currentUser && connectedBroker) await syncBroker();
    else applyBrokerGate();
    renderEquityDashboard();
  }

  dashForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    clearDashErrors();

    const value = (id) => document.getElementById(id).value;
    const symbol = value('dashSymbol').trim().toUpperCase();
    const entry = Number(value('dashEntry'));
    const exit = Number(value('dashExit'));
    const size = Number(value('dashSize'));
    const riskValue = Number(value('dashRisk'));

    let valid = true;
    if (!symbol) valid = setDashFieldState('dashSymbol', 'Add a symbol.') && valid;
    if (!(entry > 0)) valid = setDashFieldState('dashEntry', 'Entry must be above 0.') && valid;
    if (!(exit > 0)) valid = setDashFieldState('dashExit', 'Exit must be above 0.') && valid;
    if (!(size > 0)) valid = setDashFieldState('dashSize', 'Size must be above 0.') && valid;
    if (!valid) {
      if (dashNote) {
        dashNote.textContent = 'Check the highlighted fields.';
        dashNote.classList.add('is-error');
      }
      return;
    }

    const trade = {
      id: `d-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      created: Date.now(),
      date: todayLocal(),
      symbol,
      side: value('dashSide'),
      setup: value('dashSetup').trim(),
      entry,
      exit,
      size,
      risk: riskValue > 0 ? riskValue : 0,
      stopLoss: Number(value('dashStopLoss')) > 0 ? Number(value('dashStopLoss')) : 0,
      manualRisk: riskValue > 0 ? riskValue : 0,
    };

    recordClosedTrade(trade);
    dashForm.reset();

    if (dashNote) {
      dashNote.textContent = `${symbol} trade logged — dashboard updated.`;
      dashNote.classList.add('is-success');
    }
    document.getElementById('dashSymbol')?.focus();
  });

  function editRiskCell(button) {
    const trade = trades.find((item) => String(item.id) === button.dataset.riskFor);
    if (!trade) return;

    const input = document.createElement('input');
    input.type = 'number';
    input.step = 'any';
    input.value = num(trade.stopLoss) > 0
      ? String(num(trade.stopLoss))
      : String(Math.round(initialRiskOf(trade)));
    button.replaceChildren(input);
    input.focus();
    input.select();

    let finished = false;
    const finish = (save) => {
      if (finished) return;
      finished = true;
      if (!save) {
        renderDashboard();
        return;
      }
      const value = num(input.value);
      if (value > 0) {
        const isStopLoss = trade.side === 'short' ? value > num(trade.entry) : value < num(trade.entry);
        if (isStopLoss) {
          trade.stopLoss = value;
          trade.manualRisk = 0;
        } else {
          trade.manualRisk = value;
          trade.stopLoss = 0;
        }
        saveTrades();
        saveSnapshot();
        api('/api/trades/replace', { method: 'POST', body: { closedTradesHistory: trades } }).then(applyServerData);
      }
      renderAll();
    };

    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') finish(true);
      if (event.key === 'Escape') finish(false);
    });
    input.addEventListener('blur', () => finish(true));
  }

  document.getElementById('dashRows')?.addEventListener('click', (event) => {
    const risk = event.target.closest('.risk-cell');
    if (risk) {
      editRiskCell(risk);
      return;
    }
    const button = event.target.closest('.delete-btn');
    if (!button) return;
    trades = trades.filter((trade) => String(trade.id) !== button.dataset.dashId);
    saveTrades();
    renderAll();
    syncTradesToServer();
  });

  updateAuthUi();
  renderEquityDashboard();
  if (HAS_API) {
    hydrateFromServer();
    window.setInterval(hydrateFromServer, 5000);
  }

  /* ------------------------------------------- 3D candlestick background */
  function initCandleBackground() {
    const canvas = document.getElementById('bg-3d-candles');
    if (!canvas || typeof window.THREE === 'undefined') {
      if (canvas) canvas.style.display = 'none';
      return;
    }

    try {
      const THREE = window.THREE;
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
      camera.position.set(0, 1.2, 16);

      const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      renderer.setClearColor(0x080C16, 1);

      // Soft ambient + holographic accent lights
      scene.add(new THREE.AmbientLight(0xffffff, 0.35));

      const accentLight1 = new THREE.PointLight(0x38BDF8, 1.1, 50);
      accentLight1.position.set(-6, 4, 7);
      scene.add(accentLight1);

      const accentLight2 = new THREE.PointLight(0x2563EB, 0.9, 50);
      accentLight2.position.set(6, -3, 5);
      scene.add(accentLight2);

      // ----- Candlestick geometry & materials -----
      const bodyGeometry = new THREE.BoxGeometry(0.38, 0.9, 0.22);
      const wickGeometry = new THREE.CylinderGeometry(0.018, 0.018, 1.1, 8);
      const dustCount = 80;
      const candleCount = 40;

      // Candle materials - glassmorphic icy-blue / sapphire / frosted-white
      const baseColors = [0x38BDF8, 0x2563EB, 0xE0F2FE];
      const candleMaterials = [];

      for (let i = 0; i < candleCount; i++) {
        const mat = new THREE.MeshStandardMaterial({
          color: baseColors[i % 3],
          emissive: 0x38BDF8,
          emissiveIntensity: 0.4,
          transparent: true,
          opacity: 0.45 + (i % 2) * 0.2, // 0.45 or 0.65
          roughness: 0.3,
          metalness: 0.05,
          depthWrite: false,
        });
        candleMaterials.push(mat);
      }

      // ----- Candlestick groups -----
      const candles = [];
      const candlesEdges = []; // for edge outlines
      const trendLines = [];
      const dustParticles = [];

      // --- Candlesticks ---
      for (let index = 0; index < candleCount; index += 1) {
        const t = index / (candleCount - 1);
        const isBullish = index % 3 !== 2; // cycle through colors
        const colorIdx = isBullish ? (index % 2) : 2; // alternating + sapphire
        const mat = candleMaterials[index];

        const candle = new THREE.Group();
        const bodyHeight = 0.5 + Math.abs(Math.sin(index * 1.3)) * 2.0;
        const body = new THREE.Mesh(bodyGeometry, mat);
        body.scale.y = bodyHeight;
        candle.add(body);

        // Edge outline geometry + material
        const edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, opacity: 0.8, transparent: true });
        const edgeGeo = new THREE.EdgesGeometry(bodyGeometry);
        const edges = new THREE.Mesh(edgeGeo, edgeMat);
        edges.scale.set(bodyHeight, 1, 1); // scale edges to match body
        candle.add(edges);

        // Long razor-thin luminous white wicks
        const wick = new THREE.Mesh(wickGeometry, mat);
        wick.scale.y = bodyHeight + 1.2;
        wick.position.y = 0.05; // sit on top of body
        candle.add(wick);

        // Small glowing light flare at the tip (sprite-like billboard)
        const flareGeo = new THREE.SphereGeometry(0.04, 6, 6);
        const flareMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 });
        const flare = new THREE.Mesh(flareGeo, flareMat);
        flare.position.y = (bodyHeight / 2) + 0.45;
        candle.add(flare);

        // Position in diagonal wave
        candle.position.set(
          (t - 0.5) * 24,
          Math.sin(t * Math.PI * 2.5) * 1.2 + (t - 0.5) * 2.0,
          Math.sin(t * Math.PI * 1.8) * 2.2
        );

        // Subtle initial rotation
        candle.rotation.z = (isBullish ? 1 : -1) * 0.04;

        scene.add(candle);
        candles.push({ group: candle, baseY: candle.position.y, phase: index, isBullish });

        // Add to edges tracking
        candlesEdges.push({ group: candle, phase: index });
      }

      // --- Dotted trendlines (2 smooth undulating curves) ---
      const trendinePointCount = 50;
      const lineMat = new THREE.LineDashedMaterial({
        color: 0x7DD3FC,
        opacity: 0.45,
        dashSize: 0.3,
        gapSize: 0.8,
        transparent: true,
      });

      // Trendline 1: passing through upper half
      const tl1Points = [];
      for (let i = 0; i <= trendinePointCount; i++) {
        const u = i / trendinePointCount;
        tl1Points.push(new THREE.Vector3(
          (u - 0.5) * 20,
          Math.sin(u * Math.PI * 2) * 0.8 + u * 1.5,
          Math.sin(u * Math.PI) * 1.2
        ));
      }
      const tl1Geo = new THREE.BufferGeometry().setFromPoints(tl1Points);
      const tl1 = new THREE.Line(tl1Geo, lineMat);
      tl1.computeLineDistances();
      scene.add(tl1);
      trendLines.push({ line: tl1, type: 'upper' });

      // Trendline 2: passing through lower half
      const tl2Points = [];
      for (let i = 0; i <= trendinePointCount; i++) {
        const u = i / trendinePointCount;
        tl2Points.push(new THREE.Vector3(
          (u - 0.5) * 20,
          Math.sin(u * Math.PI * 2 + 0.8) * 0.6 + u * 1.2,
          Math.cos(u * Math.PI) * 0.8
        ));
      }
      const tl2Geo = new THREE.BufferGeometry().setFromPoints(tl2Points);
      const tl2 = new THREE.Line(tl2Geo, lineMat);
      tl2.computeLineDistances();
      scene.add(tl2);
      trendLines.push({ line: tl2, type: 'lower' });

      // --- Floating dust particles (~80 tiny luminous cyan/white) ---
      for (let i = 0; i < dustCount; i++) {
        const dustSize = Math.random() * 0.12 + 0.04;
        const dustGeo = new THREE.SphereGeometry(dustSize, 4, 4);
        const dustMat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0x7DD3FC : 0x38BDF8,
          transparent: true,
          opacity: Math.random() * 0.5 + 0.2,
        });
        const dust = new THREE.Mesh(dustGeo, dustMat);
        dust.position.set(
          (Math.random() - 0.5) * 25,
          Math.random() * 4 - 1,
          (Math.random() - 0.5) * 20
        );
        dust.rotation.x = Math.random() * Math.PI;
        dust.rotation.y = Math.random() * Math.PI;
        dust.rotation.z = Math.random() * Math.PI;
        scene.add(dust);
        dustParticles.push({ mesh: dust, baseZ: dust.position.z, phase: i });
      }

      // Camera & controls
      camera.near = 0.1;
      camera.far = 100;

      let mouseX = 0;
      let mouseY = 0;
      window.addEventListener('mousemove', (event) => {
        mouseX = (event.clientX / window.innerWidth) * 2 - 1;
        mouseY = (event.clientY / window.innerHeight) * 2 - 1;
      }, { passive: true });

      window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight, false);
      });

      const clock = new THREE.Clock();
      let frameCount = 0;

      function renderFrame() {
        frameCount += 1;
        if (frameCount % 10 === 0) canvas.dataset.frames = String(frameCount);
        const time = clock.getElapsedTime();

        // Animate candlesticks - gentle vertical wave
        candles.forEach((item, i) => {
          const phase = item.phase;
          item.group.position.y = item.baseY + Math.sin(time * 0.5 + phase * 0.4) * 0.22;
          item.group.rotation.y = time * 0.04 + phase * 0.02;
        });

        // Subtle scene sway
        scene.rotation.y = Math.sin(time * 0.08) * 0.04;

        // Camera parallax on mouse move (lerp smoothed)
        camera.position.x += (mouseX * 1.5 - camera.position.x) * 0.04;
        camera.position.y += (1.3 - mouseY * 0.6 - camera.position.y) * 0.04;
        camera.lookAt(0, 0, 0);

        // Animate trendlines - gentle wave motion
        trendLines.forEach((tl, ti) => {
          const len = tl.line.geometry.attributes.position.count;
          const positions = tl.line.geometry.attributes.position.array;
          for (let j = 0; j < len; j++) {
            const baseIdx = j * 3;
            const yOffset = Math.sin(time * 0.3 + ti * 1.5 + j * 0.3) * 0.12;
            positions[baseIdx + 1] += (yOffset - (positions[baseIdx + 1] - yOffset)) * 0.1; // smooth lerp
          }
          tl.line.geometry.attributes.position.needsUpdate = true;
        });

        // Animate dust particles drift
        dustParticles.forEach((dp, di) => {
          dp.mesh.position.z -= 0.02;
          if (dp.mesh.position.z < -10) {
            dp.mesh.position.z = 10;
            dp.mesh.position.x = (Math.random() - 0.5) * 25;
            dp.mesh.position.y = Math.random() * 4 - 1;
          }
        });

        renderer.render(scene, camera);
      }

      if (reduceMotion) {
        renderFrame();
        return;
      }

      function animate() {
        window.requestAnimationFrame(animate);
        if (!document.hidden) renderFrame();
      }
      animate();
    } catch (error) {
      canvas.style.display = 'none';
    }
  }

  /* --------------------------------------------------------------- Footer year */
  const year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
