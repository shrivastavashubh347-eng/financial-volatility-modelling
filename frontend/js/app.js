/* ============================================================
   app.js — VolatilityLab Frontend Logic
   Chart.js visualizations + Plumber API integration
   ============================================================ */

'use strict';

// ── Configuration (set by config.js — auto-detects local vs production) ──
const CONFIG = (window.VOLATILITY_CONFIG) ? {
  API_BASE:    window.VOLATILITY_CONFIG.API_BASE,
  TIMEOUT_MS:  window.VOLATILITY_CONFIG.TIMEOUT_MS,
} : {
  API_BASE:    'http://localhost:8000',   // fallback if config.js missing
  TIMEOUT_MS:  120_000,
};
const STEP_DELAY = 4_500; // ms per loading step animation


const COLORS = {
  indigo:      '#6c5ce7',
  indigoLight: 'rgba(108, 92, 231, 0.12)',
  indigoMid:   'rgba(108, 92, 231, 0.35)',
  blue:        '#3b82f6',
  blueLight:   'rgba(59, 130, 246, 0.12)',
  blueMid:     'rgba(59, 130, 246, 0.35)',
  purple:      '#8b5cf6',
  purpleLight: 'rgba(139, 92, 246, 0.12)',
  violet:      '#7c3aed',
  success:     '#059669',
  successLight:'rgba(5, 150, 105, 0.12)',
  warning:     '#d97706',
  grid:        'rgba(109, 92, 231, 0.07)',
  text:        '#4338ca',
  textMuted:   '#7c6fcd',
};

// ── Chart Registry ────────────────────────────────────────────
const charts = {};

// ── Global Data Store ─────────────────────────────────────────
let currentData = null;

// ── Shared Chart Defaults ─────────────────────────────────────
Chart.defaults.font.family = "'Inter', system-ui, sans-serif";
Chart.defaults.font.size   = 12;
Chart.defaults.color       = COLORS.textMuted;

const sharedOptions = {
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: 'rgba(45,27,105,0.92)',
      titleColor:   '#e0d8ff',
      bodyColor:    '#c4b8f8',
      padding:      12,
      cornerRadius: 8,
      borderColor:  'rgba(108,92,231,0.4)',
      borderWidth:  1,
    },
  },
  scales: {
    x: {
      grid:  { color: COLORS.grid, lineWidth: 1 },
      ticks: { color: COLORS.textMuted, maxTicksLimit: 8, font: { size: 11 } },
      border:{ color: 'rgba(108,92,231,0.15)' },
    },
    y: {
      grid:  { color: COLORS.grid, lineWidth: 1 },
      ticks: { color: COLORS.textMuted, font: { size: 11 } },
      border:{ color: 'rgba(108,92,231,0.15)' },
    },
  },
};

// ── Utility: thin the data for performance ────────────────────
function thinArray(arr, maxPoints = 600) {
  if (arr.length <= maxPoints) return arr;
  const step = Math.ceil(arr.length / maxPoints);
  return arr.filter((_, i) => i % step === 0);
}

function zipThin(dates, vals, maxPoints = 600) {
  const step = Math.ceil(dates.length / maxPoints);
  const d = [], v = [];
  for (let i = 0; i < dates.length; i += step) {
    d.push(dates[i]);
    v.push(vals[i]);
  }
  return { dates: d, vals: v };
}

// ── Utility: format numbers ───────────────────────────────────
function fmt(n, dec = 4) {
  if (n === null || n === undefined || isNaN(n)) return '—';
  return Number(n).toFixed(dec);
}

function fmtPct(n, dec = 4) {
  return fmt(n, dec) + '%';
}

function avg(arr) {
  if (!arr || !arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function max(arr) {
  return Math.max(...arr);
}

// ── Destroy existing chart ─────────────────────────────────────
function destroyChart(id) {
  if (charts[id]) { charts[id].destroy(); delete charts[id]; }
}

// ══════════════════════════════════════════════════════════════
// INITIALIZATION
// ══════════════════════════════════════════════════════════════
window.addEventListener('DOMContentLoaded', () => {
  initDateDefaults();
  checkApiHealth();
  // Recheck every 30s
  setInterval(checkApiHealth, 30_000);
});

function initDateDefaults() {
  const today = new Date();
  const five  = new Date(today);
  five.setFullYear(five.getFullYear() - 5);

  document.getElementById('endDate').value   = today.toISOString().slice(0, 10);
  document.getElementById('startDate').value = five.toISOString().slice(0, 10);
}

// ── Set ticker from quick buttons ──────────────────────────────
window.setTicker = function(symbol) {
  document.getElementById('tickerInput').value = symbol;
};

// ── Switch tabs ────────────────────────────────────────────────
window.switchTab = function(name) {
  document.querySelectorAll('.tab-btn').forEach(b => {
    b.classList.remove('active');
    b.setAttribute('aria-selected', 'false');
  });
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));

  const btn   = document.getElementById(`tab-${name}`);
  const panel = document.getElementById(`panel-${name}`);
  if (btn)   { btn.classList.add('active');   btn.setAttribute('aria-selected', 'true'); }
  if (panel) panel.classList.add('active');
};

// ══════════════════════════════════════════════════════════════
// API HEALTH CHECK
// ══════════════════════════════════════════════════════════════
window.checkApiHealth = async function() {
  const dot  = document.getElementById('statusDot');
  const text = document.getElementById('statusText');
  dot.className  = 'status-dot loading';
  text.textContent = 'Checking…';

  try {
    const resp = await fetch(`${CONFIG.API_BASE}/health`, {
      signal: AbortSignal.timeout(5000),
    });
    if (resp.ok) {
      dot.className    = 'status-dot';  // green
      text.textContent = 'API Online';
    } else {
      throw new Error('bad status');
    }
  } catch {
    dot.className    = 'status-dot offline';
    text.textContent = 'API Offline';
  }
};

// ══════════════════════════════════════════════════════════════
// LOADING STEPS ANIMATION
// ══════════════════════════════════════════════════════════════
let stepTimer = null;

function startLoadingSteps() {
  const steps = [1, 2, 3, 4, 5, 6];
  steps.forEach(i => {
    const el = document.getElementById(`step${i}`);
    el.classList.remove('active', 'done');
  });
  document.getElementById('step1').classList.add('active');

  let current = 1;
  stepTimer = setInterval(() => {
    if (current < 6) {
      document.getElementById(`step${current}`).classList.remove('active');
      document.getElementById(`step${current}`).classList.add('done');
      current++;
      document.getElementById(`step${current}`).classList.add('active');
    }
  }, STEP_DELAY);
}

function stopLoadingSteps() {
  clearInterval(stepTimer);
  for (let i = 1; i <= 6; i++) {
    document.getElementById(`step${i}`).classList.add('done');
    document.getElementById(`step${i}`).classList.remove('active');
  }
}

// ══════════════════════════════════════════════════════════════
// MAIN ANALYSIS
// ══════════════════════════════════════════════════════════════
window.runAnalysis = async function() {
  const ticker   = document.getElementById('tickerInput').value.trim().toUpperCase();
  const startDt  = document.getElementById('startDate').value;
  const endDt    = document.getElementById('endDate').value;
  const dist     = document.getElementById('distSelect').value;

  if (!ticker) { showError('Please enter a stock ticker symbol.'); return; }
  if (!startDt || !endDt) { showError('Please select valid date range.'); return; }
  if (new Date(startDt) >= new Date(endDt)) { showError('Start date must be before end date.'); return; }

  // UI: hide error/results, show loading
  hideError();
  document.getElementById('welcomeScreen').style.display  = 'none';
  document.getElementById('resultsArea').classList.remove('active');
  const overlay = document.getElementById('loadingOverlay');
  overlay.classList.add('active');
  document.getElementById('analyzeBtn').disabled = true;

  startLoadingSteps();

  const url = `${CONFIG.API_BASE}/analyze?ticker=${encodeURIComponent(ticker)}&start_date=${startDt}&end_date=${endDt}&dist=${dist}`;

  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(CONFIG.TIMEOUT_MS) });
    const data = await resp.json();

    if (data.error) {
      throw new Error(data.message || 'Analysis failed in R.');
    }

    currentData = data;
    stopLoadingSteps();
    await new Promise(r => setTimeout(r, 500));
    overlay.classList.remove('active');

    renderResults(data);

  } catch (err) {
    overlay.classList.remove('active');
    stopLoadingSteps();
    showError(err.message || 'Could not connect to the R API. Make sure you ran: Rscript start.R');
  } finally {
    document.getElementById('analyzeBtn').disabled = false;
  }
};

// ══════════════════════════════════════════════════════════════
// RENDER RESULTS
// ══════════════════════════════════════════════════════════════
function renderResults(d) {
  updateStats(d);
  updateArchBanner(d);
  updateModelTable(d);
  updateCoefficients(d);
  updateForecastCards(d);

  renderPriceChart(d);
  renderReturnsChart(d);
  renderVolChart(d);
  renderRecentVolChart(d);
  renderAicBicChart(d);
  renderForecastVolChart(d);
  renderForecastBandChart(d);
  renderResidCharts(d);

  document.getElementById('resultsArea').classList.add('active');
  switchTab('price');

  // Smooth scroll to results
  document.getElementById('resultsArea').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ── Stats cards ───────────────────────────────────────────────
function updateStats(d) {
  const s = d.descriptive_stats;
  document.getElementById('statNObs').textContent  = s.n_obs.toLocaleString();
  document.getElementById('statMean').textContent  = fmtPct(s.mean);
  document.getElementById('statSd').textContent    = fmtPct(s.sd);

  const kurt = parseFloat(s.kurtosis);
  document.getElementById('statKurt').textContent = fmt(kurt, 2);
}

// ── ARCH test banner ──────────────────────────────────────────
function updateArchBanner(d) {
  const banner = document.getElementById('archBanner');
  const pval   = parseFloat(d.arch_test.p_value);

  document.getElementById('archPval').textContent = isNaN(pval) ? 'N/A' : pval.toFixed(4);
  document.getElementById('archDesc').textContent = d.arch_test.conclusion;

  if (!isNaN(pval) && pval < 0.05) {
    banner.className = 'arch-banner valid';
    document.getElementById('archIcon').textContent  = '✅';
    document.getElementById('archTitle').textContent = 'ARCH Effects Detected — GARCH Modelling Appropriate';
  } else {
    banner.className = 'arch-banner invalid';
    document.getElementById('archIcon').textContent  = '⚠️';
    document.getElementById('archTitle').textContent = 'No Significant ARCH Effects';
  }
}

// ── Model table ───────────────────────────────────────────────
function updateModelTable(d) {
  const mc = d.model_comparison;
  document.getElementById('garchAic').textContent = fmt(mc.garch.aic);
  document.getElementById('garchBic').textContent = fmt(mc.garch.bic);
  document.getElementById('gjrAic').textContent   = fmt(mc.gjr.aic);
  document.getElementById('gjrBic').textContent   = fmt(mc.gjr.bic);

  const garchAicWin = mc.aic_winner === 'GARCH(1,1)';
  const garchBicWin = mc.bic_winner === 'GARCH(1,1)';

  const garchWinText = [];
  const gjrWinText   = [];

  if (garchAicWin) garchWinText.push('AIC ✓');
  if (garchBicWin) garchWinText.push('BIC ✓');
  if (!garchAicWin) gjrWinText.push('AIC ✓');
  if (!garchBicWin) gjrWinText.push('BIC ✓');

  document.getElementById('garchWinner').innerHTML = garchWinText.length
    ? `<span class="winner-badge">🏆 ${garchWinText.join(' ')}</span>` : '—';
  document.getElementById('gjrWinner').innerHTML = gjrWinText.length
    ? `<span class="winner-badge">🏆 ${gjrWinText.join(' ')}</span>` : '—';
}

// ── Coefficients ──────────────────────────────────────────────
function updateCoefficients(d) {
  const gc = d.coefficients.garch;
  const jc = d.coefficients.gjr;

  document.getElementById('g_mu').textContent     = fmt(gc.mu);
  document.getElementById('g_omega').textContent  = fmt(gc.omega);
  document.getElementById('g_alpha').textContent  = fmt(gc.alpha1);
  document.getElementById('g_beta').textContent   = fmt(gc.beta1);
  document.getElementById('g_persist').textContent= fmt(gc.persistence);

  document.getElementById('j_mu').textContent     = fmt(jc.mu);
  document.getElementById('j_omega').textContent  = fmt(jc.omega);
  document.getElementById('j_alpha').textContent  = fmt(jc.alpha1);
  document.getElementById('j_beta').textContent   = fmt(jc.beta1);
  document.getElementById('j_gamma').textContent  = fmt(jc.gamma1);
  document.getElementById('j_persist').textContent= fmt(jc.persistence);

  // Persistence bars
  const gP = Math.min(parseFloat(gc.persistence) * 100, 100);
  const jP = Math.min(parseFloat(jc.persistence) * 100, 100);
  setTimeout(() => {
    document.getElementById('garchPersistBar').style.width = gP + '%';
    document.getElementById('gjrPersistBar').style.width   = jP + '%';
  }, 300);
}

// ── Forecast cards ────────────────────────────────────────────
function updateForecastCards(d) {
  const fg = d.forecast.garch;
  const fj = d.forecast.gjr;

  document.getElementById('fcGarchAvg').textContent = fmtPct(avg(fg.volatility));
  document.getElementById('fcGarchMax').textContent = fmtPct(max(fg.volatility));
  document.getElementById('fcGarchD1').textContent  = fmtPct(fg.volatility[0]);
  document.getElementById('fcGarchD30').textContent = fmtPct(fg.volatility[fg.volatility.length - 1]);

  document.getElementById('fcGjrAvg').textContent   = fmtPct(avg(fj.volatility));
  document.getElementById('fcGjrMax').textContent   = fmtPct(max(fj.volatility));
  document.getElementById('fcGjrD1').textContent    = fmtPct(fj.volatility[0]);
  document.getElementById('fcGjrD30').textContent   = fmtPct(fj.volatility[fj.volatility.length - 1]);
}

// ══════════════════════════════════════════════════════════════
// CHARTS
// ══════════════════════════════════════════════════════════════

// ── Price Chart ───────────────────────────────────────────────
function renderPriceChart(d) {
  destroyChart('price');
  const { dates, vals } = zipThin(d.price_series.dates, d.price_series.values, 500);
  const ctx = document.getElementById('priceChart').getContext('2d');

  const gradient = ctx.createLinearGradient(0, 0, 0, 280);
  gradient.addColorStop(0,   COLORS.indigoMid);
  gradient.addColorStop(1,   'rgba(108,92,231,0)');

  charts.price = new Chart(ctx, {
    type: 'line',
    data: {
      labels: dates,
      datasets: [{
        label: 'Adj. Close',
        data:  vals,
        borderColor:     COLORS.indigo,
        backgroundColor: gradient,
        borderWidth:     1.8,
        pointRadius:     0,
        fill:            true,
        tension:         0.3,
      }],
    },
    options: {
      ...sharedOptions,
      plugins: {
        ...sharedOptions.plugins,
        tooltip: {
          ...sharedOptions.plugins.tooltip,
          callbacks: { label: c => ` $${Number(c.raw).toFixed(2)}` },
        },
      },
    },
  });
}

// ── Returns Chart ─────────────────────────────────────────────
function renderReturnsChart(d) {
  destroyChart('returns');
  const { dates, vals } = zipThin(d.returns_series.dates, d.returns_series.values, 500);
  const ctx = document.getElementById('returnsChart').getContext('2d');

  charts.returns = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: dates,
      datasets: [{
        label: 'Log Return (%)',
        data:  vals,
        backgroundColor: vals.map(v => v >= 0 ? COLORS.indigoMid : 'rgba(220,38,38,0.30)'),
        borderColor:     vals.map(v => v >= 0 ? COLORS.indigo      : '#dc2626'),
        borderWidth: 0.5,
        borderRadius: 1,
      }],
    },
    options: {
      ...sharedOptions,
      plugins: {
        ...sharedOptions.plugins,
        tooltip: {
          ...sharedOptions.plugins.tooltip,
          callbacks: { label: c => ` ${Number(c.raw).toFixed(4)}%` },
        },
      },
    },
  });
}

// ── Full Conditional Volatility ───────────────────────────────
function renderVolChart(d) {
  destroyChart('vol');
  const cv   = d.conditional_volatility;
  const { dates, vals: g } = zipThin(cv.dates, cv.garch, 600);
  const { vals: j } = zipThin(cv.dates, cv.gjr, 600);

  const ctx = document.getElementById('volChart').getContext('2d');

  charts.vol = new Chart(ctx, {
    type: 'line',
    data: {
      labels: dates,
      datasets: [
        {
          label: 'GARCH(1,1)',
          data: g,
          borderColor:     COLORS.indigo,
          backgroundColor: COLORS.indigoLight,
          borderWidth: 1.6,
          pointRadius: 0,
          fill: true,
          tension: 0.3,
          order: 2,
        },
        {
          label: 'GJR-GARCH',
          data: j,
          borderColor:     COLORS.blue,
          backgroundColor: COLORS.blueLight,
          borderWidth: 1.6,
          pointRadius: 0,
          fill: true,
          tension: 0.3,
          order: 1,
        },
      ],
    },
    options: {
      ...sharedOptions,
      plugins: {
        ...sharedOptions.plugins,
        legend: { display: true, labels: { color: COLORS.text, usePointStyle: true } },
        tooltip: {
          ...sharedOptions.plugins.tooltip,
          callbacks: { label: c => ` ${c.dataset.label}: ${Number(c.raw).toFixed(4)}%` },
        },
      },
    },
  });
}

// ── Recent Conditional Volatility ─────────────────────────────
function renderRecentVolChart(d) {
  destroyChart('recentVol');
  const rv  = d.recent_volatility;
  const ctx = document.getElementById('recentVolChart').getContext('2d');

  const gG = ctx.createLinearGradient(0, 0, 0, 200);
  gG.addColorStop(0, COLORS.indigoMid);
  gG.addColorStop(1, 'rgba(108,92,231,0.03)');

  const gJ = ctx.createLinearGradient(0, 0, 0, 200);
  gJ.addColorStop(0, 'rgba(59,130,246,0.4)');
  gJ.addColorStop(1, 'rgba(59,130,246,0.03)');

  charts.recentVol = new Chart(ctx, {
    type: 'line',
    data: {
      labels: rv.dates,
      datasets: [
        {
          label: 'GARCH(1,1)',
          data: rv.garch,
          borderColor: COLORS.indigo,
          backgroundColor: gG,
          borderWidth: 2,
          pointRadius: 0,
          fill: true,
          tension: 0.4,
        },
        {
          label: 'GJR-GARCH',
          data: rv.gjr,
          borderColor: COLORS.blue,
          backgroundColor: gJ,
          borderWidth: 2,
          pointRadius: 0,
          fill: true,
          tension: 0.4,
        },
      ],
    },
    options: {
      ...sharedOptions,
      plugins: {
        ...sharedOptions.plugins,
        legend: { display: true, labels: { color: COLORS.text, usePointStyle: true } },
      },
    },
  });
}

// ── AIC/BIC Bar Chart ─────────────────────────────────────────
function renderAicBicChart(d) {
  destroyChart('aicBic');
  const mc  = d.model_comparison;
  const ctx = document.getElementById('aicBicChart').getContext('2d');

  charts.aicBic = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: ['AIC', 'BIC'],
      datasets: [
        {
          label: 'GARCH(1,1)',
          data: [mc.garch.aic, mc.garch.bic],
          backgroundColor: COLORS.indigoMid,
          borderColor:     COLORS.indigo,
          borderWidth: 2,
          borderRadius: 6,
        },
        {
          label: 'GJR-GARCH',
          data: [mc.gjr.aic, mc.gjr.bic],
          backgroundColor: COLORS.blueMid,
          borderColor:     COLORS.blue,
          borderWidth: 2,
          borderRadius: 6,
        },
      ],
    },
    options: {
      ...sharedOptions,
      plugins: {
        ...sharedOptions.plugins,
        legend: { display: true, position: 'bottom', labels: { color: COLORS.text, usePointStyle: true } },
        tooltip: {
          ...sharedOptions.plugins.tooltip,
          callbacks: { label: c => ` ${c.dataset.label}: ${Number(c.raw).toFixed(4)}` },
        },
      },
      scales: {
        ...sharedOptions.scales,
        y: { ...sharedOptions.scales.y, ticks: { ...sharedOptions.scales.y.ticks, callback: v => v.toFixed(2) } },
      },
    },
  });
}

// ── 30-Day Volatility Forecast ────────────────────────────────
function renderForecastVolChart(d) {
  destroyChart('forecastVol');
  const fc  = d.forecast;
  const ctx = document.getElementById('forecastVolChart').getContext('2d');

  // Use day labels instead of dates for clarity
  const labels = fc.dates.map((_, i) => `Day ${i + 1}`);

  charts.forecastVol = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'GARCH(1,1)',
          data: fc.garch.volatility,
          borderColor:     COLORS.indigo,
          backgroundColor: COLORS.indigoLight,
          borderWidth: 2.5,
          pointRadius: 4,
          pointHoverRadius: 7,
          pointBackgroundColor: COLORS.indigo,
          fill: false,
          tension: 0.3,
        },
        {
          label: 'GJR-GARCH',
          data: fc.gjr.volatility,
          borderColor:     COLORS.blue,
          backgroundColor: COLORS.blueLight,
          borderWidth: 2.5,
          pointRadius: 4,
          pointHoverRadius: 7,
          pointBackgroundColor: COLORS.blue,
          fill: false,
          tension: 0.3,
        },
      ],
    },
    options: {
      ...sharedOptions,
      plugins: {
        ...sharedOptions.plugins,
        legend: { display: true, labels: { color: COLORS.text, usePointStyle: true } },
        tooltip: {
          ...sharedOptions.plugins.tooltip,
          callbacks: { label: c => ` ${c.dataset.label}: ${Number(c.raw).toFixed(4)}%` },
        },
      },
    },
  });
}

// ── Forecast Confidence Bands (GJR-GARCH) ────────────────────
function renderForecastBandChart(d) {
  destroyChart('forecastBand');
  const fc  = d.forecast;
  const ctx = document.getElementById('forecastBandChart').getContext('2d');

  const labels = fc.dates.map((_, i) => `Day ${i + 1}`);
  const fj     = fc.gjr;

  charts.forecastBand = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Upper 95% CI',
          data: fj.upper_95,
          borderColor:     'rgba(139,92,246,0.5)',
          backgroundColor: 'rgba(139,92,246,0.08)',
          borderWidth: 1.5,
          borderDash: [5, 4],
          pointRadius: 0,
          fill: '+1',
          tension: 0.4,
        },
        {
          label: 'Mean Return',
          data: fj.mean_return,
          borderColor:     COLORS.purple,
          backgroundColor: 'rgba(139,92,246,0.15)',
          borderWidth: 2.5,
          pointRadius: 4,
          pointHoverRadius: 7,
          pointBackgroundColor: COLORS.purple,
          fill: false,
          tension: 0.3,
        },
        {
          label: 'Lower 95% CI',
          data: fj.lower_95,
          borderColor:     'rgba(139,92,246,0.5)',
          backgroundColor: 'rgba(139,92,246,0.08)',
          borderWidth: 1.5,
          borderDash: [5, 4],
          pointRadius: 0,
          fill: '-1',
          tension: 0.4,
        },
      ],
    },
    options: {
      ...sharedOptions,
      plugins: {
        ...sharedOptions.plugins,
        legend: { display: true, labels: { color: COLORS.text, usePointStyle: true } },
        tooltip: {
          ...sharedOptions.plugins.tooltip,
          callbacks: { label: c => ` ${c.dataset.label}: ${Number(c.raw).toFixed(4)}%` },
        },
      },
    },
  });
}

// ── Residual Charts ───────────────────────────────────────────
function renderResidCharts(d) {
  destroyChart('residGarch');
  destroyChart('residGjr');
  destroyChart('sqResid');

  const sr  = d.standardized_residuals;
  const { dates, vals: rg } = zipThin(sr.dates, sr.garch, 500);
  const { vals: rj }        = zipThin(sr.dates, sr.gjr,   500);

  // GARCH residuals
  const ctx1 = document.getElementById('residGarchChart').getContext('2d');
  charts.residGarch = new Chart(ctx1, {
    type: 'bar',
    data: {
      labels: dates,
      datasets: [{
        label: 'Std. Residuals',
        data: rg,
        backgroundColor: rg.map(v => v >= 0 ? COLORS.indigoMid : 'rgba(220,38,38,0.25)'),
        borderWidth: 0,
        borderRadius: 1,
      }],
    },
    options: sharedOptions,
  });

  // GJR residuals
  const ctx2 = document.getElementById('residGjrChart').getContext('2d');
  charts.residGjr = new Chart(ctx2, {
    type: 'bar',
    data: {
      labels: dates,
      datasets: [{
        label: 'Std. Residuals',
        data: rj,
        backgroundColor: rj.map(v => v >= 0 ? COLORS.blueMid : 'rgba(220,38,38,0.25)'),
        borderWidth: 0,
        borderRadius: 1,
      }],
    },
    options: sharedOptions,
  });

  // Squared residuals
  const sqG = rg.map(v => v * v);
  const sqJ = rj.map(v => v * v);
  const ctx3 = document.getElementById('sqResidChart').getContext('2d');
  charts.sqResid = new Chart(ctx3, {
    type: 'line',
    data: {
      labels: dates,
      datasets: [
        {
          label: 'GARCH(1,1) ε²',
          data: sqG,
          borderColor: COLORS.indigo,
          backgroundColor: COLORS.indigoLight,
          borderWidth: 1.2,
          pointRadius: 0,
          fill: true,
          tension: 0.2,
        },
        {
          label: 'GJR-GARCH ε²',
          data: sqJ,
          borderColor: COLORS.blue,
          backgroundColor: COLORS.blueLight,
          borderWidth: 1.2,
          pointRadius: 0,
          fill: true,
          tension: 0.2,
        },
      ],
    },
    options: {
      ...sharedOptions,
      plugins: {
        ...sharedOptions.plugins,
        legend: { display: true, labels: { color: COLORS.text, usePointStyle: true } },
      },
    },
  });
}

// ══════════════════════════════════════════════════════════════
// ERROR HANDLING
// ══════════════════════════════════════════════════════════════
function showError(msg) {
  const banner = document.getElementById('errorBanner');
  document.getElementById('errorMsg').textContent = msg;
  banner.classList.add('active');
  banner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function hideError() {
  document.getElementById('errorBanner').classList.remove('active');
}

// ── Allow Enter key to trigger analysis ───────────────────────
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' &&
      document.activeElement &&
      ['tickerInput', 'startDate', 'endDate', 'distSelect'].includes(document.activeElement.id)) {
    window.runAnalysis();
  }
});
