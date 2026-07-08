/* ============================================================
   config.js — VolatilityLab API Configuration
   
   🔧 EDIT THIS FILE after deploying your R API to Render.com:
      1. Replace the RENDER_API_URL with your actual Render URL
      2. Commit and push — Vercel will auto-redeploy the frontend
   ============================================================ */

(function () {
  // ── Production API URL (Render.com) ──────────────────────
  // Replace this with your actual Render.com service URL:
  // e.g. 'https://volatilitylab-api.onrender.com'
  const RENDER_API_URL = 'https://volatilitylab-api.onrender.com';

  // ── Local development fallback ────────────────────────────
  const LOCAL_API_URL = 'http://localhost:8000';

  // ── Auto-detect environment ───────────────────────────────
  // Uses Render URL when hosted online, localhost when running locally
  const isLocalhost = (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === ''          // opened as file://
  );

  window.VOLATILITY_CONFIG = {
    API_BASE:    isLocalhost ? LOCAL_API_URL : RENDER_API_URL,
    TIMEOUT_MS:  120000,
    IS_LOCAL:    isLocalhost,
    VERSION:     '1.0.0',
  };

  // Debug hint in console
  console.log(
    `%c VolatilityLab %c API → ${window.VOLATILITY_CONFIG.API_BASE} `,
    'background:#2d1b69;color:#fff;padding:3px 6px;border-radius:3px 0 0 3px;font-weight:bold',
    'background:#6c5ce7;color:#fff;padding:3px 8px;border-radius:0 3px 3px 0'
  );
})();
