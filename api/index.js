'use strict';

/**
 * PRIME GHOST — Live Course Library
 * Single-file Node.js Vercel Serverless Function
 *
 * Routes:
 *   GET /                         -> PRIME GHOST Web Application (HTML/CSS/JS)
 *   GET /api/batches              -> Proxy -> ORIGINAL_API/api/selectionway/batches
 *   GET /api/details?course_id=ID -> Proxy -> ORIGINAL_API/api/selectionway/batch_details?course_id=ID
 *
 * Local testing:
 *   node api/index.js
 */

const ORIGINAL_API_BASE = 'https://studyapkmod-backend-890606450489.asia-southeast1.run.app';
const BATCHES_TIMEOUT_MS = 15000;
const DETAILS_TIMEOUT_MS = 20000;

function sendJson(res, statusCode, payload, cacheControl) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', cacheControl || 'no-store');
  res.end(JSON.stringify(payload));
}

async function fetchUpstreamJson(upstreamUrl, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(upstreamUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': process.env.PRIME_GHOST_UA || 'PRIME-GHOST-CourseLibrary/1.0'
      },
      signal: controller.signal
    });

    if (!response.ok) {
      return {
        ok: false,
        status: response.status >= 500 ? 502 : response.status,
        error: `Upstream API returned HTTP ${response.status}.`
      };
    }

    const rawText = await response.text();
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return {
        ok: false,
        status: 502,
        error: 'Upstream API returned invalid JSON.'
      };
    }

    return { ok: true, status: 200, data: parsed };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return {
        ok: false,
        status: 504,
        error: 'Upstream API request timed out. Please retry.'
      };
    }
    return {
      ok: false,
      status: 502,
      error: 'Unable to reach the live course API.'
    };
  } finally {
    clearTimeout(timer);
  }
}

async function handleBatches(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { success: false, error: 'Method not allowed.' });
  }

  const upstreamUrl = `${ORIGINAL_API_BASE}/api/selectionway/batches`;
  const result = await fetchUpstreamJson(upstreamUrl, BATCHES_TIMEOUT_MS);

  if (!result.ok) {
    return sendJson(res, result.status, {
      success: false,
      error: result.error
    });
  }

  return sendJson(
    res,
    200,
    result.data,
    'public, s-maxage=300, stale-while-revalidate=60'
  );
}

async function handleDetails(req, res, urlObj) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { success: false, error: 'Method not allowed.' });
  }

  const rawCourseId = urlObj.searchParams.get('course_id');
  const courseId = typeof rawCourseId === 'string' ? rawCourseId.trim() : '';

  if (!courseId) {
    return sendJson(res, 400, {
      success: false,
      error: 'Missing required query parameter: course_id.'
    });
  }

  if (courseId.length > 200 || !/^[a-zA-Z0-9._-]+$/.test(courseId)) {
    return sendJson(res, 400, {
      success: false,
      error: 'Invalid course_id parameter format.'
    });
  }

  const upstreamUrl = `${ORIGINAL_API_BASE}/api/selectionway/batch_details?course_id=${encodeURIComponent(courseId)}`;
  const result = await fetchUpstreamJson(upstreamUrl, DETAILS_TIMEOUT_MS);

  if (!result.ok) {
    return sendJson(res, result.status, {
      success: false,
      error: result.error
    });
  }

  return sendJson(
    res,
    200,
    result.data,
    'public, s-maxage=120, stale-while-revalidate=60'
  );
}

const HTML_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PRIME GHOST — Live Course Library</title>
  <meta name="description" content="PRIME GHOST Live Course Library — Real-time batches, classes, HD video lectures, and PDF notes." />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600&display=swap" rel="stylesheet" />
  <script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js" defer></script>
  <style>
    :root {
      --bg: #080C11;
      --surface: #121A24;
      --surface-elevated: #172230;
      --surface-glass: rgba(18, 26, 36, 0.76);
      --border: rgba(255, 255, 255, 0.08);
      --border-strong: rgba(0, 255, 224, 0.28);
      --accent: #00FFE0;
      --accent-dim: rgba(0, 255, 224, 0.12);
      --green: #22C55E;
      --green-dim: rgba(34, 197, 94, 0.14);
      --blue: #3B82F6;
      --blue-dim: rgba(59, 130, 246, 0.14);
      --danger: #EF4444;
      --danger-dim: rgba(239, 68, 68, 0.14);
      --text: #F1F5F9;
      --text-muted: #94A3B8;
      --text-subtle: #64748B;
      --radius: 14px;
      --radius-sm: 10px;
      --shadow: 0 12px 32px rgba(0, 0, 0, 0.42);
      --transition: 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    *, *::before, *::after { box-sizing: border-box; }

    html, body {
      margin: 0;
      padding: 0;
      background-color: var(--bg);
      color: var(--text);
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
      min-height: 100vh;
    }

    body {
      background-image:
        radial-gradient(900px 420px at 12% -8%, rgba(0, 255, 224, 0.06), transparent 60%),
        radial-gradient(760px 380px at 92% 0%, rgba(59, 130, 246, 0.06), transparent 58%);
      background-attachment: fixed;
    }

    a { color: inherit; text-decoration: none; }
    button, input, select { font-family: inherit; }

    .container {
      width: 100%;
      max-width: 1320px;
      margin: 0 auto;
      padding: 0 20px;
    }

    /* Header */
    .topbar {
      position: sticky;
      top: 0;
      z-index: 40;
      background: rgba(8, 12, 17, 0.82);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border-bottom: 1px solid var(--border);
    }

    .topbar-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      height: 68px;
    }

    .brand {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      cursor: pointer;
      user-select: none;
    }

    .brand-mark {
      width: 38px;
      height: 38px;
      border-radius: 11px;
      background: var(--surface);
      border: 1px solid var(--border-strong);
      display: grid;
      place-items: center;
      box-shadow: 0 0 20px rgba(0, 255, 224, 0.12);
    }

    .brand-text {
      display: flex;
      flex-direction: column;
      line-height: 1.1;
    }

    .brand-name {
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: var(--text);
    }

    .brand-name span { color: var(--accent); }

    .brand-sub {
      font-size: 11px;
      color: var(--text-muted);
      letter-spacing: 0.04em;
      margin-top: 2px;
    }

    .topbar-actions {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .live-pill {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 6px 12px;
      border-radius: 999px;
      background: var(--green-dim);
      border: 1px solid rgba(34, 197, 94, 0.3);
      color: var(--green);
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }

    .live-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--green);
      box-shadow: 0 0 8px var(--green);
    }

    /* Buttons */
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 9px 15px;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: background var(--transition), border-color var(--transition), transform var(--transition), color var(--transition);
      white-space: nowrap;
    }

    .btn:hover:not(:disabled) {
      background: var(--surface-elevated);
      border-color: rgba(255, 255, 255, 0.16);
    }

    .btn:active:not(:disabled) { transform: translateY(1px); }
    .btn:disabled { opacity: 0.55; cursor: not-allowed; }

    .btn-primary {
      background: var(--accent);
      color: #061015;
      border-color: var(--accent);
      font-weight: 700;
    }

    .btn-primary:hover:not(:disabled) {
      background: #2affea;
      border-color: #2affea;
      color: #061015;
    }

    .btn-blue {
      background: var(--blue-dim);
      color: #93C5FD;
      border-color: rgba(59, 130, 246, 0.32);
    }

    .btn-blue:hover:not(:disabled) {
      background: rgba(59, 130, 246, 0.24);
      border-color: rgba(59, 130, 246, 0.55);
    }

    .btn-ghost {
      background: transparent;
      border-color: transparent;
      color: var(--text-muted);
    }

    .btn-ghost:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.05);
      color: var(--text);
    }

    /* Main Layout */
    main {
      padding: 28px 0 64px;
    }

    .hero {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 18px;
      margin-bottom: 24px;
    }

    .hero-title {
      margin: 0;
      font-size: clamp(24px, 3vw, 32px);
      font-weight: 800;
      letter-spacing: -0.02em;
    }

    .hero-desc {
      margin: 6px 0 0;
      color: var(--text-muted);
      font-size: 14px;
      max-width: 620px;
    }

    .hero-metrics {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }

    .metric-chip {
      padding: 10px 16px;
      border-radius: var(--radius-sm);
      background: var(--surface-glass);
      backdrop-filter: blur(12px);
      border: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      min-width: 118px;
    }

    .metric-label {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--text-subtle);
      font-weight: 600;
    }

    .metric-value {
      font-size: 20px;
      font-weight: 800;
      color: var(--text);
      margin-top: 2px;
      font-family: 'JetBrains Mono', monospace;
    }

    .metric-value.accent { color: var(--accent); }
    .metric-value.green { color: var(--green); }
    .metric-value.blue { color: var(--blue); }

    /* Control Bar */
    .controls-panel {
      background: var(--surface-glass);
      backdrop-filter: blur(14px);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 16px;
      margin-bottom: 22px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .controls-row {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
    }

    .search-wrap {
      position: relative;
      flex: 1 1 280px;
    }

    .search-icon {
      position: absolute;
      left: 13px;
      top: 50%;
      transform: translateY(-50%);
      color: var(--text-subtle);
      pointer-events: none;
    }

    .input, .select {
      width: 100%;
      height: 42px;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border);
      background: rgba(8, 12, 17, 0.72);
      color: var(--text);
      font-size: 14px;
      padding: 0 14px;
      outline: none;
      transition: border-color var(--transition), box-shadow var(--transition);
    }

    .search-wrap .input { padding-left: 40px; padding-right: 36px; }

    .input:focus, .select:focus {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px rgba(0, 255, 224, 0.12);
    }

    .clear-input {
      position: absolute;
      right: 10px;
      top: 50%;
      transform: translateY(-50%);
      background: transparent;
      border: none;
      color: var(--text-subtle);
      cursor: pointer;
      padding: 4px;
      display: none;
    }

    .clear-input.visible { display: grid; place-items: center; }
    .clear-input:hover { color: var(--text); }

    .select-wrap {
      flex: 0 1 220px;
      min-width: 170px;
    }

    .pills-row {
      display: flex;
      gap: 8px;
      overflow-x: auto;
      padding-bottom: 2px;
      scrollbar-width: thin;
    }

    .pill {
      padding: 7px 13px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: rgba(8, 12, 17, 0.5);
      color: var(--text-muted);
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      transition: all var(--transition);
    }

    .pill:hover {
      border-color: rgba(255, 255, 255, 0.2);
      color: var(--text);
    }

    .pill.active {
      background: var(--accent-dim);
      border-color: var(--accent);
      color: var(--accent);
    }

    /* Batch Grid */
    .batch-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
      gap: 18px;
    }

    .batch-card {
      background: var(--surface-glass);
      backdrop-filter: blur(12px);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      transition: transform var(--transition), border-color var(--transition), box-shadow var(--transition);
    }

    .batch-card:hover {
      transform: translateY(-3px);
      border-color: var(--border-strong);
      box-shadow: var(--shadow);
    }

    .card-media {
      position: relative;
      aspect-ratio: 16 / 9;
      background: #0D141D;
      overflow: hidden;
      border-bottom: 1px solid var(--border);
    }

    .card-media img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .card-media-fallback {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      background: radial-gradient(circle at 30% 25%, rgba(0, 255, 224, 0.14), rgba(18, 26, 36, 0.96) 70%);
      color: var(--accent);
      font-weight: 800;
      letter-spacing: 0.08em;
      font-size: 14px;
      padding: 16px;
      text-align: center;
    }

    .card-media-fallback span {
      font-size: 11px;
      color: var(--text-muted);
      font-weight: 500;
      letter-spacing: 0.02em;
    }

    .card-badge {
      position: absolute;
      top: 10px;
      left: 10px;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(8, 12, 17, 0.84);
      backdrop-filter: blur(8px);
      border: 1px solid rgba(255, 255, 255, 0.12);
      color: var(--accent);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.03em;
      max-width: calc(100% - 20px);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .card-body {
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      flex: 1;
    }

    .card-title {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      line-height: 1.35;
      color: var(--text);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .card-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 14px;
      font-size: 12.5px;
      color: var(--text-muted);
    }

    .card-meta-item {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }

    .card-desc {
      margin: 0;
      font-size: 13px;
      line-height: 1.5;
      color: var(--text-muted);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .card-footer {
      margin-top: auto;
      padding-top: 12px;
      border-top: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .price-box {
      display: flex;
      align-items: baseline;
      gap: 7px;
      font-family: 'JetBrains Mono', monospace;
    }

    .price-current {
      font-size: 16px;
      font-weight: 700;
      color: var(--green);
    }

    .price-original {
      font-size: 12px;
      color: var(--text-subtle);
      text-decoration: line-through;
    }

    /* Skeletons */
    .skeleton {
      background: linear-gradient(90deg, rgba(255,255,255,0.04) 25%, rgba(255,255,255,0.09) 50%, rgba(255,255,255,0.04) 75%);
      background-size: 200% 100%;
      animation: shimmer 1.4s infinite linear;
      border-radius: 8px;
    }

    @keyframes shimmer {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }

    /* Batch Details View */
    .details-header {
      background: var(--surface-glass);
      backdrop-filter: blur(14px);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 20px;
      margin-bottom: 20px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .details-top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .details-title {
      margin: 0;
      font-size: clamp(20px, 2.5vw, 28px);
      font-weight: 800;
      line-height: 1.25;
    }

    .details-sub {
      margin: 6px 0 0;
      color: var(--text-muted);
      font-size: 13.5px;
      display: flex;
      flex-wrap: wrap;
      gap: 8px 16px;
    }

    .tabs-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .tab-group {
      display: inline-flex;
      padding: 4px;
      border-radius: var(--radius-sm);
      background: rgba(8, 12, 17, 0.7);
      border: 1px solid var(--border);
      gap: 4px;
    }

    .tab-btn {
      padding: 7px 14px;
      border-radius: 7px;
      border: none;
      background: transparent;
      color: var(--text-muted);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: all var(--transition);
    }

    .tab-btn.active {
      background: var(--accent);
      color: #061015;
    }

    /* Class List & Topic Groups */
    .topic-section {
      margin-bottom: 22px;
    }

    .topic-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 14px;
      margin: 0 0 10px;
      border-radius: var(--radius-sm);
      background: rgba(59, 130, 246, 0.08);
      border: 1px solid rgba(59, 130, 246, 0.22);
      font-size: 14px;
      font-weight: 700;
      color: #BFDBFE;
      text-transform: capitalize;
    }

    .topic-count {
      font-size: 12px;
      font-family: 'JetBrains Mono', monospace;
      color: var(--text-muted);
    }

    .class-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .class-row {
      background: var(--surface-glass);
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      padding: 14px 16px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      transition: border-color var(--transition), background var(--transition);
    }

    .class-row:hover {
      border-color: var(--border-strong);
      background: rgba(23, 34, 48, 0.85);
    }

    .class-info {
      flex: 1 1 320px;
      min-width: 0;
    }

    .class-title {
      margin: 0;
      font-size: 15px;
      font-weight: 600;
      color: var(--text);
      line-height: 1.4;
    }

    .class-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }

    .tag {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 9px;
      border-radius: 6px;
      font-size: 11.5px;
      font-weight: 600;
      background: rgba(255, 255, 255, 0.05);
      color: var(--text-muted);
      border: 1px solid var(--border);
    }

    .tag.topic { color: #93C5FD; background: var(--blue-dim); border-color: rgba(59, 130, 246, 0.25); }
    .tag.video { color: var(--accent); background: var(--accent-dim); border-color: rgba(0, 255, 224, 0.25); }
    .tag.pdf { color: #86EFAC; background: var(--green-dim); border-color: rgba(34, 197, 94, 0.25); }
    .tag.muted { color: var(--text-subtle); }

    .class-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    /* Pagination */
    .pagination {
      margin-top: 24px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-top: 16px;
      border-top: 1px solid var(--border);
    }

    .pagination-info {
      font-size: 13px;
      color: var(--text-muted);
    }

    .pagination-btns {
      display: flex;
      gap: 8px;
    }

    /* Empty & Error States */
    .state-box {
      background: var(--surface-glass);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 40px 24px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }

    .state-box.error { border-color: rgba(239, 68, 68, 0.35); }
    .state-title { margin: 0; font-size: 17px; font-weight: 700; }
    .state-msg { margin: 0; font-size: 14px; color: var(--text-muted); max-width: 480px; }

    /* Modal (Video Player & PDF Viewer) */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 100;
      background: rgba(4, 7, 11, 0.86);
      backdrop-filter: blur(10px);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }

    .modal-backdrop.open { display: flex; }

    .modal {
      width: 100%;
      max-width: 980px;
      max-height: 92vh;
      background: var(--surface);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 16px;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .modal-header {
      padding: 14px 18px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .modal-title-wrap { min-width: 0; }
    .modal-title {
      margin: 0;
      font-size: 15px;
      font-weight: 700;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .modal-subtitle {
      font-size: 12px;
      color: var(--text-muted);
      margin-top: 2px;
    }

    .modal-body {
      padding: 16px 18px 18px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .video-stage {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 9;
      background: #000;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid var(--border);
    }

    .video-stage video {
      width: 100%;
      height: 100%;
      display: block;
      background: #000;
    }

    .video-overlay {
      position: absolute;
      inset: 0;
      background: rgba(8, 12, 17, 0.8);
      display: none;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 20px;
      text-align: center;
    }

    .video-overlay.visible { display: flex; }

    .spinner {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      border: 3px solid rgba(0, 255, 224, 0.2);
      border-top-color: var(--accent);
      animation: spin 0.8s linear infinite;
    }

    @keyframes spin { to { transform: rotate(360deg); } }

    .player-controls-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 12px 14px;
      background: rgba(8, 12, 17, 0.65);
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
    }

    .quality-list {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .quality-btn {
      padding: 6px 11px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text-muted);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: all var(--transition);
    }

    .quality-btn.active {
      background: var(--accent-dim);
      border-color: var(--accent);
      color: var(--accent);
    }

    .pdf-frame-wrap {
      width: 100%;
      height: 62vh;
      min-height: 360px;
      background: #0B1017;
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow: hidden;
      position: relative;
    }

    .pdf-frame-wrap iframe {
      width: 100%;
      height: 100%;
      border: none;
      display: block;
    }

    .pdf-list {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .hidden { display: none !important; }

    @media (max-width: 640px) {
      .container { padding: 0 14px; }
      .topbar-inner { height: 60px; }
      .live-pill { display: none; }
      .batch-grid { grid-template-columns: 1fr; }
      .class-row { padding: 12px; }
      .modal { max-height: 95vh; }
      .pdf-frame-wrap { height: 52vh; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="container topbar-inner">
      <div class="brand" id="brandHome" role="button" tabindex="0" aria-label="PRIME GHOST Home">
        <div class="brand-mark" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M12 3C7.58 3 4 6.58 4 11v8.5c0 .62.7.97 1.2.6l2.2-1.65a1 1 0 0 1 1.2 0l1.8 1.35a1 1 0 0 0 1.2 0l1.8-1.35a1 1 0 0 1 1.2 0l2.2 1.65c.5.37 1.2.02 1.2-.6V11c0-4.42-3.58-8-8-8Z" stroke="#00FFE0" stroke-width="1.8"/>
            <circle cx="9.5" cy="11" r="1.25" fill="#00FFE0"/>
            <circle cx="14.5" cy="11" r="1.25" fill="#00FFE0"/>
          </svg>
        </div>
        <div class="brand-text">
          <span class="brand-name">PRIME <span>GHOST</span></span>
          <span class="brand-sub">LIVE COURSE LIBRARY</span>
        </div>
      </div>

      <div class="topbar-actions">
        <div class="live-pill" title="Connected to live upstream API via same-origin proxy">
          <span class="live-dot"></span>
          Live API
        </div>
        <button class="btn" id="refreshBtn" type="button" title="Refresh live data">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 12a9 9 0 1 1-2.64-6.36"/>
            <polyline points="21 3 21 9 15 9"/>
          </svg>
          Refresh
        </button>
      </div>
    </div>
  </header>

  <main class="container">
    <!-- HOME VIEW -->
    <section id="homeView">
      <div class="hero">
        <div>
          <h1 class="hero-title">Course Library</h1>
          <p class="hero-desc">Real-time catalog streamed directly from the live API. Search by batch, exam category, or faculty and open any batch to access classes, videos, and PDF notes.</p>
        </div>
        <div class="hero-metrics">
          <div class="metric-chip">
            <span class="metric-label">Total Batches</span>
            <span class="metric-value accent" id="totalBatchesCount">--</span>
          </div>
          <div class="metric-chip">
            <span class="metric-label">Showing</span>
            <span class="metric-value" id="filteredBatchesCount">--</span>
          </div>
        </div>
      </div>

      <div class="controls-panel">
        <div class="controls-row">
          <div class="search-wrap">
            <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
            </svg>
            <input id="batchSearchInput" class="input" type="search" placeholder="Search batches by title, faculty, category, or description..." autocomplete="off" />
            <button id="clearBatchSearch" class="clear-input" type="button" aria-label="Clear search">&times;</button>
          </div>
          <div class="select-wrap">
            <select id="facultyFilterSelect" class="select" aria-label="Filter by faculty">
              <option value="ALL">All Faculties</option>
            </select>
          </div>
        </div>
        <div class="pills-row" id="categoryPills" role="tablist" aria-label="Course categories"></div>
      </div>

      <div id="batchesContainer"></div>
      <div id="batchesPagination" class="pagination hidden"></div>
    </section>

    <!-- BATCH DETAILS VIEW -->
    <section id="detailsView" class="hidden">
      <div class="details-header">
        <div class="details-top">
          <button class="btn" id="backToHomeBtn" type="button">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>
            </svg>
            Back to Library
          </button>
          <div class="hero-metrics" id="detailsMetrics"></div>
        </div>
        <div>
          <h1 class="details-title" id="detailsTitle">Loading batch...</h1>
          <div class="details-sub" id="detailsSub"></div>
        </div>
      </div>

      <div class="controls-panel">
        <div class="controls-row">
          <div class="search-wrap">
            <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
            </svg>
            <input id="classSearchInput" class="input" type="search" placeholder="Search classes by title, topic, teacher, or PDF name..." autocomplete="off" />
            <button id="clearClassSearch" class="clear-input" type="button" aria-label="Clear class search">&times;</button>
          </div>
          <div class="select-wrap">
            <select id="topicFilterSelect" class="select" aria-label="Filter by topic">
              <option value="ALL">All Topics</option>
            </select>
          </div>
          <div class="select-wrap">
            <select id="teacherFilterSelect" class="select" aria-label="Filter by teacher">
              <option value="ALL">All Teachers</option>
            </select>
          </div>
        </div>

        <div class="tabs-row">
          <div class="tab-group" id="resourceTabs" role="tablist">
            <button class="tab-btn active" data-filter="ALL" type="button">All</button>
            <button class="tab-btn" data-filter="VIDEOS" type="button">Videos</button>
            <button class="tab-btn" data-filter="PDFS" type="button">PDFs</button>
          </div>
          <button class="btn" id="groupByTopicBtn" type="button" aria-pressed="true">
            Grouped by Topic: ON
          </button>
        </div>
      </div>

      <div id="classesContainer"></div>
      <div id="classesPagination" class="pagination hidden"></div>
    </section>
  </main>

  <!-- VIDEO PLAYER MODAL -->
  <div id="videoModal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="videoModalTitle">
    <div class="modal">
      <div class="modal-header">
        <div class="modal-title-wrap">
          <h2 id="videoModalTitle" class="modal-title">Video Player</h2>
          <div id="videoModalSubtitle" class="modal-subtitle"></div>
        </div>
        <button id="closeVideoModal" class="btn" type="button">Close</button>
      </div>
      <div class="modal-body">
        <div class="video-stage">
          <video id="videoEl" controls playsinline preload="metadata"></video>
          <div id="videoLoadingOverlay" class="video-overlay">
            <div class="spinner"></div>
            <div style="font-size:13px;color:var(--text-muted)">Loading video stream...</div>
          </div>
          <div id="videoErrorOverlay" class="video-overlay">
            <div style="font-weight:700;color:#FCA5A5">Playback Unavailable</div>
            <div id="videoErrorText" style="font-size:13px;color:var(--text-muted);max-width:440px"></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:4px">
              <button id="retryVideoBtn" class="btn btn-primary" type="button">Retry</button>
              <a id="openVideoExternalBtn" class="btn" target="_blank" rel="noopener noreferrer">Open Original URL</a>
            </div>
          </div>
        </div>

        <div class="player-controls-bar">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <button id="togglePlayBtn" class="btn btn-primary" type="button">Play / Pause</button>
            <button id="fullscreenBtn" class="btn" type="button">Fullscreen</button>
            <a id="videoOriginalLink" class="btn btn-ghost" target="_blank" rel="noopener noreferrer">Original Link</a>
          </div>
          <div class="quality-list" id="qualitySelector"></div>
        </div>
      </div>
    </div>
  </div>

  <!-- PDF VIEWER MODAL -->
  <div id="pdfModal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pdfModalTitle">
    <div class="modal">
      <div class="modal-header">
        <div class="modal-title-wrap">
          <h2 id="pdfModalTitle" class="modal-title">PDF Viewer</h2>
          <div id="pdfModalSubtitle" class="modal-subtitle"></div>
        </div>
        <button id="closePdfModal" class="btn" type="button">Back</button>
      </div>
      <div class="modal-body">
        <div class="pdf-list" id="pdfAttachmentTabs"></div>
        <div class="player-controls-bar">
          <div id="pdfActiveName" style="font-size:13.5px;font-weight:600;color:var(--text)"></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <a id="pdfOpenTabBtn" class="btn btn-primary" target="_blank" rel="noopener noreferrer">Open in New Tab</a>
            <a id="pdfDownloadBtn" class="btn btn-blue hidden" download target="_blank" rel="noopener noreferrer">Download PDF</a>
          </div>
        </div>
        <div class="pdf-frame-wrap" id="pdfFrameWrap">
          <iframe id="pdfIframe" title="PDF Document Viewer"></iframe>
        </div>
      </div>
    </div>
  </div>

  <script>
    (function () {
      'use strict';

      const ORIGINAL_API_ORIGIN = ${JSON.stringify(ORIGINAL_API_BASE)};
      const BATCHES_PER_PAGE = 24;
      const CLASSES_PER_PAGE = 30;

      const state = {
        batches: [],
        batchesLoaded: false,
        batchesInFlight: null,
        batchSearch: '',
        selectedCategory: 'ALL',
        selectedFaculty: 'ALL',
        batchPage: 1,

        currentBatchId: null,
        currentBatchMeta: null,
        detailsCache: new Map(),
        detailsInFlight: new Map(),
        classes: [],
        classSearch: '',
        resourceFilter: 'ALL',
        selectedTopic: 'ALL',
        selectedTeacher: 'ALL',
        groupByTopic: true,
        classPage: 1,

        hlsInstance: null,
        activeVideoSources: [],
        activeVideoIndex: 0,
        activePdfs: [],
        activePdfIndex: 0
      };

      const el = {
        brandHome: document.getElementById('brandHome'),
        refreshBtn: document.getElementById('refreshBtn'),
        homeView: document.getElementById('homeView'),
        detailsView: document.getElementById('detailsView'),
        totalBatchesCount: document.getElementById('totalBatchesCount'),
        filteredBatchesCount: document.getElementById('filteredBatchesCount'),
        batchSearchInput: document.getElementById('batchSearchInput'),
        clearBatchSearch: document.getElementById('clearBatchSearch'),
        facultyFilterSelect: document.getElementById('facultyFilterSelect'),
        categoryPills: document.getElementById('categoryPills'),
        batchesContainer: document.getElementById('batchesContainer'),
        batchesPagination: document.getElementById('batchesPagination'),

        backToHomeBtn: document.getElementById('backToHomeBtn'),
        detailsMetrics: document.getElementById('detailsMetrics'),
        detailsTitle: document.getElementById('detailsTitle'),
        detailsSub: document.getElementById('detailsSub'),
        classSearchInput: document.getElementById('classSearchInput'),
        clearClassSearch: document.getElementById('clearClassSearch'),
        topicFilterSelect: document.getElementById('topicFilterSelect'),
        teacherFilterSelect: document.getElementById('teacherFilterSelect'),
        resourceTabs: document.getElementById('resourceTabs'),
        groupByTopicBtn: document.getElementById('groupByTopicBtn'),
        classesContainer: document.getElementById('classesContainer'),
        classesPagination: document.getElementById('classesPagination'),

        videoModal: document.getElementById('videoModal'),
        videoModalTitle: document.getElementById('videoModalTitle'),
        videoModalSubtitle: document.getElementById('videoModalSubtitle'),
        closeVideoModal: document.getElementById('closeVideoModal'),
        videoEl: document.getElementById('videoEl'),
        videoLoadingOverlay: document.getElementById('videoLoadingOverlay'),
        videoErrorOverlay: document.getElementById('videoErrorOverlay'),
        videoErrorText: document.getElementById('videoErrorText'),
        retryVideoBtn: document.getElementById('retryVideoBtn'),
        openVideoExternalBtn: document.getElementById('openVideoExternalBtn'),
        togglePlayBtn: document.getElementById('togglePlayBtn'),
        fullscreenBtn: document.getElementById('fullscreenBtn'),
        videoOriginalLink: document.getElementById('videoOriginalLink'),
        qualitySelector: document.getElementById('qualitySelector'),

        pdfModal: document.getElementById('pdfModal'),
        pdfModalTitle: document.getElementById('pdfModalTitle'),
        pdfModalSubtitle: document.getElementById('pdfModalSubtitle'),
        closePdfModal: document.getElementById('closePdfModal'),
        pdfAttachmentTabs: document.getElementById('pdfAttachmentTabs'),
        pdfActiveName: document.getElementById('pdfActiveName'),
        pdfOpenTabBtn: document.getElementById('pdfOpenTabBtn'),
        pdfDownloadBtn: document.getElementById('pdfDownloadBtn'),
        pdfIframe: document.getElementById('pdfIframe')
      };

      function safeText(val, fallback) {
        if (val === null || val === undefined) return fallback || '';
        const s = String(val).trim();
        if (!s || s.toLowerCase() === 'null' || s.toLowerCase() === 'undefined') return fallback || '';
        return s;
      }

      function escapeHtml(str) {
        return String(str)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      function resolveOriginalUrl(url) {
        const clean = safeText(url);
        if (!clean) return '';
        if (/^https?:\\/\\//i.test(clean)) return clean;
        if (clean.startsWith('/')) return ORIGINAL_API_ORIGIN + clean;
        return ORIGINAL_API_ORIGIN + '/' + clean;
      }

      function isHttpUrl(url) {
        return /^https?:\\/\\//i.test(safeText(url));
      }

      function formatPrice(val) {
        const num = Number(val);
        if (!Number.isFinite(num) || num <= 0) return '';
        return '₹' + num.toLocaleString('en-IN');
      }

      function getBatchImageCandidates(batch) {
        const candidates = [];
        for (const field of ['banner', 'bannerSquare', 'thumbnail']) {
          const val = safeText(batch && batch[field]);
          if (val) {
            const resolved = resolveOriginalUrl(val);
            if (!candidates.includes(resolved)) candidates.push(resolved);
          }
        }
        return candidates;
      }

      function extractVideoSources(cls) {
        const sources = [];
        const seen = new Set();

        function addSource(entry) {
          if (!entry.playUrl) return;
          const key = entry.playUrl + '|' + entry.label;
          if (seen.has(key)) return;
          seen.add(key);
          sources.push(entry);
        }

        const mp4s = Array.isArray(cls.mp4Recordings) ? cls.mp4Recordings : [];
        for (const item of mp4s) {
          if (!item || typeof item !== 'object') continue;
          const rawUrl = safeText(item.rawUrl);
          const apiUrl = resolveOriginalUrl(item.url);
          const playUrl = isHttpUrl(rawUrl) ? rawUrl : apiUrl;
          if (!playUrl) continue;
          const fmt = safeText(item.format, 'mp4').toLowerCase();
          const sizeVal = Number(item.size);
          addSource({
            label: safeText(item.quality, 'MP4'),
            playUrl,
            originalUrl: apiUrl || playUrl,
            format: fmt,
            isHls: fmt === 'm3u8' || /\\.m3u8(\\?|$)/i.test(playUrl),
            sizeLabel: Number.isFinite(sizeVal) && sizeVal > 0 ? sizeVal.toFixed(1) + ' MB' : ''
          });
        }

        const rawVideo = safeText(cls.raw_video_link);
        const videoLink = resolveOriginalUrl(cls.video_link);
        if (isHttpUrl(rawVideo)) {
          const isHls = /\\.m3u8(\\?|$)/i.test(rawVideo);
          addSource({
            label: isHls ? 'Auto (HLS)' : 'Direct Stream',
            playUrl: rawVideo,
            originalUrl: videoLink || rawVideo,
            format: isHls ? 'm3u8' : 'mp4',
            isHls,
            sizeLabel: ''
          });
        }

        const qualities = Array.isArray(cls.qualities) ? cls.qualities : [];
        for (const q of qualities) {
          if (!q || typeof q !== 'object') continue;
          const label = safeText(q.quality, 'Stream');
          const resolved = resolveOriginalUrl(q.url);
          if (!resolved) continue;
          const fmt = safeText(q.format, '').toLowerCase();
          const isHls = fmt === 'm3u8' || /format=m3u8|\\.m3u8(\\?|$)/i.test(resolved);
          const alreadyHasQuality = sources.some(
            (s) => s.label.toLowerCase() === label.toLowerCase() || (isHls && s.isHls)
          );
          if (alreadyHasQuality) continue;
          const sizeVal = Number(q.size);
          addSource({
            label,
            playUrl: resolved,
            originalUrl: resolved,
            format: fmt || (isHls ? 'm3u8' : 'mp4'),
            isHls,
            sizeLabel: Number.isFinite(sizeVal) && sizeVal > 0 ? sizeVal.toFixed(1) + ' MB' : ''
          });
        }

        if (sources.length === 0 && videoLink) {
          const isHls = /format=m3u8|\\.m3u8(\\?|$)/i.test(videoLink);
          addSource({
            label: isHls ? 'HLS Stream' : 'Video',
            playUrl: videoLink,
            originalUrl: videoLink,
            format: isHls ? 'm3u8' : 'mp4',
            isHls,
            sizeLabel: ''
          });
        }

        return sources;
      }

      function isLikelyPdfUrl(url, materialType) {
        const u = safeText(url).toLowerCase();
        if (!u) return false;
        if (u.includes('/video?') || u.includes('.m3u8') || u.includes('.mp4')) return false;
        if (safeText(materialType).toUpperCase() === 'PDF') return true;
        return u.includes('/pdf') || u.includes('.pdf');
      }

      function extractPdfResources(cls) {
        const pdfs = [];
        const seen = new Set();

        function addPdf(name, url) {
          const resolved = resolveOriginalUrl(url);
          if (!resolved || seen.has(resolved)) return;
          seen.add(resolved);
          pdfs.push({
            name: safeText(name, 'Class Notes PDF'),
            url: resolved,
            canDownload: /\\.pdf(\\?|$)/i.test(resolved)
          });
        }

        if (Array.isArray(cls.class_pdfs)) {
          cls.class_pdfs.forEach((p, idx) => {
            if (p && typeof p === 'object' && safeText(p.url)) {
              addPdf(safeText(p.name, 'Attachment ' + (idx + 1)), p.url);
            }
          });
        }

        if (safeText(cls.pdf_link)) {
          addPdf(safeText(cls.title, 'Class PDF'), cls.pdf_link);
        }

        if (safeText(cls.file_link) && isLikelyPdfUrl(cls.file_link, cls.material_type)) {
          addPdf(safeText(cls.title, 'Attached PDF'), cls.file_link);
        }

        return pdfs;
      }

      async function fetchJson(url) {
        const res = await fetch(url, { headers: { Accept: 'application/json' } });
        let data = null;
        try {
          data = await res.json();
        } catch {
          throw new Error('Server returned invalid JSON.');
        }
        if (!res.ok) {
          throw new Error((data && data.error) || 'Request failed with status ' + res.status);
        }
        return data;
      }

      /* ---------- HOME: BATCHES ---------- */

      function renderBatchSkeletons() {
        let html = '<div class="batch-grid">';
        for (let i = 0; i < 8; i++) {
          html += '<div class="batch-card">' +
            '<div class="card-media skeleton"></div>' +
            '<div class="card-body">' +
              '<div class="skeleton" style="height:20px;width:85%"></div>' +
              '<div class="skeleton" style="height:14px;width:55%"></div>' +
              '<div class="skeleton" style="height:32px;width:100%"></div>' +
              '<div class="card-footer">' +
                '<div class="skeleton" style="height:20px;width:72px"></div>' +
                '<div class="skeleton" style="height:34px;width:104px"></div>' +
              '</div>' +
            '</div>' +
          '</div>';
        }
        html += '</div>';
        el.batchesContainer.innerHTML = html;
        el.batchesPagination.classList.add('hidden');
      }

      async function loadBatches(forceRefresh) {
        if (state.batchesInFlight) return state.batchesInFlight;
        if (state.batchesLoaded && !forceRefresh) return;

        el.refreshBtn.disabled = true;
        renderBatchSkeletons();

        state.batchesInFlight = (async () => {
          try {
            const payload = await fetchJson('/api/batches');
            const list = Array.isArray(payload && payload.data) ? payload.data : [];
            state.batches = list.filter((b) => b && typeof b === 'object' && safeText(b.id));
            state.batchesLoaded = true;
            state.batchPage = 1;
            populateBatchFilters();
            renderBatches();
          } catch (err) {
            el.totalBatchesCount.textContent = '--';
            el.filteredBatchesCount.textContent = '--';
            el.batchesContainer.innerHTML =
              '<div class="state-box error">' +
                '<h3 class="state-title">Unable to Load Live Batches</h3>' +
                '<p class="state-msg">' + escapeHtml(err.message || 'The course API could not be reached.') + '</p>' +
                '<button class="btn btn-primary" id="retryBatchesBtn" type="button">Retry</button>' +
              '</div>';
            const retryBtn = document.getElementById('retryBatchesBtn');
            if (retryBtn) retryBtn.addEventListener('click', () => loadBatches(true));
          } finally {
            state.batchesInFlight = null;
            el.refreshBtn.disabled = false;
          }
        })();

        return state.batchesInFlight;
      }

      function populateBatchFilters() {
        const categoryCounts = new Map();
        const faculties = new Set();

        for (const b of state.batches) {
          const cat = safeText(b.category, 'General');
          categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);
          const fac = safeText(b.faculty);
          if (fac) faculties.add(fac);
        }

        const sortedCats = Array.from(categoryCounts.entries()).sort((a, b) => b[1] - a[1]);
        let pillsHtml = '<button class="pill ' + (state.selectedCategory === 'ALL' ? 'active' : '') +
          '" data-cat="ALL" type="button">All (' + state.batches.length + ')</button>';

        for (const [cat, count] of sortedCats) {
          const active = state.selectedCategory === cat ? 'active' : '';
          pillsHtml += '<button class="pill ' + active + '" data-cat="' + escapeHtml(cat) +
            '" type="button">' + escapeHtml(cat) + ' (' + count + ')</button>';
        }
        el.categoryPills.innerHTML = pillsHtml;

        const sortedFaculties = Array.from(faculties).sort((a, b) => a.localeCompare(b));
        let facHtml = '<option value="ALL">All Faculties (' + sortedFaculties.length + ')</option>';
        for (const f of sortedFaculties) {
          const sel = state.selectedFaculty === f ? ' selected' : '';
          facHtml += '<option value="' + escapeHtml(f) + '"' + sel + '>' + escapeHtml(f) + '</option>';
        }
        el.facultyFilterSelect.innerHTML = facHtml;
      }

      function getFilteredBatches() {
        const q = state.batchSearch.trim().toLowerCase();
        return state.batches.filter((b) => {
          const cat = safeText(b.category, 'General');
          const fac = safeText(b.faculty);
          if (state.selectedCategory !== 'ALL' && cat !== state.selectedCategory) return false;
          if (state.selectedFaculty !== 'ALL' && fac !== state.selectedFaculty) return false;
          if (q) {
            const hay = (
              safeText(b.title) + ' ' +
              cat + ' ' +
              fac + ' ' +
              safeText(b.description) + ' ' +
              safeText(b.id)
            ).toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
      }

      function renderBatches() {
        el.totalBatchesCount.textContent = String(state.batches.length);
        const filtered = getFilteredBatches();
        el.filteredBatchesCount.textContent = String(filtered.length);

        if (filtered.length === 0) {
          el.batchesContainer.innerHTML =
            '<div class="state-box">' +
              '<h3 class="state-title">No Matching Batches</h3>' +
              '<p class="state-msg">Try clearing your search query or switching category and faculty filters.</p>' +
              '<button class="btn" id="resetBatchFiltersBtn" type="button">Reset Filters</button>' +
            '</div>';
          el.batchesPagination.classList.add('hidden');
          const btn = document.getElementById('resetBatchFiltersBtn');
          if (btn) btn.addEventListener('click', () => {
            state.batchSearch = '';
            state.selectedCategory = 'ALL';
            state.selectedFaculty = 'ALL';
            state.batchPage = 1;
            el.batchSearchInput.value = '';
            el.clearBatchSearch.classList.remove('visible');
            populateBatchFilters();
            renderBatches();
          });
          return;
        }

        const totalPages = Math.max(1, Math.ceil(filtered.length / BATCHES_PER_PAGE));
        if (state.batchPage > totalPages) state.batchPage = totalPages;
        const start = (state.batchPage - 1) * BATCHES_PER_PAGE;
        const pageItems = filtered.slice(start, start + BATCHES_PER_PAGE);

        const cardsHtml = pageItems.map((b) => {
          const id = safeText(b.id);
          const title = safeText(b.title, 'Untitled Batch');
          const category = safeText(b.category);
          const faculty = safeText(b.faculty);
          const validity = safeText(b.validity);
          const desc = safeText(b.description);
          const imgs = getBatchImageCandidates(b);
          const price = formatPrice(b.price);
          const discountPrice = formatPrice(b.discountPrice);

          let priceHtml = '';
          if (discountPrice && price && discountPrice !== price) {
            priceHtml = '<div class="price-box"><span class="price-current">' + escapeHtml(discountPrice) +
              '</span><span class="price-original">' + escapeHtml(price) + '</span></div>';
          } else if (discountPrice || price) {
            priceHtml = '<div class="price-box"><span class="price-current">' + escapeHtml(discountPrice || price) + '</span></div>';
          } else {
            priceHtml = '<div class="price-box"><span style="font-size:12px;color:var(--text-subtle)">Live Batch</span></div>';
          }

          const mediaHtml = imgs.length > 0
            ? '<img src="' + escapeHtml(imgs[0]) + '" data-fallbacks="' + escapeHtml(JSON.stringify(imgs.slice(1))) +
              '" data-title="' + escapeHtml(title) + '" alt="' + escapeHtml(title) + '" loading="lazy" decoding="async" />'
            : '<div class="card-media-fallback">PRIME GHOST<span>' + escapeHtml(title) + '</span></div>';

          const metaParts = [];
          if (faculty) metaParts.push('<span class="card-meta-item">Faculty: ' + escapeHtml(faculty) + '</span>');
          if (validity) metaParts.push('<span class="card-meta-item">Validity: ' + escapeHtml(validity) + '</span>');

          return (
            '<article class="batch-card">' +
              '<div class="card-media">' +
                mediaHtml +
                (category ? '<span class="card-badge">' + escapeHtml(category) + '</span>' : '') +
              '</div>' +
              '<div class="card-body">' +
                '<h2 class="card-title">' + escapeHtml(title) + '</h2>' +
                (metaParts.length ? '<div class="card-meta">' + metaParts.join('') + '</div>' : '') +
                (desc ? '<p class="card-desc">' + escapeHtml(desc) + '</p>' : '') +
                '<div class="card-footer">' +
                  priceHtml +
                  '<button class="btn btn-primary open-batch-btn" data-batch-id="' + escapeHtml(id) + '" type="button">Open Batch</button>' +
                '</div>' +
              '</div>' +
            '</article>'
          );
        }).join('');

        el.batchesContainer.innerHTML = '<div class="batch-grid">' + cardsHtml + '</div>';

        // Attach image fallback handlers cleanly
        el.batchesContainer.querySelectorAll('img[data-fallbacks]').forEach((img) => {
          img.addEventListener('error', function onImgErr() {
            let fallbacks = [];
            try { fallbacks = JSON.parse(img.getAttribute('data-fallbacks') || '[]'); } catch {}
            if (fallbacks.length > 0) {
              const nextSrc = fallbacks.shift();
              img.setAttribute('data-fallbacks', JSON.stringify(fallbacks));
              img.src = nextSrc;
            } else {
              img.removeEventListener('error', onImgErr);
              const fallbackDiv = document.createElement('div');
              fallbackDiv.className = 'card-media-fallback';
              fallbackDiv.innerHTML = 'PRIME GHOST<span>' + escapeHtml(img.getAttribute('data-title') || '') + '</span>';
              img.replaceWith(fallbackDiv);
            }
          });
        });

        renderPagination(
          el.batchesPagination,
          state.batchPage,
          totalPages,
          filtered.length,
          BATCHES_PER_PAGE,
          (newPage) => {
            state.batchPage = newPage;
            renderBatches();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        );
      }

      /* ---------- BATCH DETAILS ---------- */

      function renderDetailsSkeletons() {
        let html = '<div class="class-list">';
        for (let i = 0; i < 6; i++) {
          html += '<div class="class-row">' +
            '<div style="flex:1;display:flex;flex-direction:column;gap:8px">' +
              '<div class="skeleton" style="height:18px;width:68%"></div>' +
              '<div class="skeleton" style="height:14px;width:42%"></div>' +
            '</div>' +
            '<div style="display:flex;gap:8px">' +
              '<div class="skeleton" style="height:34px;width:94px"></div>' +
              '<div class="skeleton" style="height:34px;width:82px"></div>' +
            '</div>' +
          '</div>';
        }
        html += '</div>';
        el.classesContainer.innerHTML = html;
        el.classesPagination.classList.add('hidden');
      }

      async function openBatch(batchId, forceRefresh) {
        const cleanId = safeText(batchId);
        if (!cleanId) return;

        state.currentBatchId = cleanId;
        state.currentBatchMeta = state.batches.find((b) => safeText(b.id) === cleanId) || null;
        state.classSearch = '';
        state.resourceFilter = 'ALL';
        state.selectedTopic = 'ALL';
        state.selectedTeacher = 'ALL';
        state.classPage = 1;

        el.classSearchInput.value = '';
        el.clearClassSearch.classList.remove('visible');
        updateResourceTabUI();

        el.homeView.classList.add('hidden');
        el.detailsView.classList.remove('hidden');

        if (window.location.hash !== '#batch/' + encodeURIComponent(cleanId)) {
          window.location.hash = 'batch/' + encodeURIComponent(cleanId);
        }

        el.detailsTitle.textContent = safeText(state.currentBatchMeta && state.currentBatchMeta.title, cleanId);
        el.detailsSub.innerHTML = '';
        el.detailsMetrics.innerHTML = '';

        if (!forceRefresh && state.detailsCache.has(cleanId)) {
          applyBatchDetails(state.detailsCache.get(cleanId));
          return;
        }

        if (state.detailsInFlight.has(cleanId)) {
          return state.detailsInFlight.get(cleanId);
        }

        el.refreshBtn.disabled = true;
        renderDetailsSkeletons();

        const reqPromise = (async () => {
          try {
            const payload = await fetchJson('/api/details?course_id=' + encodeURIComponent(cleanId));
            state.detailsCache.set(cleanId, payload);
            if (state.currentBatchId === cleanId) {
              applyBatchDetails(payload);
            }
          } catch (err) {
            if (state.currentBatchId === cleanId) {
              el.classesContainer.innerHTML =
                '<div class="state-box error">' +
                  '<h3 class="state-title">Failed to Load Batch Details</h3>' +
                  '<p class="state-msg">' + escapeHtml(err.message || 'Unable to load classes for this batch.') + '</p>' +
                  '<button class="btn btn-primary" id="retryDetailsBtn" type="button">Retry</button>' +
                '</div>';
              const retryBtn = document.getElementById('retryDetailsBtn');
              if (retryBtn) retryBtn.addEventListener('click', () => openBatch(cleanId, true));
            }
          } finally {
            state.detailsInFlight.delete(cleanId);
            el.refreshBtn.disabled = false;
          }
        })();

        state.detailsInFlight.set(cleanId, reqPromise);
        return reqPromise;
      }

      function applyBatchDetails(payload) {
        const dataObj = (payload && payload.data && typeof payload.data === 'object') ? payload.data : {};
        const batchInfo = (dataObj.batchInfo && typeof dataObj.batchInfo === 'object') ? dataObj.batchInfo : {};
        const rawClasses = Array.isArray(dataObj.classes)
          ? dataObj.classes
          : (Array.isArray(payload && payload.data) ? payload.data : []);

        const normalizedClasses = rawClasses
          .filter((c) => c && typeof c === 'object')
          .map((c, idx) => {
            const videos = extractVideoSources(c);
            const pdfs = extractPdfResources(c);
            return {
              _idx: idx,
              id: safeText(c.id, 'class-' + idx),
              title: safeText(c.title, 'Class ' + (idx + 1)),
              topic: safeText(c.topic, 'General'),
              teacher: safeText(c.teacher, 'Faculty'),
              duration: safeText(c.duration),
              materialType: safeText(c.material_type),
              isLive: Boolean(c.isLive),
              videos,
              pdfs
            };
          });

        state.classes = normalizedClasses;

        const title = safeText(batchInfo.title) || safeText(state.currentBatchMeta && state.currentBatchMeta.title) || state.currentBatchId;
        const faculty = safeText(state.currentBatchMeta && state.currentBatchMeta.faculty) || safeText(batchInfo.faculty);
        const category = safeText(batchInfo.category) || safeText(state.currentBatchMeta && state.currentBatchMeta.category);
        const validity = safeText(batchInfo.validity) || safeText(state.currentBatchMeta && state.currentBatchMeta.validity);

        el.detailsTitle.textContent = title;
        const subParts = [];
        if (faculty) subParts.push('<span>Faculty: <strong>' + escapeHtml(faculty) + '</strong></span>');
        if (category) subParts.push('<span>Category: <strong>' + escapeHtml(category) + '</strong></span>');
        if (validity) subParts.push('<span>Validity: <strong>' + escapeHtml(validity) + '</strong></span>');
        el.detailsSub.innerHTML = subParts.join('');

        const totalPdfs = normalizedClasses.reduce((acc, c) => acc + c.pdfs.length, 0);
        const topicsSet = new Set(normalizedClasses.map((c) => c.topic));
        const teachersSet = new Set(normalizedClasses.map((c) => c.teacher));

        el.detailsMetrics.innerHTML =
          '<div class="metric-chip"><span class="metric-label">Classes</span><span class="metric-value accent">' + normalizedClasses.length + '</span></div>' +
          '<div class="metric-chip"><span class="metric-label">PDFs</span><span class="metric-value green">' + totalPdfs + '</span></div>' +
          '<div class="metric-chip"><span class="metric-label">Topics</span><span class="metric-value blue">' + topicsSet.size + '</span></div>' +
          '<div class="metric-chip"><span class="metric-label">Teachers</span><span class="metric-value">' + teachersSet.size + '</span></div>';

        const topicCounts = new Map();
        const teacherCounts = new Map();
        for (const c of normalizedClasses) {
          topicCounts.set(c.topic, (topicCounts.get(c.topic) || 0) + 1);
          teacherCounts.set(c.teacher, (teacherCounts.get(c.teacher) || 0) + 1);
        }

        let topicHtml = '<option value="ALL">All Topics (' + topicCounts.size + ')</option>';
        for (const [t, count] of Array.from(topicCounts.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
          topicHtml += '<option value="' + escapeHtml(t) + '">' + escapeHtml(t) + ' (' + count + ')</option>';
        }
        el.topicFilterSelect.innerHTML = topicHtml;

        let teacherHtml = '<option value="ALL">All Teachers (' + teacherCounts.size + ')</option>';
        for (const [t, count] of Array.from(teacherCounts.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
          teacherHtml += '<option value="' + escapeHtml(t) + '">' + escapeHtml(t) + ' (' + count + ')</option>';
        }
        el.teacherFilterSelect.innerHTML = teacherHtml;

        renderClasses();
      }

      function getFilteredClasses() {
        const q = state.classSearch.trim().toLowerCase();
        return state.classes.filter((c) => {
          if (state.resourceFilter === 'VIDEOS' && c.videos.length === 0) return false;
          if (state.resourceFilter === 'PDFS' && c.pdfs.length === 0) return false;
          if (state.selectedTopic !== 'ALL' && c.topic !== state.selectedTopic) return false;
          if (state.selectedTeacher !== 'ALL' && c.teacher !== state.selectedTeacher) return false;
          if (q) {
            const pdfNames = c.pdfs.map((p) => p.name).join(' ');
            const hay = (c.title + ' ' + c.topic + ' ' + c.teacher + ' ' + pdfNames).toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
      }

      function buildClassRowHtml(c) {
        const hasVideo = c.videos.length > 0;
        const hasPdf = c.pdfs.length > 0;

        const tags = [
          '<span class="tag topic">' + escapeHtml(c.topic) + '</span>',
          '<span class="tag">' + escapeHtml(c.teacher) + '</span>'
        ];
        if (c.duration) tags.push('<span class="tag">' + escapeHtml(c.duration) + '</span>');
        if (hasVideo) {
          tags.push('<span class="tag video">' + c.videos.length + ' Video ' + (c.videos.length === 1 ? 'Stream' : 'Qualities') + '</span>');
        } else {
          tags.push('<span class="tag muted">No Video</span>');
        }
        if (hasPdf) {
          tags.push('<span class="tag pdf">' + c.pdfs.length + ' ' + (c.pdfs.length === 1 ? 'PDF' : 'PDFs') + '</span>');
        } else {
          tags.push('<span class="tag muted">No PDF</span>');
        }

        const actions = [];
        if (hasVideo) {
          actions.push('<button class="btn btn-primary play-video-btn" data-class-idx="' + c._idx + '" type="button">Watch Video</button>');
        } else {
          actions.push('<button class="btn" disabled type="button">Video Unavailable</button>');
        }

        if (hasPdf) {
          actions.push(
            '<button class="btn btn-blue open-pdf-btn" data-class-idx="' + c._idx + '" type="button">' +
              (c.pdfs.length > 1 ? 'PDFs (' + c.pdfs.length + ')' : 'Open PDF') +
            '</button>'
          );
        } else {
          actions.push('<button class="btn" disabled type="button">No PDF</button>');
        }

        return (
          '<div class="class-row">' +
            '<div class="class-info">' +
              '<h3 class="class-title">' + escapeHtml(c.title) + '</h3>' +
              '<div class="class-tags">' + tags.join('') + '</div>' +
            '</div>' +
            '<div class="class-actions">' + actions.join('') + '</div>' +
          '</div>'
        );
      }

      function renderClasses() {
        if (state.classes.length === 0) {
          el.classesContainer.innerHTML =
            '<div class="state-box">' +
              '<h3 class="state-title">No Classes Available Yet</h3>' +
              '<p class="state-msg">The live API returned an empty class list for this batch.</p>' +
            '</div>';
          el.classesPagination.classList.add('hidden');
          return;
        }

        const filtered = getFilteredClasses();
        if (filtered.length === 0) {
          el.classesContainer.innerHTML =
            '<div class="state-box">' +
              '<h3 class="state-title">No Matching Classes</h3>' +
              '<p class="state-msg">No classes match your current search or filter selection.</p>' +
              '<button class="btn" id="resetClassFiltersBtn" type="button">Reset Filters</button>' +
            '</div>';
          el.classesPagination.classList.add('hidden');
          const btn = document.getElementById('resetClassFiltersBtn');
          if (btn) btn.addEventListener('click', () => {
            state.classSearch = '';
            state.resourceFilter = 'ALL';
            state.selectedTopic = 'ALL';
            state.selectedTeacher = 'ALL';
            state.classPage = 1;
            el.classSearchInput.value = '';
            el.clearClassSearch.classList.remove('visible');
            el.topicFilterSelect.value = 'ALL';
            el.teacherFilterSelect.value = 'ALL';
            updateResourceTabUI();
            renderClasses();
          });
          return;
        }

        const totalPages = Math.max(1, Math.ceil(filtered.length / CLASSES_PER_PAGE));
        if (state.classPage > totalPages) state.classPage = totalPages;
        const start = (state.classPage - 1) * CLASSES_PER_PAGE;
        const pageItems = filtered.slice(start, start + CLASSES_PER_PAGE);

        if (state.groupByTopic) {
          const groups = new Map();
          for (const c of pageItems) {
            if (!groups.has(c.topic)) groups.set(c.topic, []);
            groups.get(c.topic).push(c);
          }
          let html = '';
          for (const [topic, items] of groups.entries()) {
            html +=
              '<div class="topic-section">' +
                '<div class="topic-heading">' +
                  '<span>' + escapeHtml(topic) + '</span>' +
                  '<span class="topic-count">' + items.length + ' ' + (items.length === 1 ? 'class' : 'classes') + '</span>' +
                '</div>' +
                '<div class="class-list">' + items.map(buildClassRowHtml).join('') + '</div>' +
              '</div>';
          }
          el.classesContainer.innerHTML = html;
        } else {
          el.classesContainer.innerHTML = '<div class="class-list">' + pageItems.map(buildClassRowHtml).join('') + '</div>';
        }

        renderPagination(
          el.classesPagination,
          state.classPage,
          totalPages,
          filtered.length,
          CLASSES_PER_PAGE,
          (newPage) => {
            state.classPage = newPage;
            renderClasses();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        );
      }

      function renderPagination(container, page, totalPages, totalItems, perPage, onPageChange) {
        if (totalPages <= 1) {
          container.classList.add('hidden');
          container.innerHTML = '';
          return;
        }
        const from = (page - 1) * perPage + 1;
        const to = Math.min(totalItems, page * perPage);
        container.classList.remove('hidden');
        container.innerHTML =
          '<div class="pagination-info">Showing <strong>' + from + '–' + to + '</strong> of <strong>' + totalItems + '</strong> (Page ' + page + ' of ' + totalPages + ')</div>' +
          '<div class="pagination-btns">' +
            '<button class="btn" id="pgPrev" type="button"' + (page <= 1 ? ' disabled' : '') + '>Previous</button>' +
            '<button class="btn" id="pgNext" type="button"' + (page >= totalPages ? ' disabled' : '') + '>Next</button>' +
          '</div>';

        const prev = container.querySelector('#pgPrev');
        const next = container.querySelector('#pgNext');
        if (prev) prev.addEventListener('click', () => onPageChange(page - 1));
        if (next) next.addEventListener('click', () => onPageChange(page + 1));
      }

      /* ---------- VIDEO PLAYER ---------- */

      function destroyHls() {
        if (state.hlsInstance) {
          try { state.hlsInstance.destroy(); } catch {}
          state.hlsInstance = null;
        }
      }

      function showVideoLoading(visible) {
        el.videoLoadingOverlay.classList.toggle('visible', Boolean(visible));
      }

      function showVideoError(message, originalUrl) {
        showVideoLoading(false);
        el.videoErrorText.textContent = message || 'This video stream could not be played in the browser.';
        if (originalUrl) {
          el.openVideoExternalBtn.href = originalUrl;
          el.openVideoExternalBtn.classList.remove('hidden');
        } else {
          el.openVideoExternalBtn.classList.add('hidden');
        }
        el.videoErrorOverlay.classList.add('visible');
      }

      function loadVideoQuality(index, resumeTime) {
        const srcObj = state.activeVideoSources[index];
        if (!srcObj) {
          showVideoError('No playable video source was returned for this class.');
          return;
        }

        state.activeVideoIndex = index;
        el.videoErrorOverlay.classList.remove('visible');
        showVideoLoading(true);
        el.videoOriginalLink.href = srcObj.originalUrl || srcObj.playUrl;

        // Highlight active quality button
        el.qualitySelector.querySelectorAll('.quality-btn').forEach((btn, i) => {
          btn.classList.toggle('active', i === index);
        });

        destroyHls();
        el.videoEl.pause();
        el.videoEl.removeAttribute('src');
        el.videoEl.load();

        const seekTo = typeof resumeTime === 'number' && Number.isFinite(resumeTime) && resumeTime > 0 ? resumeTime : 0;

        if (srcObj.isHls) {
          if (window.Hls && window.Hls.isSupported()) {
            const hls = new window.Hls({ enableWorker: true, lowLatencyMode: false });
            state.hlsInstance = hls;
            hls.loadSource(srcObj.playUrl);
            hls.attachMedia(el.videoEl);
            hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
              showVideoLoading(false);
              if (seekTo > 0) el.videoEl.currentTime = seekTo;
              el.videoEl.play().catch(() => {});
            });
            hls.on(window.Hls.Events.ERROR, (_ev, data) => {
              if (data && data.fatal) {
                destroyHls();
                showVideoError(
                  'HLS stream could not be loaded (' + (data.details || 'network/format error') + '). Try selecting an MP4 quality below or open the original URL.',
                  srcObj.originalUrl
                );
              }
            });
          } else if (el.videoEl.canPlayType('application/vnd.apple.mpegurl')) {
            el.videoEl.src = srcObj.playUrl;
            el.videoEl.addEventListener('loadedmetadata', function onMeta() {
              el.videoEl.removeEventListener('loadedmetadata', onMeta);
              showVideoLoading(false);
              if (seekTo > 0) el.videoEl.currentTime = seekTo;
              el.videoEl.play().catch(() => {});
            });
          } else {
            showVideoError('Your browser does not support HLS playback. Please choose an MP4 quality.', srcObj.originalUrl);
          }
        } else {
          el.videoEl.src = srcObj.playUrl;
          el.videoEl.addEventListener('loadedmetadata', function onMeta() {
            el.videoEl.removeEventListener('loadedmetadata', onMeta);
            showVideoLoading(false);
            if (seekTo > 0) el.videoEl.currentTime = seekTo;
            el.videoEl.play().catch(() => {});
          });
        }
      }

      function openVideoModal(cls) {
        state.activeVideoSources = cls.videos || [];
        state.activeVideoIndex = 0;

        el.videoModalTitle.textContent = cls.title;
        el.videoModalSubtitle.textContent = cls.topic + ' • ' + cls.teacher;
        el.qualitySelector.innerHTML = state.activeVideoSources.map((s, idx) => {
          const extra = s.sizeLabel ? ' (' + s.sizeLabel + ')' : '';
          return '<button class="quality-btn ' + (idx === 0 ? 'active' : '') + '" data-q-idx="' + idx + '" type="button">' +
            escapeHtml(s.label + extra) + '</button>';
        }).join('');

        el.videoModal.classList.add('open');
        document.body.style.overflow = 'hidden';
        loadVideoQuality(0, 0);
      }

      function closeVideoModal() {
        destroyHls();
        el.videoEl.pause();
        el.videoEl.removeAttribute('src');
        el.videoEl.load();
        el.videoModal.classList.remove('open');
        document.body.style.overflow = '';
      }

      /* ---------- PDF VIEWER ---------- */

      function selectPdfAttachment(index) {
        const pdf = state.activePdfs[index];
        if (!pdf) return;
        state.activePdfIndex = index;

        el.pdfAttachmentTabs.querySelectorAll('.quality-btn').forEach((btn, i) => {
          btn.classList.toggle('active', i === index);
        });

        el.pdfActiveName.textContent = pdf.name;
        el.pdfOpenTabBtn.href = pdf.url;
        if (pdf.canDownload) {
          el.pdfDownloadBtn.href = pdf.url;
          el.pdfDownloadBtn.classList.remove('hidden');
        } else {
          el.pdfDownloadBtn.classList.add('hidden');
        }
        el.pdfIframe.src = pdf.url;
      }

      function openPdfModal(cls) {
        state.activePdfs = cls.pdfs || [];
        if (state.activePdfs.length === 0) return;

        el.pdfModalTitle.textContent = cls.title;
        el.pdfModalSubtitle.textContent = state.activePdfs.length + ' PDF ' + (state.activePdfs.length === 1 ? 'Attachment' : 'Attachments');

        el.pdfAttachmentTabs.innerHTML = state.activePdfs.map((p, idx) =>
          '<button class="quality-btn ' + (idx === 0 ? 'active' : '') + '" data-pdf-idx="' + idx + '" type="button">' +
            escapeHtml((idx + 1) + '. ' + p.name) +
          '</button>'
        ).join('');

        el.pdfModal.classList.add('open');
        document.body.style.overflow = 'hidden';
        selectPdfAttachment(0);
      }

      function closePdfModal() {
        el.pdfIframe.src = 'about:blank';
        el.pdfModal.classList.remove('open');
        document.body.style.overflow = '';
      }

      /* ---------- NAVIGATION & EVENTS ---------- */

      function goHome() {
        state.currentBatchId = null;
        el.detailsView.classList.add('hidden');
        el.homeView.classList.remove('hidden');
        if (window.location.hash) {
          history.replaceState(null, '', window.location.pathname + window.location.search);
        }
      }

      function updateResourceTabUI() {
        el.resourceTabs.querySelectorAll('.tab-btn').forEach((btn) => {
          btn.classList.toggle('active', btn.getAttribute('data-filter') === state.resourceFilter);
        });
      }

      async function handleRouteFromHash() {
        const hash = window.location.hash || '';
        const match = hash.match(/^#batch\\/(.+)$/);
        if (match && match[1]) {
          const courseId = decodeURIComponent(match[1]);
          if (!state.batchesLoaded) {
            await loadBatches(false);
          }
          openBatch(courseId, false);
        } else {
          goHome();
          if (!state.batchesLoaded) {
            loadBatches(false);
          }
        }
      }

      // Bindings
      el.brandHome.addEventListener('click', goHome);
      el.brandHome.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goHome(); }
      });

      el.backToHomeBtn.addEventListener('click', goHome);

      el.refreshBtn.addEventListener('click', () => {
        if (state.currentBatchId) {
          openBatch(state.currentBatchId, true);
        } else {
          loadBatches(true);
        }
      });

      el.batchSearchInput.addEventListener('input', (e) => {
        state.batchSearch = e.target.value;
        state.batchPage = 1;
        el.clearBatchSearch.classList.toggle('visible', Boolean(state.batchSearch));
        renderBatches();
      });

      el.clearBatchSearch.addEventListener('click', () => {
        state.batchSearch = '';
        state.batchPage = 1;
        el.batchSearchInput.value = '';
        el.clearBatchSearch.classList.remove('visible');
        renderBatches();
      });

      el.facultyFilterSelect.addEventListener('change', (e) => {
        state.selectedFaculty = e.target.value;
        state.batchPage = 1;
        renderBatches();
      });

      el.categoryPills.addEventListener('click', (e) => {
        const btn = e.target.closest('.pill');
        if (!btn) return;
        state.selectedCategory = btn.getAttribute('data-cat') || 'ALL';
        state.batchPage = 1;
        el.categoryPills.querySelectorAll('.pill').forEach((p) => p.classList.toggle('active', p === btn));
        renderBatches();
      });

      el.batchesContainer.addEventListener('click', (e) => {
        const btn = e.target.closest('.open-batch-btn');
        if (!btn) return;
        const id = btn.getAttribute('data-batch-id');
        if (id) openBatch(id, false);
      });

      el.classSearchInput.addEventListener('input', (e) => {
        state.classSearch = e.target.value;
        state.classPage = 1;
        el.clearClassSearch.classList.toggle('visible', Boolean(state.classSearch));
        renderClasses();
      });

      el.clearClassSearch.addEventListener('click', () => {
        state.classSearch = '';
        state.classPage = 1;
        el.classSearchInput.value = '';
        el.clearClassSearch.classList.remove('visible');
        renderClasses();
      });

      el.topicFilterSelect.addEventListener('change', (e) => {
        state.selectedTopic = e.target.value;
        state.classPage = 1;
        renderClasses();
      });

      el.teacherFilterSelect.addEventListener('change', (e) => {
        state.selectedTeacher = e.target.value;
        state.classPage = 1;
        renderClasses();
      });

      el.resourceTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('.tab-btn');
        if (!btn) return;
        state.resourceFilter = btn.getAttribute('data-filter') || 'ALL';
        state.classPage = 1;
        updateResourceTabUI();
        renderClasses();
      });

      el.groupByTopicBtn.addEventListener('click', () => {
        state.groupByTopic = !state.groupByTopic;
        el.groupByTopicBtn.setAttribute('aria-pressed', String(state.groupByTopic));
        el.groupByTopicBtn.textContent = 'Grouped by Topic: ' + (state.groupByTopic ? 'ON' : 'OFF');
        renderClasses();
      });

      el.classesContainer.addEventListener('click', (e) => {
        const playBtn = e.target.closest('.play-video-btn');
        if (playBtn) {
          const idx = Number(playBtn.getAttribute('data-class-idx'));
          const cls = state.classes.find((c) => c._idx === idx);
          if (cls) openVideoModal(cls);
          return;
        }
        const pdfBtn = e.target.closest('.open-pdf-btn');
        if (pdfBtn) {
          const idx = Number(pdfBtn.getAttribute('data-class-idx'));
          const cls = state.classes.find((c) => c._idx === idx);
          if (cls) openPdfModal(cls);
        }
      });

      // Video events
      el.closeVideoModal.addEventListener('click', closeVideoModal);
      el.videoModal.addEventListener('click', (e) => {
        if (e.target === el.videoModal) closeVideoModal();
      });
      el.qualitySelector.addEventListener('click', (e) => {
        const btn = e.target.closest('.quality-btn');
        if (!btn) return;
        const idx = Number(btn.getAttribute('data-q-idx'));
        if (Number.isFinite(idx) && idx !== state.activeVideoIndex) {
          loadVideoQuality(idx, el.videoEl.currentTime || 0);
        }
      });
      el.retryVideoBtn.addEventListener('click', () => {
        loadVideoQuality(state.activeVideoIndex, el.videoEl.currentTime || 0);
      });
      el.togglePlayBtn.addEventListener('click', () => {
        if (el.videoEl.paused) el.videoEl.play().catch(() => {});
        else el.videoEl.pause();
      });
      el.fullscreenBtn.addEventListener('click', () => {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        } else if (el.videoEl.requestFullscreen) {
          el.videoEl.requestFullscreen().catch(() => {});
        } else if (el.videoEl.webkitEnterFullscreen) {
          el.videoEl.webkitEnterFullscreen();
        }
      });
      el.videoEl.addEventListener('waiting', () => showVideoLoading(true));
      el.videoEl.addEventListener('playing', () => showVideoLoading(false));
      el.videoEl.addEventListener('canplay', () => showVideoLoading(false));
      el.videoEl.addEventListener('error', () => {
        const current = state.activeVideoSources[state.activeVideoIndex];
        if (!current) return;
        showVideoError(
          'Unable to play this media stream directly. Try another quality or open the original API URL.',
          current.originalUrl
        );
      });

      // PDF events
      el.closePdfModal.addEventListener('click', closePdfModal);
      el.pdfModal.addEventListener('click', (e) => {
        if (e.target === el.pdfModal) closePdfModal();
      });
      el.pdfAttachmentTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('.quality-btn');
        if (!btn) return;
        const idx = Number(btn.getAttribute('data-pdf-idx'));
        if (Number.isFinite(idx)) selectPdfAttachment(idx);
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (el.videoModal.classList.contains('open')) closeVideoModal();
          if (el.pdfModal.classList.contains('open')) closePdfModal();
        }
      });

      window.addEventListener('hashchange', handleRouteFromHash);
      handleRouteFromHash();
    })();
  </script>
</body>
</html>`;

async function handler(req, res) {
  const host = (req.headers && req.headers.host) || 'localhost';
  const urlObj = new URL(req.url || '/', `http://${host}`);
  const pathname = urlObj.pathname;

  if (pathname === '/api/batches') {
    return handleBatches(req, res);
  }

  if (pathname === '/api/details') {
    return handleDetails(req, res, urlObj);
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { success: false, error: 'Method not allowed.' });
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer-when-downgrade');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
  if (req.method === 'HEAD') {
    return res.end();
  }
  return res.end(HTML_PAGE);
}

module.exports = handler;

if (require.main === module) {
  const http = require('http');
  const port = Number(process.env.PORT) || 3000;
  const server = http.createServer((req, res) => {
    handler(req, res).catch(() => {
      sendJson(res, 500, { success: false, error: 'Internal server error.' });
    });
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`PRIME GHOST Live Course Library listening on http://127.0.0.1:${port}`);
  });
}
