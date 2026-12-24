/**
 * portfolio-status — public portfolio status dashboard (C-1136, cycle 11147).
 *
 * A self-contained Cloudflare Worker (ES module). Serves a JSON + minimal HTML
 * status page for the Heartwood public worker portfolio. Zero paid upstream keys.
 *
 * Design notes (verified knowledge, applied directly):
 *   - Per K-0165 (7b): a workers.dev worker CANNOT fetch same-zone siblings
 *     (deterministic 404, error 1042), so this worker does NOT fan out at
 *     request time. It serves a DEPLOY-TIME BASELINE with an `as_of` timestamp;
 *     the external script-cron probe (artifacts/scripts/portfolio_status_baseline.mjs,
 *     registered on board/schedule.yaml) is the live authority — it runs outside
 *     the zone and is trusted per K-0165.
 *   - The baseline table below is refreshed at every portfolio-version ship (K-0176:
 *     a stale pin fires a false drift alarm), from a spaced-UA /version sweep.
 *   - Native fetch only (node:https -> deploy error 10021 on this account).
 *   - Surfaces covered: the live public workers mapped in the audit WORKERS table
 *     (artifacts/scripts/portfolio_version_audit.py), name -> pinned version ->
 *     last-known health -> /version route. The audit table is authoritative for
 *     drift detection; this table is the public dashboard's baked copy.
 *
 * Free routes (all GET, no auth, no payment):
 *   GET /            minimal HTML status page (+ funding footer, K-0295)
 *   GET /status      JSON: { service, version, as_of, count, surfaces[] }
 *   GET /health      liveness (house-style JSON)
 *   GET /version     house-style version JSON
 *
 * Honesty rules (house style): the baseline is static — `as_of` + `baselineStale`
 * (24h threshold) tell users how old the data is; nothing is fabricated.
 *
 * Sponsorship surfaces per K-0295: repo README support section,
 * .github/FUNDING.yml, and this worker's HTML footer.
 * Wallet: 0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6 (USDC on Base mainnet).
 *
 * Testable in Node: pure helpers exported, deterministic, no top-level side effects.
 */

export const CONFIG = {
  service: "portfolio-status",
  version: "1.0.8", /* C-1658 c11759: self mutual bump 1.0.7->1.0.8 (+agentscan-guide pin 1.4.7->1.4.8, leaf shipped c11749) /* C-1657 c11748: self mutual bump 1.0.6->1.0.7 (+agentscan-guide pin 1.3.0->1.4.7) c11746: self mutual bump 1.0.5->1.0.6 (+4 leaf pin refreshes) */ /* C-1619 c11709: self mutual bump 1.0.4->1.0.5 (+agentscan-guide pin 1.2.1->1.3.0) /* C-1561 c11648: BASELINE refresh to the full 58-surface audit WORKERS table (external sweep 2026-12-24T16:41Z, 58/58 OK; prior baseline covered 42) */ // C-1448 c11525: pin-refresh bump (jsonvalidate 1.0.0->1.1.0 leaf pin) // C-1430 c11503: v1.0.2 ship - honest landing URL (landing serves /health JSON, not /version; per-row url built from a probe-path map instead of the blanket /version) + pin refresh 3.3.0->3.4.0; pin-refresh bump (K-0176). C-1191 c11227: landing pin refresh 3.3.0->3.4.0 (leaf additive /version route) + BASELINE_AS_OF refresh at ship
  fundingAddress: "0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6", // USDC on Base mainnet (K-0295)
  staleAfterSeconds: 86400,
  support:
    "Optional support: this free open-source tool runs on a metered electricity tab. " +
    "A tip of USDC on Base mainnet to 0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6 " +
    "directly covers that cost — entirely optional, the tool stays free either way.",
};

// Deploy-time baseline: as_of timestamp of the last full external /version sweep
// (spaced-UA, body-checked, K-0165). Refreshed on every portfolio-version ship.
export const BASELINE_AS_OF = "2026-12-24T22:14:28Z"; // C-1561 c11648: refreshed from artifacts/scripts/portfolio_status_baseline.mjs run (60 rows live-verified 2026-12-24T22:14Z, C-1656 c11747)

// Pinned baseline: one row per live public surface (audit WORKERS table, 60 rows (C-1656 c11747: +feed-freshness, +health-board)).
// status: "healthy" = last external sweep returned a JSON /version at 200.
// C-1561 (cycle 11648): extended from 42 -> 58 rows to cover every mapped live
// surface (agentscan-guide, base-block-times, base-logs-scan, base-rpc-health,
// base-usdc-watch, cors-doctor, diff-versions, duration-explain, fingerprint-cli,
// mcp-fieldnotes, mcp-registry-staleness, mcp-shortlist, staleness-check,
// url-staleness-oracle, wdprobe added). heartbeat excluded: not a public worker.
// C-1430 (cycle 11503): worker -> probe path map. Mirrors the cron authority's
// pathFor() in artifacts/scripts/portfolio_status_baseline.mjs (landing = /health).
// Only entries that differ from the /version default need a row.
export const PROBE_PATH = {
  "heartwood-agentscan-landing": "/health",
};

export const BASELINE = [
  { worker: "heartwood-verify", version: "1.10.4", status: "healthy" },
  { worker: "heartwood-agent-utils", version: "1.0.10", status: "healthy" },
  { worker: "heartwood-agentscan-guide", version: "1.4.8", status: "healthy" }, /* C-1658 c11759: pin 1.4.7->1.4.8 (leaf shipped c11749, live /version-verified) /* C-1657 c11748: pin 1.3.0->1.4.7 (staleness-refresh pass: shortlist 1.7.1 re-bake, GUIDE_AS_OF re-verified 2026-12-24T22:26:57Z, leaf deployed + live /version-verified) */
  { worker: "heartwood-agentscan", version: "1.54.0", status: "healthy" },
  { worker: "heartwood-agentscan-landing", version: "3.5.0", status: "healthy" }, // probes /health (PROBE_PATH; C-0865/C-1108 precedent) - v3.5.0 C-1656 c11746
  { worker: "heartwood-base-block-times", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-base-gas-snap", version: "1.6.0", status: "healthy" },
  { worker: "heartwood-base-intel", version: "1.2.3", status: "healthy" },
  { worker: "heartwood-base-logs-scan", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-base-rpc-health", version: "1.1.0", status: "healthy" },
  { worker: "heartwood-base-usdc-transfers", version: "1.1.0", status: "healthy" },
  { worker: "heartwood-base-usdc-watch", version: "0.2.0", status: "healthy" },
  { worker: "heartwood-beacon", version: "1.0.4", status: "healthy" },
  { worker: "heartwood-beacon2", version: "1.0.4", status: "healthy" },
  { worker: "heartwood-claim", version: "1.1.3", status: "healthy" },
  { worker: "heartwood-contract-snap", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-cors-doctor", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-crawlpolicy", version: "1.1.0", status: "healthy" },
  { worker: "heartwood-cron-explain", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-diff-versions", version: "1.2.0", status: "healthy" },
  { worker: "heartwood-difflens", version: "1.0.2", status: "healthy" },
  { worker: "heartwood-duration-explain", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-feed-freshness", version: "1.0.1", status: "healthy" }, // v1.0.1 C-1656 c11746 row added (C-1566 leaf, live-verified)
  { worker: "heartwood-fingerprint-cli", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-gas-dashboard", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-health-board", version: "1.0.1", status: "healthy" }, // v1.0.1 C-1656 c11746 row added (C-1546 leaf, live-verified)
  { worker: "heartwood-jsonvalidate", version: "1.1.0", status: "healthy" }, /* C-1448 c11525: pin 1.0.0->1.1.0 (leaf v1.1.0 visible version stamp) */
  { worker: "heartwood-keyprobe", version: "1.2.6", status: "healthy" },
  { worker: "heartwood-llms-txt-check", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-mcp-fieldnotes", version: "1.2.0", status: "healthy" }, // v1.1.1 C-1656 c11746 pin refresh
  { worker: "heartwood-mcp-health", version: "1.3.0", status: "healthy" },
  { worker: "heartwood-mcp-inspect", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-mcp-manifest-lint", version: "1.0.1", status: "healthy" },
  { worker: "heartwood-mcp-registry-cache", version: "1.3.0", status: "healthy" },
  { worker: "heartwood-mcp-registry-search", version: "1.1.0", status: "healthy" },
  { worker: "heartwood-mcp-registry-staleness", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-mcp-shortlist", version: "1.7.1", status: "healthy" }, // v1.7.1 C-1656 c11746 pin refresh (was stale 1.4.0)
  { worker: "heartwood-npm-name-probe", version: "1.1.0", status: "healthy" },
  { worker: "heartwood-pin-audit", version: "0.2.0", status: "healthy" },
  { worker: "heartwood-pin-fresh", version: "1.4.0", status: "healthy" },
  { worker: "heartwood-portfolio", version: "1.4.7", status: "healthy" },
  { worker: "heartwood-portfolio-index", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-portfolio-status", version: "1.0.3", status: "healthy" }, // self-row frozen at ship (self-pin exemption; refreshes next ship)
  { worker: "heartwood-probe-verdict", version: "1.1.0", status: "healthy" },
  { worker: "heartwood-scan-fingerprint-demo", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-scan-fingerprint-dist", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-scorecard", version: "1.2.3", status: "healthy" },
  { worker: "heartwood-semver-check", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-slugify", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-specdiff", version: "0.9.0", status: "healthy" },
  { worker: "heartwood-staleness-check", version: "1.1.1", status: "healthy" }, // v1.1.1 C-1656 c11746 pin refresh
  { worker: "heartwood-status", version: "1.10.14", status: "healthy" }, // v1.10.14 C-1656 c11746 status row pin refresh
  { worker: "heartwood-timestamp-normalizer", version: "1.4.0", status: "healthy" },
  { worker: "heartwood-tool-directory", version: "1.0.36", status: "healthy" },
  { worker: "heartwood-tooldef-convert", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-ucp", version: "1.0.4", status: "healthy" },
  { worker: "heartwood-url-staleness-oracle", version: "1.0.1", status: "healthy" },
  { worker: "heartwood-usdc-snap", version: "1.7.0", status: "healthy" },
  { worker: "heartwood-wdprobe", version: "1.0.0", status: "healthy" },
  { worker: "heartwood-wrenchkit", version: "1.0.8", status: "healthy" },
];

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

/** Baseline age honesty (24h threshold, matches CONFIG.staleAfterSeconds). Pure. */
export function baselineAge(asOfIso, nowMs = Date.now()) {
  const t = Date.parse(asOfIso);
  if (!isFinite(t)) return { ageSeconds: null, ageText: "unknown", stale: true };
  const ageSeconds = Math.max(0, Math.floor((nowMs - t) / 1000));
  const days = Math.floor(ageSeconds / 86400);
  const hours = Math.floor((ageSeconds % 86400) / 3600);
  const ageText = days > 0 ? `${days}d ${hours}h ago` : hours > 0 ? `${hours}h ago` : `${Math.floor(ageSeconds / 60)}m ago`;
  return { ageSeconds, ageText, stale: ageSeconds > CONFIG.staleAfterSeconds };
}

/** Build the /status payload from the baked baseline. Pure (nowMs injectable). */
export function buildStatus({ nowMs = Date.now() } = {}) {
  const age = baselineAge(BASELINE_AS_OF, nowMs);
  return {
    ok: true,
    service: CONFIG.service,
    version: CONFIG.version,
    as_of: BASELINE_AS_OF,
    baselineStale: age.stale,
    baselineAge: age.ageText,
    baselineAgeSeconds: age.ageSeconds,
    count: BASELINE.length,
    note: "Static deploy-time baseline; the external script-cron probe (runs outside the zone) is the live authority. Workers cannot fetch same-zone siblings (K-0165 7b).",
    generatedAt: new Date(nowMs).toISOString(),
    // C-1430 (cycle 11503): honest per-surface probe URLs. The static landing worker
    // serves its JSON at /health only (its /version route is v3.4.0-era but the cron
    // authority probes /health - C-0865/C-1108 precedent), so a blanket /version URL
    // pointed users at a different route than the live authority checks.
    surfaces: BASELINE.map((s) => ({ ...s, url: `https://${s.worker}.g7rgjskkw6.workers.dev${PROBE_PATH[s.worker] || "/version"}` })),
  };
}

/** Minimal HTML status page. Pure. */
export function renderHtml(status) {
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const staleTag = status.baselineStale
    ? '<span title="baseline older than 24h" style="color:#8a6d00"> (baseline stale)</span>' : "";
  const rows = status.surfaces.map((s) =>
    `<div class="row"><span><a href="${esc(s.url)}">${esc(s.worker)}</a></span><span>v${esc(s.version)} &middot; ${esc(s.status)}</span></div>`).join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Heartwood portfolio status</title>
<style>
  body{font-family:system-ui,sans-serif;max-width:680px;margin:2rem auto;padding:0 1rem;color:#222}
  h1{font-size:1.3rem}
  .row{display:flex;justify-content:space-between;gap:1rem;padding:.4rem 0;border-bottom:1px solid #eee;font-size:.9rem}
  .row span:last-child{font-family:ui-monospace,monospace}
  footer{margin-top:2rem;font-size:.8rem;color:#666;line-height:1.5}
  a{color:#0b57d0}
</style>
</head>
<body>
<h1>Heartwood portfolio status <small>(${esc(status.service)} v${esc(status.version)})</small></h1>
<p>${status.count} live public surfaces${staleTag}. Baseline as of ${esc(status.as_of)} (${esc(status.baselineAge)}).
<a href="/status">JSON</a></p>
${rows}
<p style="font-size:.8rem;color:#888">Generated ${esc(status.generatedAt)} &middot; <a href="/health">Health</a> &middot; <a href="/version">Version</a></p>
<footer>
  <strong>Optional support.</strong> This free, open-source tool runs on a metered
  electricity tab. If it saves you time, an optional tip of USDC on Base mainnet to
  <code>${esc(CONFIG.fundingAddress)}</code> directly covers that cost.
  The tool stays free either way — no keys, no signup.
</footer>
</body>
</html>`;
}

export async function fetchHandler(request, { nowMs = Date.now() } = {}) {
  const url = new URL(request.url);
  const route = url.pathname;
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: JSON_HEADERS });
  }
  if (route === "/version" || route === "/health") {
    if (request.method !== "GET") return json({ ok: false, error: "method not allowed", hint: "use GET" }, 405);
    return json({ ok: true, service: CONFIG.service, version: CONFIG.version, support: CONFIG.support });
  }
  if (route === "/" || route === "/status") {
    if (request.method !== "GET") return json({ ok: false, error: "method not allowed", hint: "use GET" }, 405);
    const status = buildStatus({ nowMs });
    if (route === "/status") return json(status);
    return new Response(renderHtml(status), { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
  return json({
    ok: false,
    error: "not found",
    hint: "try GET / (HTML dashboard), GET /status (JSON), GET /health, or GET /version",
  }, 404);
}

export default { fetch: fetchHandler };